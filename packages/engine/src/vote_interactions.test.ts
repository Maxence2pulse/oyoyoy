// packages/engine/src/vote_interactions.test.ts
import { describe, it, expect } from 'vitest';
import { openVote } from './voting.js';
import { applyAction } from './actions.js';
import type { GameState, PlayerState } from './types.js';

function P(id: string, over: Partial<PlayerState> = {}): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character: 'flibustier', gold: 5, maxGold: 7, alive: true, ...over };
}
function gs(players: PlayerState[]): GameState {
  return { players, phase: 'PLANCHE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [] };
}

describe('interactions de vote', () => {
  it('un joueur cannotVote n est jamais sollicite pour voter', () => {
    const players = [P('gov', { character: 'gouverneur' }), P('a', { cannotVote: true }), P('b'), P('c')];
    const s = gs(players);
    openVote(s);
    // parcourir les sollicitations : 'a' ne doit jamais apparaitre
    let guard = 0;
    while (s.awaiting?.type === 'VOTE_DECLARE' && guard++ < 20) {
      expect(s.awaiting.playerId).not.toBe('a');
      const r = applyAction(s, { type: 'VOTE_DECLARE', playerId: s.awaiting.playerId, willVote: false });
      Object.assign(s, r.state);
    }
    expect(true).toBe(true);
  });

  it('un votant avec forcedVoteTarget vote automatiquement la cible imposee et paie', () => {
    const players = [P('gov', { character: 'gouverneur' }), P('a', { forcedVoteTarget: 'b', gold: 5 }), P('b'), P('c')];
    const s = gs(players);
    openVote(s);
    // 'a' est en tete de file : son vote force est resolu automatiquement des l'ouverture,
    // sans jamais le solliciter. On verifie son ballot/paiement avant que la resolution du
    // vote (apres les declins de b/c) ne reinitialise s.vote au changement de tour.
    expect(s.vote!.ballots['a']).toBe('b');
    expect(s.players.find((p) => p.id === 'a')!.gold).toBe(4);
    expect(s.log.some((e) => e.type === 'FORCED_VOTE' && e.voterId === 'a')).toBe(true);
    // 'a' ne doit jamais apparaitre dans les sollicitations VOTE_DECLARE.
    let guard = 0;
    while (s.awaiting?.type === 'VOTE_DECLARE' && guard++ < 20) {
      expect(s.awaiting.playerId).not.toBe('a');
      const r = applyAction(s, { type: 'VOTE_DECLARE', playerId: s.awaiting.playerId, willVote: false });
      Object.assign(s, r.state);
    }
  });
});
