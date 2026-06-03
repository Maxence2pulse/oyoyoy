// packages/content/src/factions.test.ts
import { describe, it, expect } from 'vitest';
import { Faction, FACTION_DISTRIBUTION, factionCountsFor } from './factions.js';

describe('factions', () => {
  it('expose les trois factions', () => {
    expect(Faction.PIRATE).toBe('PIRATE');
    expect(Faction.NOBLE).toBe('NOBLE');
    expect(Faction.ECUME).toBe('ECUME');
  });

  it('le tableau couvre 7 a 26 joueurs', () => {
    expect(Object.keys(FACTION_DISTRIBUTION)).toHaveLength(20);
    expect(FACTION_DISTRIBUTION[7]).toEqual({ PIRATE: 3, NOBLE: 3, ECUME: 1 });
    expect(FACTION_DISTRIBUTION[26]).toEqual({ PIRATE: 9, NOBLE: 9, ECUME: 8 });
  });

  it('chaque ligne somme au nombre de joueurs', () => {
    for (let n = 7; n <= 26; n++) {
      const d = FACTION_DISTRIBUTION[n]!;
      expect(d.PIRATE + d.NOBLE + d.ECUME).toBe(n);
    }
  });

  it('factionCountsFor renvoie la ligne correspondante', () => {
    expect(factionCountsFor(12)).toEqual({ PIRATE: 4, NOBLE: 5, ECUME: 3 });
  });

  it('factionCountsFor rejette un effectif hors bornes', () => {
    expect(() => factionCountsFor(6)).toThrow();
    expect(() => factionCountsFor(27)).toThrow();
  });
});
