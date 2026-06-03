// packages/engine/src/setup.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { factionCountsFor, charactersFor } from '@oye/content';

function cfg(n: number, seed = 1) {
  return {
    seed,
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
  };
}

describe('createGame', () => {
  it('cree un etat en phase DECOUVERTE au tour 1', () => {
    const s = createGame(cfg(7));
    expect(s.phase).toBe('DECOUVERTE');
    expect(s.round).toBe(1);
    expect(s.winner).toBeNull();
  });

  it('distribue exactement les Personnages attendus pour l effectif', () => {
    const s = createGame(cfg(9));
    const expected = charactersFor(9);
    const got = s.players.map((p) => p.character).sort();
    expect(got).toEqual([...expected].sort());
  });

  it('respecte le tableau de repartition des Factions', () => {
    const s = createGame(cfg(12));
    const counts = { PIRATE: 0, NOBLE: 0, ECUME: 0 };
    for (const p of s.players) counts[p.faction]++;
    expect(counts).toEqual(factionCountsFor(12));
  });

  it('le porteur du Gouverneur est toujours Noble', () => {
    for (let seed = 0; seed < 50; seed++) {
      const s = createGame(cfg(10, seed));
      const gov = s.players.find((p) => p.character === 'gouverneur')!;
      expect(gov.faction).toBe('NOBLE');
    }
  });

  it('chaque joueur demarre au maximum (7, ou 10 pour le Gouverneur)', () => {
    const s = createGame(cfg(8));
    for (const p of s.players) {
      const expectedMax = p.character === 'gouverneur' ? 10 : 7;
      expect(p.maxGold).toBe(expectedMax);
      expect(p.gold).toBe(expectedMax);
      expect(p.alive).toBe(true);
    }
  });

  it('est deterministe pour une meme graine', () => {
    const a = createGame(cfg(11, 99));
    const b = createGame(cfg(11, 99));
    expect(a.players).toEqual(b.players);
  });

  it('rejette un effectif hors bornes', () => {
    expect(() => createGame(cfg(6))).toThrow();
  });
});
