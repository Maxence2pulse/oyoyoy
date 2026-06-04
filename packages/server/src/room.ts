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

import { createGame, advance, applyAction, enumerateLegalActions } from '@oye/engine';
import type { GameState, Action } from '@oye/engine';
import type { Policy } from '@oye/ai';
import { playerView } from './view.js';
import type { PlayerView } from './view.js';

// ---------------------------------------------------------------------------
// Types publics
// ---------------------------------------------------------------------------

export interface Seat {
  id: string;
  name: string;
  /** Politique du bot, ou null si c'est un humain. */
  policy: Policy | null;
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

  getPhase(): RoomPhase {
    return this.phase;
  }

  seatIds(): string[] {
    return this.seats.map((s) => s.id);
  }

  /** Ajoute un siège humain. Interdit en dehors du lobby, et les ids doivent être uniques. */
  addHuman(id: string, name: string): void {
    if (this.phase !== 'LOBBY') throw new Error('Partie déjà démarrée');
    if (this.seats.some((s) => s.id === id)) throw new Error(`Siège déjà pris : ${id}`);
    this.seats.push({ id, name, policy: null });
  }

  /**
   * Démarre la partie. Nécessite au moins 7 sièges.
   * (Le remplissage automatique par bots est ajouté en Task 3.)
   */
  start(seed: number): void {
    if (this.phase !== 'LOBBY') throw new Error('Déjà démarrée');
    if (this.seats.length < 7) {
      throw new Error(`Pas assez de joueurs : ${this.seats.length} (min 7)`);
    }
    this.state = advance(
      createGame({
        seed,
        players: this.seats.map((s) => ({ id: s.id, name: s.name, isBot: s.policy !== null })),
      }),
    );
    this.phase = 'PLAYING';
    this.settle();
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
    this.settle();
  }

  /**
   * Après une action : transition de fin si la partie est gagnée.
   * (Task 3 étendra cette méthode pour faire jouer les sièges-bots.)
   */
  protected settle(): void {
    if (!this.state) return;
    if (this.state.winner !== null) {
      this.phase = 'ENDED';
      return;
    }
    // Task 3 : boucle bots ici.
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
