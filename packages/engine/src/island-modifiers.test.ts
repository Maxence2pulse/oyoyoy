// packages/engine/src/island-modifiers.test.ts
import { describe, it, expect } from 'vitest';
import { applyIslandEffect } from './island-effects.js';
import { changeGold, defaultIslandMods } from './gold.js';
import type { GameState, PlayerState } from './types.js';

function P(id: string, gold = 3): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character: 'medecin', gold, maxGold: 7, alive: true };
}
function gs(players: PlayerState[]): GameState {
  return { players, phase: 'NAVIGATION', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], islandMods: defaultIslandMods() };
}

describe('modificateurs durables', () => {
  it('Corne d abondance : +1 sur chaque gain', () => {
    const s = gs([P('a', 2)]); applyIslandEffect(s, 'corne_abondance', []);
    changeGold(s, s.players[0]!, +3, [], 'GAIN'); // 2 + (3+1) = 6
    expect(s.players[0]!.gold).toBe(6);
  });
  it('Ile de l opulence : gains doubles', () => {
    const s = gs([P('a', 1)]); applyIslandEffect(s, 'ile_opulence', []);
    changeGold(s, s.players[0]!, +2, [], 'GAIN'); // 1 + (2*2) = 5
    expect(s.players[0]!.gold).toBe(5);
  });
  it('Tresor maudit : aucun gain', () => {
    const s = gs([P('a', 3)]); applyIslandEffect(s, 'tresor_maudit', []);
    changeGold(s, s.players[0]!, +3, [], 'GAIN');
    expect(s.players[0]!.gold).toBe(3);
  });
  it('Ile du mauvais oeil : -1 supplementaire par perte', () => {
    const s = gs([P('a', 5)]); applyIslandEffect(s, 'mauvais_oeil', []);
    changeGold(s, s.players[0]!, -2, [], 'LOSS'); // -3
    expect(s.players[0]!.gold).toBe(2);
  });
  it('Oeil pour oeil : pose retaliateOnLoss', () => {
    const s = gs([P('a')]); applyIslandEffect(s, 'oeil_pour_oeil', []);
    expect(s.islandMods!.retaliateOnLoss).toBe(true);
  });
});
