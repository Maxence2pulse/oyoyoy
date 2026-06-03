// packages/engine/src/board.test.ts
import { describe, it, expect } from 'vitest';
import { neighbors, contiguousTriosExcluding, lastTargetOf, setLastTarget } from './board.js';
import type { GameState, PlayerState } from './types.js';

function players(ids: string[]): PlayerState[] {
  return ids.map((id) => ({ id, name: id, isBot: false, faction: 'PIRATE', character: 'flibustier', gold: 5, maxGold: 7, alive: true }));
}
function gs(over: Partial<GameState> = {}): GameState {
  return { players: players(['a', 'b', 'c', 'd', 'e']), phase: 'NAVIGATION', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], ...over };
}

describe('board', () => {
  it('neighbors renvoie les voisins gauche/droite circulaires', () => {
    const s = gs();
    expect(neighbors(s, 'a')).toEqual(['e', 'b']); // gauche = precedent (circulaire), droite = suivant
    expect(neighbors(s, 'c')).toEqual(['b', 'd']);
    expect(neighbors(s, 'e')).toEqual(['d', 'a']);
  });

  it('contiguousTriosExcluding liste les trios de 3 sieges contigus n incluant pas l exclu', () => {
    const s = gs();
    const trios = contiguousTriosExcluding(s, 'a'); // a exclu
    // trios circulaires de 3 ne contenant pas 'a' : [b,c,d], [c,d,e]
    expect(trios).toContainEqual(['b', 'c', 'd']);
    expect(trios).toContainEqual(['c', 'd', 'e']);
    expect(trios.every((t) => !t.includes('a'))).toBe(true);
  });

  it('contiguousTriosExcluding ne propose que des sieges de joueurs vivants', () => {
    const s = gs();
    s.players.find((p) => p.id === 'c')!.alive = false;
    const trios = contiguousTriosExcluding(s, 'a');
    expect(trios.every((t) => !t.includes('c'))).toBe(true);
  });

  it('last-target : set puis lecture', () => {
    const s = gs();
    expect(lastTargetOf(s, 'charmeur')).toBeUndefined();
    setLastTarget(s, 'charmeur', 'b');
    expect(lastTargetOf(s, 'charmeur')).toBe('b');
  });
});
