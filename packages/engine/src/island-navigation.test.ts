// packages/engine/src/island-navigation.test.ts
import { describe, it, expect } from 'vitest';
import { advance } from './phases.js';
import { applyIslandEffect } from './island-effects.js';
import { defaultIslandMods } from './gold.js';
import type { GameState, PlayerState } from './types.js';

function gs(): GameState {
  return { players: [], phase: 'DECOUVERTE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], islandMods: defaultIslandMods() };
}
function P(id: string, character: PlayerState['character']): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character, gold: 5, maxGold: 7, alive: true };
}

describe('structure de Navigation', () => {
  it('Vents contraires pose skipNavigation', () => {
    const s = gs(); applyIslandEffect(s, 'vents_contraires', []);
    expect(s.islandMods!.skipNavigation).toBe(true);
  });
  it('Ile deserte et Nuit noire ne posent aucun modificateur', () => {
    const s1 = gs(); applyIslandEffect(s1, 'ile_deserte', []);
    const s2 = gs(); applyIslandEffect(s2, 'nuit_noire', []);
    expect(s1.islandMods).toEqual(defaultIslandMods());
    expect(s2.islandMods).toEqual(defaultIslandMods());
  });
  it('Echos des Abysses pose sireneTwice', () => {
    const s = gs(); applyIslandEffect(s, 'echos_abysses', []);
    expect(s.islandMods!.sireneTwice).toBe(true);
  });
});

describe('saut de Navigation (phases)', () => {
  // Une Navigation comporte au moins un appel de jour (medecin). Sous skipNavigation,
  // aucun appel de jour ne doit etre sollicite : on passe directement a la Nuit.
  function navState(mods: Partial<ReturnType<typeof defaultIslandMods>> = {}): GameState {
    const players = [P('g', 'gouverneur'), P('m', 'medecin'), P('a', 'flibustier')];
    return {
      players, phase: 'NAVIGATION', round: 2, awaiting: null, currentIsland: 'x', vote: null,
      winner: null, rngSeed: 1, log: [], _callIndex: 0,
      islandMods: { ...defaultIslandMods(), ...mods },
    };
  }

  it('skipNavigation : aucun appel de jour, on entre directement en Nuit', () => {
    const s = advance(navState({ skipNavigation: true }));
    // Le Medecin (jour) ne doit pas etre sollicite ; on doit etre passe en Nuit
    // (qui n'a aucun personnage de nuit ici -> Planche).
    expect(s.phase === 'NUIT' || s.phase === 'PLANCHE').toBe(true);
    if (s.awaiting?.type === 'ABILITY') {
      expect(s.awaiting.character).not.toBe('medecin');
    }
  });

  it('sans skipNavigation : un personnage de jour est sollicite', () => {
    const s = advance(navState());
    expect(s.awaiting?.type).toBe('ABILITY');
    // Le premier appelable de jour present (gouverneur precede medecin dans DAY_CALL_ORDER).
    expect(s.awaiting?.type === 'ABILITY' && s.awaiting.character).toBe('gouverneur');
  });
});
