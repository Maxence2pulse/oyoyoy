// packages/engine/src/phases.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';

function game(n = 7, seed = 1) {
  return createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
}

describe('advance (sans capacites)', () => {
  it('tire une Carte Ile en Phase Decouverte', () => {
    const s = advance(game());
    expect(s.currentIsland).not.toBeNull();
    expect(s.log.some((e) => e.type === 'ISLAND_DRAWN')).toBe(true);
  });

  it('au tour 1, saute la Phase Planche et passe au tour 2', () => {
    // Tour 1 : pas de vote. advance doit traverser Decouverte->Navigation->Nuit
    // puis demarrer le tour 2 en Decouverte (sans s'arreter sur un vote).
    const s = advance(game());
    expect(s.round).toBe(2);
    expect(s.phase).toBe('DECOUVERTE');
    expect(s.awaiting).toBeNull();
  });

  it('a partir du tour 2, s arrete pour le vote (awaiting VOTE_DECLARE)', () => {
    let s = advance(game()); // -> tour 2, Decouverte deja faite ? on re-advance le tour 2
    s = advance(s); // tour 2 : Decouverte -> Navigation -> Nuit -> PLANCHE (attente vote)
    expect(s.phase).toBe('PLANCHE');
    expect(s.awaiting?.type).toBe('VOTE_DECLARE');
  });

  it('est deterministe', () => {
    const a = advance(game(7, 55));
    const b = advance(game(7, 55));
    expect(a.currentIsland).toBe(b.currentIsland);
    expect(a.round).toBe(b.round);
  });
});
