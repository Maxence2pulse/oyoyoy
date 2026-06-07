// packages/server/src/room.ts
//
// Orchestrateur de partie pur (sans réseau). Détient le GameState autoritaire
// + un roster de sièges (humain ou bot+Policy). Valide et applique les actions,
// expose des vues redacted par joueur.
//
// Architecture :
//   LOBBY  ─start()─►  PLAYING  ─(winner)─►  ENDED
//
// Séparation nette cœur/transport : cette classe n'a aucune dépendance réseau ;
// elle est entièrement testable en mémoire.

import { createGame, advance, applyAction, enumerateLegalActions, createRng } from '@oye/engine';
import type { GameState, Action, Phase } from '@oye/engine';
import { HeuristicPolicy } from '@oye/ai';
import type { Policy } from '@oye/ai';
import { playerView } from './view.js';
import type { PlayerView } from './view.js';

/** Noms de pirates rigolos pour les bots (plus fun que « Bot 1 »). Mélangés par graine. */
const BOT_NAMES = [
  'Jambe-Molle', 'Barbe-à-Papa', 'Crochet-Mou', 'Mille-Sabords', 'Tonnerre-de-Brest', 'Bois-sans-Soif',
  'Croque-Biscuit', "Cap'taine Calamar", 'Rhum-Express', 'Trompe-la-Mort', 'Œil-de-Verre', 'Patte-Folle',
  'Moule-Frite', 'Sardine', 'Biscuit-Sec', 'Perroquet-Bavard', 'Gros-Mollet', 'Sabord-qui-Fuit',
  'Pied-Marin', "Crâne-d'Œuf", 'Goéland', 'Rince-Pont', 'Bouffe-Crabe', 'Trois-Poils',
];

// ---------------------------------------------------------------------------
// Types publics
// ---------------------------------------------------------------------------

export interface Seat {
  id: string;
  name: string;
  /** Politique du bot, ou null si c'est un humain. */
  policy: Policy | null;
  /** Avatar du joueur (selfie, data URI réduite), ou undefined. Hors moteur :
   *  présentation transmise hors-bande (lobby + message 'avatars'), keyée par id. */
  avatar?: string;
}

export type RoomPhase = 'LOBBY' | 'PLAYING' | 'ENDED';

// ---------------------------------------------------------------------------
// deepEqual — comparateur structurel récursif pour valider les actions légales.
//
// Règles :
//   • Primitives : comparaison par ===.
//   • Tableaux (Array) : comparaison élément-par-élément EN ORDRE (l'ordre des
//     cibles dans targetIds, targetIds[], etc. est sémantiquement significatif
//     dans le moteur — ex. CANONNIERE_FIRE).
//   • Objets : comparaison par ENSEMBLE de clés (order-insensitive) avec valeurs
//     récursives. Cela traite correctement les `allocations: Record<string,number>`
//     où l'ordre des clés JSON peut varier selon l'implémentation appelante.
//   • null === null, undefined === undefined.
//
// Ce comportement est intentionnel : il permet à un client de soumettre une
// action CUISTOT_DISTRIBUTE ou VOLEUSE_STEAL avec les clés d'allocation dans
// n'importe quel ordre — ce qui est la même action du point de vue du jeu.
// ---------------------------------------------------------------------------
function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  if (typeof a !== typeof b) return false;

  if (Array.isArray(a)) {
    if (!Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }

  if (typeof a === 'object' && typeof b === 'object') {
    // Les deux sont des objets non-array non-null.
    const aKeys = Object.keys(a as Record<string, unknown>);
    const bKeys = Object.keys(b as Record<string, unknown>);
    if (aKeys.length !== bKeys.length) return false;
    for (const key of aKeys) {
      if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
      if (!deepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])) {
        return false;
      }
    }
    return true;
  }

  return false;
}

// ---------------------------------------------------------------------------
// GameRoom
// ---------------------------------------------------------------------------

export class GameRoom {
  private seats: Seat[] = [];
  private state: GameState | null = null;
  private phase: RoomPhase = 'LOBBY';

  /**
   * Si true (défaut), `start()`/`submitAction()` enchaînent automatiquement
   * `settle()` (résolution synchrone des bots/phases jusqu'à un humain ou la fin)
   * — comportement historique attendu par l'IA d'autoplay et les tests.
   *
   * Le transport en temps réel (OyeRoom) passe `false` pour piloter la résolution
   * UN BEAT À LA FOIS via `stepOnce()` et la diffuser en cadence à tous les clients.
   */
  private readonly autoSettle: boolean;

  constructor(opts: { autoSettle?: boolean } = {}) {
    this.autoSettle = opts.autoSettle ?? true;
  }

  getPhase(): RoomPhase {
    return this.phase;
  }

  seatIds(): string[] {
    return this.seats.map((s) => s.id);
  }

  /** Sièges {id, name, avatar?} actuels (pour l'affichage du lobby d'attente). */
  roster(): { id: string; name: string; avatar?: string }[] {
    return this.seats.map((s) => ({ id: s.id, name: s.name, ...(s.avatar ? { avatar: s.avatar } : {}) }));
  }

