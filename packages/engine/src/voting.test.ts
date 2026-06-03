// packages/engine/src/voting.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameAtVote(n = 7, seed = 3): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); // tour 1 -> tour 2 Decouverte
  s = advance(s); // tour 2 -> PLANCHE, awaiting VOTE_DECLARE
  return s;
}

describe('vote vanilla', () => {
  it('un votant paye 1 or en declarant son vote', () => {
    let s = gameAtVote();
    const voterId = s.awaiting!.playerId;
    const before = s.players.find((p) => p.id === voterId)!.gold;
    s = applyAction(s, { type: 'VOTE_DECLARE', playerId: voterId, willVote: true }).state;
    const after = s.players.find((p) => p.id === voterId)!.gold;
    expect(after).toBe(before - 1);
    expect(s.awaiting?.type).toBe('VOTE_TARGET');
    expect(s.awaiting?.playerId).toBe(voterId);
  });

  it('passer son vote ne coute rien et avance au votant suivant', () => {
    let s = gameAtVote();
    const voterId = s.awaiting!.playerId;
    const before = s.players.find((p) => p.id === voterId)!.gold;
    s = applyAction(s, { type: 'VOTE_DECLARE', playerId: voterId, willVote: false }).state;
    expect(s.players.find((p) => p.id === voterId)!.gold).toBe(before);
    expect(s.awaiting?.playerId).not.toBe(voterId);
  });

  it('le Gouverneur ne fait jamais partie des votants appeles', () => {
    let s = gameAtVote();
    const gov = s.players.find((p) => p.character === 'gouverneur')!;
    // Faire voter tout le monde "non" et verifier que le gouverneur n'est jamais sollicite.
    let guard = 0;
    while (s.awaiting?.type === 'VOTE_DECLARE' && guard++ < 50) {
      expect(s.awaiting.playerId).not.toBe(gov.id);
      s = applyAction(s, { type: 'VOTE_DECLARE', playerId: s.awaiting.playerId, willVote: false }).state;
    }
    expect(true).toBe(true);
  });

  it('elimine la cible majoritaire et la marque morte par PLANCHE', () => {
    let s = gameAtVote(7, 3);
    // Determiner une cible non-gouverneur vivante.
    const target = s.players.find((p) => p.alive && p.character !== 'gouverneur')!;
    // Faire voter chaque votant appele contre la cible.
    let guard = 0;
    while (s.phase === 'PLANCHE' && s.awaiting && guard++ < 100) {
      const a = s.awaiting;
      if (a.type === 'VOTE_DECLARE') {
        const decl = a.playerId === target.id
          ? { type: 'VOTE_DECLARE' as const, playerId: a.playerId, willVote: false }
          : { type: 'VOTE_DECLARE' as const, playerId: a.playerId, willVote: true };
        s = applyAction(s, decl).state;
      } else if (a.type === 'VOTE_TARGET') {
        s = applyAction(s, { type: 'VOTE_TARGET', playerId: a.playerId, targetId: target.id }).state;
      } else if (a.type === 'GOUVERNEUR_TIEBREAK') {
        s = applyAction(s, { type: 'GOUVERNEUR_TIEBREAK', playerId: a.playerId, targetId: target.id }).state;
      }
    }
    expect(s.players.find((p) => p.id === target.id)!.alive).toBe(false);
    expect(s.log.some((e) => e.type === 'PLAYER_DIED' && e.playerId === target.id && e.cause === 'PLANCHE')).toBe(true);
  });
});
