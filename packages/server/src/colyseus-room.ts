// packages/server/src/colyseus-room.ts
//
// Adaptateur Colyseus : transport mince au-dessus de GameRoom.
// OyeRoom n'implémente aucune règle de jeu ; elle délègue tout au cœur autoritaire.
//
// Cycle de vie :
//   onCreate  → enregistre les handlers de messages ('action', 'start').
//   onJoin    → game.addHuman(client.sessionId, options.name ?? sessionId).
//   onLeave   → MVN (le client déconnecté reste en attente dans le GameRoom).
//
// Messages entrants :
//   'action'  { type, playerId, ... }  → soumet l'action au cœur, rediffuse les vues.
//   'start'   { seed?, fillTo? }        → démarre la partie, rediffuse les vues.
//
// Messages sortants :
//   'view'    PlayerView     → vue redacted pour le client destinataire.
//   'joined'  { id: string } → confirmation d'enregistrement en salle.
//   'error'   { message }    → erreur de jeu (action illégale, hors-tour, etc.).

import { Room } from '@colyseus/core';
import type { Client, Delayed } from '@colyseus/core';
import { GameRoom } from './room.js';
import type { Action } from '@oye/engine';

/** Durée d'affichage d'un « beat » de narration côté clients (ms). */
const NARRATION_MS = 4500;

/** Temps de « réflexion » simulé avant qu'un bot joue son coup (ms).
 *  On diffuse d'abord la vue (les clients montrent « X réfléchit… » via activeId),
 *  on patiente, puis on résout — pour ne pas enchaîner les coups instantanément. */
const BOT_THINKING_MS = 10000;

// ---------------------------------------------------------------------------
// Types des messages entrants
// ---------------------------------------------------------------------------

interface StartOpts {
  seed?: number;
  fillTo?: number;
}

// ---------------------------------------------------------------------------
// OyeRoom
// ---------------------------------------------------------------------------

/** Salle Colyseus : adaptateur WebSocket mince au-dessus de GameRoom. */
export class OyeRoom extends Room {
  // autoSettle:false → la résolution bots/phases est pilotée UN BEAT À LA FOIS
  // par resolvePaced(), pas résolue d'un coup dans submitAction/start.
  private game = new GameRoom({ autoSettle: false });

  /** Handle du prochain « beat » planifié sur l'horloge de la salle.
   *  Conservé pour pouvoir l'annuler (une seule boucle de cadence à la fois). */
  private paceTimer: Delayed | null = null;

  /** Id du bot pour lequel on a déjà laissé passer un temps de réflexion ;
   *  évite de re-temporiser en boucle avant de résoudre son coup. */
  private thinkingFor: string | null = null;

  /** Code de partie (partagé pour rejoindre) ; filtre de matchmaking. */
  private code = '';
  /** Session de l'hôte (1er arrivé) : seul autorisé à démarrer. */
  private hostId = '';

  /** Initialisation de la salle : code + capacité max + enregistrement des handlers.
   *  Les handlers délèguent à `handleAction`/`handleStart` (méthodes testables). */
  onCreate(options?: { code?: string }): void {
    this.code = (options?.code ?? '').toUpperCase();
    this.maxClients = 20;
    void this.setMetadata({ code: this.code });
    this.onMessage('action', (client: Client, action: Action) => this.handleAction(client, action));
    this.onMessage('start', (client: Client, opts: StartOpts) => this.handleStart(client, opts));
    this.onMessage('skipThink', () => this.handleSkipThink());
  }

  /** Outil de test (caché) : si un bot est en plein « temps de réflexion »,
   *  on annule l'attente et on résout son coup immédiatement. `thinkingFor` est
   *  déjà positionné sur le bot courant → resolvePaced() saute la temporisation
   *  et enchaîne. Sans réflexion en cours, no-op. Aucune retombée visuelle. */
  protected handleSkipThink(): void {
    if (this.thinkingFor === null) return;
    this.resolvePaced();
  }

  /** Soumission d'une action humaine : délègue au cœur, rediffuse les vues ;
   *  toute erreur de validation (hors-tour, action illégale…) est notifiée à l'auteur. */
  protected handleAction(client: Client, action: Action): void {
    try {
      this.game.submitAction(client.sessionId, action);
      this.resolvePaced();
    } catch (e) {
      client.send('error', { message: (e as Error).message });
    }
  }

  /** Démarrage de la partie par un client : délègue au cœur, rediffuse les vues.
   *  Sans graine fournie, on en tire une ALEATOIRE (sinon la distribution des
   *  roles/factions serait identique a chaque partie). `opts.seed` reste accepte
   *  pour des parties reproductibles (tests/replays). Math.random() est ici cote
   *  transport, pas dans le moteur deterministe. */
  protected handleStart(client: Client, opts: StartOpts): void {
    // Seul l'hôte (1er arrivé) peut démarrer la partie.
    if (this.hostId !== '' && client.sessionId !== this.hostId) {
      client.send('error', { message: "Seul l'hôte peut démarrer la partie" });
      return;
    }
    const seed = opts.seed ?? Math.floor(Math.random() * 0x7fffffff);
    const startOpts = opts.fillTo !== undefined ? { fillTo: opts.fillTo } : {};
    try {
      this.game.start(seed, startOpts);
    } catch (e) {
      client.send('error', { message: (e as Error).message });
      return;
    }
    // Avatars (selfies) keyés par id : transmis UNE fois au démarrage (hors des
    // vues, diffusées trop souvent). Les clients les conservent pour l'affichage.
    if (typeof this.broadcast === 'function') {
      this.broadcast('avatars', this.game.avatars());
    }
    this.resolvePaced();
  }

