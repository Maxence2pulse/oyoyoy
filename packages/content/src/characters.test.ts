// packages/content/src/characters.test.ts
import { describe, it, expect } from 'vitest';
import {
  CHARACTERS,
  DAY_CALL_ORDER,
  NIGHT_CALL_ORDER,
  OFFENSIVE_IDS,
  PASSIVE_PRIORITY,
  charactersFor,
  getCharacter,
} from './characters.js';

describe('characters', () => {
  it('contient 12 actifs et 14 passifs', () => {
    const active = CHARACTERS.filter((c) => c.kind === 'DAY' || c.kind === 'NIGHT');
    const passive = CHARACTERS.filter((c) => c.kind === 'PASSIVE');
    expect(active).toHaveLength(12);
    expect(passive).toHaveLength(14);
  });

  it('ordres d appel jour et nuit conformes au livret', () => {
    expect(DAY_CALL_ORDER).toEqual([
      'charmeur', 'gouverneur', 'flibustier', 'medecin', 'canonniere', 'cuistot',
    ]);
    expect(NIGHT_CALL_ORDER).toEqual([
      'voleuse', 'oracle', 'sorciere', 'sirene', 'cache_sang', 'singe',
    ]);
  });

  it('les trois offensifs sont identifies', () => {
    expect([...OFFENSIVE_IDS].sort()).toEqual(['canonniere', 'flibustier', 'voleuse']);
  });

  it('chaque id est unique', () => {
    const ids = CHARACTERS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('charactersFor(7) renvoie les 7 du livret, dont le gouverneur', () => {
    const got = charactersFor(7);
    expect(got).toEqual([
      'charmeur', 'gouverneur', 'flibustier', 'medecin', 'voleuse', 'sirene', 'singe',
    ]);
  });

  it('charactersFor(12) renvoie exactement les 12 actifs', () => {
    const got = charactersFor(12);
    expect(got).toHaveLength(12);
    expect(got).toContain('gouverneur');
    expect(got.every((id) => DAY_CALL_ORDER.includes(id as never) || NIGHT_CALL_ORDER.includes(id as never))).toBe(true);
  });

  it('charactersFor(N>12) ajoute des passifs en plus des 12 actifs', () => {
    const got = charactersFor(15);
    expect(got).toHaveLength(15);
    expect(got.slice(0, 12).sort()).toEqual([...DAY_CALL_ORDER, ...NIGHT_CALL_ORDER].sort());
    expect(got.slice(12)).toEqual(['cartographe', 'pirate_vengeur', 'ange_gardien']);
  });

  it('charactersFor(26) distribue les 26 personnages, gouverneur inclus', () => {
    const got = charactersFor(26);
    expect(got).toHaveLength(26);
    expect(new Set(got).size).toBe(26);
    expect(got).toContain('gouverneur');
  });

  it('charactersFor inclut toujours le gouverneur', () => {
    for (let n = 7; n <= 26; n++) {
      expect(charactersFor(n)).toContain('gouverneur');
    }
  });

  it('getCharacter retourne la def pour un id valide', () => {
    expect(getCharacter('gouverneur').name).toBe('Le Gouverneur');
  });

  it('getCharacter leve pour un id inconnu', () => {
    expect(() => getCharacter('fantome' as never)).toThrow();
  });

  it('charactersFor rejette un effectif hors bornes', () => {
    expect(() => charactersFor(6)).toThrow();
    expect(() => charactersFor(27)).toThrow();
  });

  it('PASSIVE_PRIORITY contient exactement les 14 passifs', () => {
    const passiveIds = CHARACTERS.filter((c) => c.kind === 'PASSIVE').map((c) => c.id);
    expect([...PASSIVE_PRIORITY].sort()).toEqual([...passiveIds].sort());
  });
});
