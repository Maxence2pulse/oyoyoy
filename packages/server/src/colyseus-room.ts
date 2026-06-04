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
import type { Client } from '@colyseus/core';
import { GameRoom } from './room.js';
import type { Action } from '@oye/engine';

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
  private game = new GameRoom();

  /** Initialisation de la salle : capacité max + enregistrement des handlers.
   *  Les handlers délèguent à `handleAction`/`handleStart` (méthodes testables). */
  onCreate(): void {
    this.maxClients = 26;
    this.onMessage('action', (client: Client, action: Action) => this.handleAction(client, action));
    this.onMessage('start', (client: Client, opts: StartOpts) => this.handleStart(client, opts));
  }

  /** Soumission d'une action humaine : délègue au cœur, rediffuse les vues ;
   *  toute erreur de validation (hors-tour, action illégale…) est notifiée à l'auteur. */
  protected handleAction(client: Client, action: Action): void {
    try {
      this.game.submitAction(client.sessionId, action);
      this.broadcastViews();
    } catch (e) {
      client.send('error', { message: (e as Error).message });
    }
  }

  /** Démarrage de la partie par un client : délègue au cœur, rediffuse les vues.
   *  Sans graine fournie, on en tire une ALEATOIRE (sinon la distribution des
   *  roles/factions serait identique a chaque partie). `opts.seed` reste accepte
   *  pour des parties reproductibles (tests/replays). Math.random() est ici cote
   *  transport, pas dans le moteur deterministe. */
  protected handleStart(_client: Client, opts: StartOpts): void {
    const seed = opts.seed ?? Math.floor(Math.random() * 0x7fffffff);
    const startOpts = opts.fillTo !== undefined ? { fillTo: opts.fillTo } : {};
    this.game.start(seed, startOpts);
    this.broadcastViews();
  }

  /** Un client rejoint la salle : l'enregistrer comme siège humain. */
  onJoin(client: Client, options?: { name?: string }): void {
    const name = options?.name ?? client.sessionId;
    this.game.addHuman(client.sessionId, name);
    client.send('joined', { id: client.sessionId });
  }

  /** Un client quitte la salle. MVP : on note le départ sans mutation de siège.
   *  Extension future : remplacer le siège par un bot si la partie est en cours. */
  onLeave(_client: Client): void {
    // rien pour l'instant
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