  /** Un client rejoint la salle : l'enregistrer comme siège humain.
   *  On lui pousse immédiatement la vue courante (s'il rejoint après start). */
  onJoin(client: Client, options?: { name?: string; avatar?: string }): void {
    const name = options?.name ?? client.sessionId;
    // Le 1er arrivé devient l'hôte.
    if (this.hostId === '') this.hostId = client.sessionId;
    try {
      this.game.addHuman(client.sessionId, name, options?.avatar);
    } catch (e) {
      // Partie déjà démarrée (arrivée tardive) : on refuse proprement.
      client.send('error', { message: (e as Error).message });
      return;
    }
    client.send('joined', { id: client.sessionId, isHost: client.sessionId === this.hostId });
    this.broadcastLobby();
  }

  /** Un client quitte la salle : libère son siège (avant le start) et réassigne
   *  l'hôte si besoin, puis re-diffuse le lobby. Une fois la partie lancée, le
   *  siège reste (le moteur le garde ; extension future : bascule en bot). */
  onLeave(client: Client): void {
    if (this.game.getPhase() !== 'LOBBY') return;
    this.game.removeHuman(client.sessionId);
    if (client.sessionId === this.hostId) {
      this.hostId = this.game.seatIds()[0] ?? '';
    }
    this.broadcastLobby();
  }

  /** Diffuse l'état du lobby (code, hôte, joueurs connectés) à tous, tant que la
   *  partie n'a pas démarré. */
  private broadcastLobby(): void {
    if (this.game.getPhase() !== 'LOBBY') {
      this.broadcastViews();
      return;
    }
    // `broadcast` est fourni par Colyseus en exécution réelle ; absent des stubs de test.
    if (typeof this.broadcast === 'function') {
      this.broadcast('lobby', { code: this.code, hostId: this.hostId, players: this.game.roster() });
    }
  }

  // ---------------------------------------------------------------------------
  // Résolution en cadence (server-paced beats)
  // ---------------------------------------------------------------------------

  /**
   * Résout la suite de bots/phases UN BEAT À LA FOIS, en diffusant l'état à TOUS
   * les clients après chaque beat, espacés de ~NARRATION_MS, jusqu'à ce qu'un
   * humain soit attendu ou la partie terminée. Ainsi tous les téléphones voient
   * le même événement au même instant (au lieu d'un replay local désynchronisé).
   *
   * Une seule boucle de cadence tourne à la fois : on annule tout beat en attente
   * avant de (re)démarrer (ex. quand un humain agit pendant une narration).
   */
  private resolvePaced(): void {
    // Annule le beat éventuellement déjà planifié (évite deux boucles en parallèle).
    if (this.paceTimer) {
      this.paceTimer.clear();
      this.paceTimer = null;
    }

    const beat = (): void => {
      this.paceTimer = null;

      // Fin de partie : on diffuse l'état final et on s'arrête.
      if (this.game.isOver()) {
        this.broadcastViews();
        return;
      }
      // C'est au tour d'un humain : on diffuse et on attend son action.
      if (this.game.isAwaitingHuman()) {
        this.broadcastViews();
        return;
      }

      // C'est au tour d'un BOT : on simule un temps de réflexion. On diffuse
      // d'abord (les clients affichent « X réfléchit… » via activeId), puis on
      // patiente BOT_THINKING_MS avant de revenir résoudre son coup. Le drapeau
      // `thinkingFor` empêche de re-temporiser à l'infini sur le même bot.
      // Exception : pas de délai pendant la PLANCHE (vote). Chaque bot y enchaîne
      // plusieurs micro-étapes (déclarer puis cibler) → temporiser rendrait le
      // vote interminable. On résout ces coups au plus vite.
      const awaitingBot = this.game.awaitingBotId();
      const votePhase = this.game.gamePhase() === 'PLANCHE';
      if (awaitingBot && !votePhase && this.thinkingFor !== awaitingBot) {
        this.thinkingFor = awaitingBot;
        this.broadcastViews();
        this.paceTimer = this.clock.setTimeout(beat, BOT_THINKING_MS);
        return;
      }
      this.thinkingFor = null;

      // Sinon : un seul beat de résolution (advance de phase ou coup d'un bot).
      const before = this.game.logLength();
      const { progressed } = this.game.stepOnce();
      const grew = this.game.logLength() > before;

      this.broadcastViews();

      if (grew) {
        // Beat porteur d'événements visibles : on le laisse ~NARRATION_MS à l'écran.
        this.paceTimer = this.clock.setTimeout(beat, NARRATION_MS);
      } else if (progressed) {
        // Avance sans événement visible (frontière de phase) : on enchaîne au plus vite.
        this.paceTimer = this.clock.setTimeout(beat, 0);
      }
      // else : pas de progression ET ni humain attendu ni fin (quiescence/blocage) →
      // on s'arrête pour éviter une boucle active. broadcastViews a déjà été émis.
    };

    beat();
  }

  /** Nettoyage : on annule le beat en attente pour éviter les fuites. */
  onDispose(): void {
    if (this.paceTimer) {
      this.paceTimer.clear();
      this.paceTimer = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Diffusion des vues
  // ---------------------------------------------------------------------------

  /** Envoie à chaque client connecté sa vue redacted personnelle. */
  private broadcastViews(): void {
    for (const client of this.clients) {
      try {
        client.send('view', this.game.viewFor(client.sessionId));
      } catch {
        // Le siège n'est pas encore en jeu (ex. client rejoint après start).
        // On ignore silencieusement ; il recevra sa vue au prochain événement.
      }
    }
  }
}
