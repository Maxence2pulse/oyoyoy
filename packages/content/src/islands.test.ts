// packages/content/src/islands.test.ts
import { describe, it, expect } from 'vitest';
import { ISLANDS, IslandCategory } from './islands.js';

describe('islands', () => {
  it('contient les 29 effets distincts du livret', () => {
    expect(ISLANDS).toHaveLength(29);
  });

  it('chaque id est unique', () => {
    const ids = ISLANDS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('repartit les cartes dans les 4 categories', () => {
    const byCat = (c: IslandCategory) => ISLANDS.filter((i) => i.category === c).length;
    expect(byCat('BENEFIQUE')).toBe(7);
    expect(byCat('NEFASTE')).toBe(10);
    expect(byCat('CHAOS')).toBe(7);
    expect(byCat('STRUCTURE')).toBe(5);
  });
});
