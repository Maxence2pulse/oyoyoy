// packages/engine/src/game.golden.test.ts
import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from './index.js';
import type { GameState } from './index.js';

/**
 * Partie scriptee : a chaque vote, on cible systematiquement le joueur vivant
 * de plus petit index (hors Gouverneur). La partie doit se terminer par une victoire.
 */
describe('partie golden de bout en bout', () => {
  it('atteint une victoire en un nombre fini de tours', () => {
    let s: GameState = createGame({
      seed: 2026,
      players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
    });
    s = advance(s);

    let guard = 0;
    while (s.phase !== 'TERMINE' && guard++ < 5000) {
      if (!s.awaiting) {
        s = advance(s);
        continue;
      }
      const a = s.awaiting;
      const legal = enumerateLegalActions(s, a.playerId);
      // Strategie deterministe : tout le monde vote, contre la 1ere cible legale.
      let choice = legal[0]!;
      if (a.type === 'VOTE_DECLARE') {
        choice = { type: 'VOTE_DECLARE', playerId: a.playerId, willVote: true };
      } else if (a.type === 'VOTE_TARGET' || a.type === 'GOUVERNEUR_TIEBREAK') {
        choice = legal[0]!;
      }
      s = applyAction(s, choice).state;
    }

    expect(s.phase).toBe('TERMINE');
    expect(s.winner).not.toBeNull();
    expect(['PIRATE', 'NOBLE', 'ECUME']).toContain(s.winner);
  });

  it('ne laisse jamais l or hors de [0, maxGold]', () => {
    let s: GameState = createGame({
      seed: 7,
      players: Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
    });
    s = advance(s);
    let guard = 0;
    while (s.phase !== 'TERMINE' && guard++ < 5000) {
      if (!s.awaiting) { s = advance(s); continue; }
      const a = s.awaiting;
      const legal = enumerateLegalActions(s, a.playerId);
      const choice = a.type === 'VOTE_DECLARE'
        ? { type: 'VOTE_DECLARE' as const, playerId: a.playerId, willVote: true }
        : legal[0]!;
      s = applyAction(s, choice).state;
      for (const p of s.players) {
        expect(p.gold).toBeGreaterThanOrEqual(0);
        expect(p.gold).toBeLessThanOrEqual(p.maxGold);
      }
    }
    expect(s.phase).toBe('TERMINE');
  });
});