  /** Avatars connus, keyés par id de joueur (bots exclus : aucun avatar). */
  avatars(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const s of this.seats) if (s.avatar) out[s.id] = s.avatar;
    return out;
  }

  /** Ajoute un siège humain. Interdit en dehors du lobby, et les ids doivent être uniques. */
  addHuman(id: string, name: string, avatar?: string): void {
    if (this.phase !== 'LOBBY') throw new Error('Partie déjà démarrée');
    if (this.seats.some((s) => s.id === id)) throw new Error(`Siège déjà pris : ${id}`);
    this.seats.push({ id, name, policy: null, ...(avatar ? { avatar } : {}) });
  }

  /** Retire un siège humain avant le démarrage (départ depuis le lobby). No-op hors LOBBY. */
  removeHuman(id: string): void {
    if (this.phase !== 'LOBBY') return;
    const i = this.seats.findIndex((s) => s.id === id);
    if (i >= 0) this.seats.splice(i, 1);
  }

  /**
   * Démarre la partie. Complète les sièges vides par des bots jusqu'à
   * l'effectif cible (`opts.fillTo`, défaut 7), permettant de jouer à <7 humains.
   *
   * - target = max(fillTo ?? 7, sièges actuels) — on ne retire jamais de siège.
   * - effectif valide : 7..26.
   * - botPolicy : fabrique de Policy seedée (défaut HeuristicPolicy) ; chaque bot
   *   est seedé par `seed*1000+b` (déterminisme reproductible par seed).
   * - les bots sont flaggés `isBot = policy !== null` dans le moteur.
   */
  start(seed: number, opts: { fillTo?: number; botPolicy?: (seed: number) => Policy } = {}): void {
    if (this.phase !== 'LOBBY') throw new Error('Déjà démarrée');
    const target = Math.max(opts.fillTo ?? 7, this.seats.length);
    if (target < 7 || target > 26) throw new Error(`Effectif cible invalide: ${target}`);
    const makePolicy = opts.botPolicy ?? ((s: number): Policy => new HeuristicPolicy(s));
    // Noms de pirates mélangés par graine, sans collision avec les pseudos humains.
    const namePool = createRng(seed).shuffle(BOT_NAMES);
    const taken = new Set(this.seats.map((s) => s.name));
    let nameIdx = 0;
    let b = 0;
    while (this.seats.length < target) {
      // Garde anti-collision : on incrémente b jusqu'à trouver un id libre.
      // Nécessaire si un humain s'est inscrit avec un id "bot0", "bot1", etc.
      while (this.seats.some((s) => s.id === `bot${b}`)) b++;
      while (nameIdx < namePool.length && taken.has(namePool[nameIdx]!)) nameIdx++;
      const name = nameIdx < namePool.length ? namePool[nameIdx]! : `Bot ${b + 1}`;
      nameIdx++;
      taken.add(name);
      this.seats.push({ id: `bot${b}`, name, policy: makePolicy(seed * 1000 + b) });
      b++;
    }
    this.state = advance(
      createGame({
        seed,
        players: this.seats.map((s) => ({ id: s.id, name: s.name, isBot: s.policy !== null })),
      }),
    );
    this.phase = 'PLAYING';
    if (this.autoSettle) this.settle();
    else if (this.state.winner) this.phase = 'ENDED';
  }

  /** Vue redacted pour un joueur (délègue à playerView — aucune logique extra). */
  viewFor(playerId: string): PlayerView {
    if (!this.state) throw new Error('Partie non démarrée');
    return playerView(this.state, playerId);
  }

  /**
   * Soumet une action humaine.
   *
   * Validation (dans l'ordre) :
   *   1. La partie doit être PLAYING.
   *   2. C'est bien le tour de playerId (state.awaiting.playerId === playerId).
   *   3. action.playerId === playerId (cohérence de l'objet soumis).
   *   4. L'action appartient à enumerateLegalActions (via deepEqual).
   *
   * Si l'une de ces validations échoue, une erreur est levée AVANT toute
   * mutation — this.state reste la même référence, inchangée.
   */
  submitAction(playerId: string, action: Action): void {
    if (this.phase !== 'PLAYING' || !this.state) throw new Error('Partie non en cours');

    const aw = this.state.awaiting;
    if (!aw || aw.playerId !== playerId) {
      throw new Error(`Ce n'est pas le tour de ${playerId}`);
    }
    if (action.playerId !== playerId) {
      throw new Error("playerId de l'action incohérent");
    }

    const legal = enumerateLegalActions(this.state, playerId);
    if (!legal.some((a) => deepEqual(a, action))) {
      throw new Error('Action illégale');
    }

    // Mutation seulement après validation complète : no rollback needed.
    const result = applyAction(this.state, action);
    this.state = advance(result.state);
    if (this.autoSettle) this.settle();
    else if (this.state.winner) this.phase = 'ENDED';
  }

  /**
   * Exécute UN SEUL « beat » de résolution serveur, sans boucler. Pensé pour
   * être appelé en cadence par le transport (cf. OyeRoom.resolvePaced) afin que
   * tous les clients voient le même événement au même instant.
   *
   * Sémantique (mutation de this.state, transition ENDED si victoire) :
   *   - pas d'état → { progressed: false } ;
   *   - victoire déjà acquise → { progressed: false } (rien à faire) ;
   *   - aucune attente (frontière de phase) → un seul advance(). Si le moteur est
   *     quiescent (pas de progression : même phase/round, ni attente ni victoire)
   *     → { progressed: false } pour signaler l'arrêt à l'appelant ;
   *   - attente d'un BOT (seat.policy !== null) → on calcule SON action via la
   *     policy et on applique UN SEUL applyAction ;
   *   - attente d'un HUMAIN (seat.policy === null) → on ne touche à rien
   *     ({ progressed: false }), l'humain fournira son action via submitAction.
   *
   * Les bots voient l'état autoritaire complet (ils sont côté serveur) — pas de
   * souci d'équité. Déterministe : aucune dépendance au temps réel.
   */
  stepOnce(): { progressed: boolean } {
    if (!this.state) return { progressed: false };
    const state = this.state;
    if (state.winner !== null) return { progressed: false };

    if (!state.awaiting) {
      // Frontière de phase sans entrée requise : on fait progresser le moteur
      // (cf. @oye/ai playGame). advance() s'arrête au prochain point d'attente,
      // à la victoire (TERMINE), ou — une fois le moteur stabilisé — renvoie un
      // état sans attente ni victoire et sans progression (même phase/round).
      const next = advance(state);
      const noProgress =
        next.awaiting === null &&
        next.winner === null &&
        next.phase === state.phase &&
        next.round === state.round;
      if (noProgress) return { progressed: false }; // moteur quiescent : stop.
      this.state = next;
      if (next.winner) this.phase = 'ENDED';
      return { progressed: true };
    }

    const aw = state.awaiting;
    const seat = this.seats.find((s) => s.id === aw.playerId);
    if (!seat || seat.policy === null) return { progressed: false }; // tour d'un humain
    const action = seat.policy.decide(state, aw.playerId);
    const next = applyAction(state, action).state;
    this.state = next;
    if (next.winner) this.phase = 'ENDED';
    return { progressed: true };
  }

  /** True si une partie est en cours, attend une entrée, et le siège attendu est un HUMAIN. */
  isAwaitingHuman(): boolean {
    if (!this.state || this.state.awaiting === null) return false;
    const seat = this.seats.find((s) => s.id === this.state!.awaiting!.playerId);
    return seat !== undefined && seat.policy === null;
  }

  /** True si la partie attend l'action d'un BOT (siège avec Policy). Pour le « temps de réflexion ». */
  isAwaitingBot(): boolean {
    return this.awaitingBotId() !== null;
  }

  /** Id du bot attendu (siège avec Policy), ou null. Permet de simuler un
   *  temps de réflexion identifié par bot avant de résoudre son coup. */
  awaitingBotId(): string | null {
    if (!this.state || this.state.awaiting === null) return null;
    const id = this.state.awaiting.playerId;
    const seat = this.seats.find((s) => s.id === id);
    return seat !== undefined && seat.policy !== null ? id : null;
  }

  /** Phase de jeu courante (DECOUVERTE/NAVIGATION/NUIT/PLANCHE/TERMINE), ou null
   *  hors partie. Permet d'ajuster la cadence (ex. pas de délai au vote). */
  gamePhase(): Phase | null {
    return this.state?.phase ?? null;
  }

  /** True si la partie est terminée (un gagnant est désigné). */
  isOver(): boolean {
    return this.state?.winner != null;
  }

  /** Longueur du journal d'événements (0 si pas de partie) — permet de détecter
   *  si un beat a produit des événements visibles. */
  logLength(): number {
    return this.state?.log.length ?? 0;
  }

  /**
   * Résolution synchrone complète : enchaîne stepOnce() jusqu'à ce qu'un humain
   * soit attendu, la partie terminée, ou le moteur quiescent/bloqué. Conserve le
   * comportement historique attendu par l'IA d'autoplay et les tests.
   *
   * Conditions d'arrêt :
   *   - victoire (winner != null) → phase ENDED ;
   *   - tour d'un humain → break (l'humain fournira son action via submitAction) ;
   *   - stepOnce ne progresse plus (moteur quiescent / cas dégénéré documenté :
   *     stalemate #17 / passivité bot #36) → break ;
   *   - guard atteint (10000) → garde anti-boucle.
   */
  protected settle(): void {
    if (!this.state) return;
    let guard = 0;
    while (this.state.winner === null && !this.isAwaitingHuman() && guard++ < 10000) {
      const { progressed } = this.stepOnce();
      if (!progressed) break;
    }
    if (this.state.winner) this.phase = 'ENDED';
  }

  /** Accès protégé pour les sous-classes (Task 3). */
  protected getState(): GameState | null {
    return this.state;
  }

  /** Accès protégé pour les sous-classes (Task 3). */
  protected getSeats(): Seat[] {
    return this.seats;
  }
}
