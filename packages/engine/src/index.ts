// packages/engine/src/index.ts
export { createGame } from './setup.js';
export { advance } from './phases.js';
export { applyAction, enumerateLegalActions } from './actions.js';
export { deriveWinner } from './victory.js';
export { createRng } from './rng.js';
export type {
  GameState, PlayerState, Phase, Action, ActionRequest, GameEvent, GameConfig, ApplyResult, VoteState,
  PassiveOffer, DeathCause,
} from './types.js';
