// packages/content/src/characters.test.ts
import { describe, it, expect } from 'vitest';
import {
  CHARACTERS,
  DAY_CALL_ORDER,
  NIGHT_CALL_ORDER,
  OFFENSIVE_IDS,
  SPECTRE_IDS,
  FEMININE_IDS,
  PASSIVE_PRIORITY,
  charactersFor,
  getCharacter,
} from './characters.js';

describe('characters', () => {
  it('contient 12 actifs et 16 passifs (28 au total)', () => {
    const active = CHARACTERS.filter((c) => c.kind === 'DAY' || c.kind === 'NIGHT');
    const passive = CHARACTERS.filter((c) => c.kind === 'PASSIVE');
    expect(active).toHaveLength(12);
    expect(passive).toHaveLength(16);
    expect(CHARACTERS).toHaveLength(28);
  });

  it('ordres d appel jour et nuit conformes au livret', () => {
    expect(DAY_CALL_ORDER).toEqual([
      'charmeur', 'gouverneur', 'medecin', 'flibustier', 'canonniere', 'cuistot', 'voleuse', 'singe',
    ]);
    expect(NIGHT_CALL_ORDER).toEqual([
      'oracle', 'sirene', 'cache_sang', 'sorciere',
    ]);
  });

  it('les trois offensifs sont identifies', () => {
    expect([...OFFENSIVE_IDS].sort()).toEqual(['canonniere', 'flibustier', 'voleuse']);
  });

  it('les Spectres sont le Flibustier et la Canonniere', () => {
    expect([...SPECTRE_IDS].sort()).toEqual(['canonniere', 'flibustier']);
  });

  it('les personnages feminins sont correctement marques (Honneur aux dames)', () => {
    expect([...FEMININE_IDS].sort()).toEqual(
      ['canonniere', 'demoiselle', 'marionnettiste', 'mendiante', 'oracle', 'sirene', 'sorciere', 'voleuse'].sort(),
    );
  });

  it('chaque id est unique', () => {
    const ids = CHARACTERS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('charactersFor(7) renvoie le set essentiel du livret, dont le gouverneur', () => {
    const got = charactersFor(7);
    expect(got).toEqual([
      'charmeur', 'gouverneur', 'flibustier', 'canonniere', 'cuistot', 'singe', 'cache_sang',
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
    expect(got.slice(12)).toEqual(['vengeur', 'demoiselle', 'somnambule']);
  });

  it('charactersFor(20) distribue 20 personnages distincts, gouverneur inclus', () => {
    const got = charactersFor(20);
    expect(got).toHaveLength(20);
    expect(new Set(got).size).toBe(20);
    expect(got).toContain('gouverneur');
  });

  it('charactersFor inclut toujours le gouverneur', () => {
    for (let n = 7; n <= 20; n++) {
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
    expect(() => charactersFor(21)).toThrow();
  });

  it('PASSIVE_PRIORITY contient exactement les 16 passifs', () => {
    const passiveIds = CHARACTERS.filter((c) => c.kind === 'PASSIVE').map((c) => c.id);
    expect([...PASSIVE_PRIORITY].sort()).toEqual([...passiveIds].sort());
  });
});
