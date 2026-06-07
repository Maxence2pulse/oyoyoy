// packages/content/src/islands.test.ts
import { describe, it, expect } from 'vitest';
import { ISLANDS, TROUVAILLES, ALL_ISLANDS, IslandCategory } from './islands.js';

describe('islands', () => {
  it('contient les 37 Cartes Ile classiques du livret', () => {
    expect(ISLANDS).toHaveLength(37);
  });

  it('contient les 20 Cartes Trouvaille (variante experte)', () => {
    expect(TROUVAILLES).toHaveLength(20);
    expect(TROUVAILLES.every((t) => t.category === 'TROUVAILLE')).toBe(true);
  });

  it('chaque id est unique (classiques + trouvailles)', () => {
    const ids = ALL_ISLANDS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ALL_ISLANDS).toHaveLength(57);
  });

  it('repartit les classiques dans les 4 categories', () => {
    const byCat = (c: IslandCategory) => ISLANDS.filter((i) => i.category === c).length;
    expect(byCat('BENEFIQUE')).toBe(10);
    expect(byCat('NEFASTE')).toBe(12);
    expect(byCat('CHAOS')).toBe(10);
    expect(byCat('STRUCTURE')).toBe(5);
  });
});
