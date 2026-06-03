// packages/engine/src/voting.ts (stub temporaire, complete a la Task 12)
import type { GameState } from './types.js';

export function openVote(s: GameState): void {
  s.vote = { voters: [], ballots: {}, cost: 1 };
  const first = s.players.find((p) => p.alive && p.character !== 'gouverneur');
  s.awaiting = first ? { type: 'VOTE_DECLARE', playerId: first.id } : null;
}

export function isVoteResolved(_s: GameState): boolean {
  return false;
}
