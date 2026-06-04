// packages/ai/src/autoplay.ts
import { createGame, advance, applyAction } from '@oye/engine';
import type { GameState, GameConfig } from '@oye/engine';
import type { Faction } from '@oye/content';
import type { Policy } from './policy.js';

export interface PlayResult {
  state: GameState;
  steps: number;
  winner: Faction | null;
}

/**
 * Joue une partie complete : a chaque point d'attente, la politique du joueur
 * concerne choisit une action ; quand aucune action n'est attendue mais la
 * partie continue (frontiere de phase), on `advance`. S'arrete a la victoire,
 * la phase TERMINE, ou la borne de pas (stalemate #17 possible -> winner null).
 */
export function playGame(
  config: GameConfig,
  policyFor: (playerId: string) => Policy,
  opts: { maxSteps?: number } = {},
): PlayResult {
  const maxSteps = opts.maxSteps ?? 5000;
  let state: GameState = advance(createGame(config));
  let steps = 0;
  for (; steps < maxSteps && !state.winner; steps++) {
    if (!state.awaiting) {
      state = advance(state);
      continue;
    }
    const pid = state.awaiting.playerId;
    const action = policyFor(pid).decide(state, pid);
    // Garde-fou : l'action doit etre legale (sinon la politique a un bug).
    state = applyAction(state, action).state;
  }
  return { state, steps, winner: state.winner };
}
