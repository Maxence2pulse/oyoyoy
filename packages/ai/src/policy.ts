import type { GameState, Action } from '@oye/engine';

/**
 * Une politique de decision : choisit UNE action legale pour le joueur dont
 * c'est le tour (`playerId` = `state.awaiting.playerId`). L'action renvoyee
 * DOIT appartenir a `enumerateLegalActions(state, playerId)`.
 */
export interface Policy {
  decide(state: GameState, playerId: string): Action;
}
