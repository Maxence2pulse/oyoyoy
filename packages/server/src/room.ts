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
import { HeuristicPolicy } from '@oye/ai';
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
    let b = 0;
    while (this.seats.length < target) {
      // Garde anti-collision : on incrémente b jusqu'à trouver un id libre.
      // Nécessaire si un humain s'est inscrit avec un id "bot0", "bot1", etc.
      while (this.seats.some((s) => s.id === `bot${b}`)) b++;
      this.seats.push({ id: `bot${b}`, name: `Bot ${b + 1}`, policy: makePolicy(seed * 1000 + b) });
      b++;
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
   * Après une action : fait jouer les sièges-bots tant que c'est leur tour,
   * puis transitionne vers ENDED si la partie est gagnée.
   *
   * La boucle s'arrête sur l'une de ces conditions :
   *   - victoire (winner != null) → phase ENDED ;
   *   - tour d'un humain (seat.policy === null) → break SANS appliquer ; l'humain
   *     fournira son action via submitAction, qui rappellera settle() pour
   *     reprendre l'auto-jeu des bots après son coup ;
   *   - guard atteint (10000) → garde anti-boucle. Si elle est atteinte avec un
   *     bot encore attendu, la salle reste en PLAYING avec un `awaiting` bot :
   *     c'est le cas dégénéré documenté (stalemate #17 / passivité bot #36).
   *
   * Les bots voient l'état autoritaire complet (ils sont côté serveur ; aucune
   * info n'est transmise aux humains via ce chemin) — pas de souci d'équité.
   */
  protected settle(): void {
    if (!this.state) return;
    let state = this.state;
    let guard = 0;
    while (state.winner === null && guard++ < 10000) {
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
        if (noProgress) break; // moteur quiescent : on s'arrête (sécurité anti-boucle).
        state = next;
        continue;
      }
      const aw = state.awaiting;
      const seat = this.seats.find((s) => s.id === aw.playerId);
      if (!seat || seat.policy === null) break; // au tour d'un humain : on s'arrête
      const action = seat.policy.decide(state, aw.playerId);
      state = applyAction(state, action).state;
    }
    this.state = state;
    if (state.winner) this.phase = 'ENDED';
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
