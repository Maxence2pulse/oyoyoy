// packages/engine/src/island-effects.test.ts
import { describe, it, expect } from 'vitest';
import { applyIslandEffect, ISLAND_EFFECTS } from './island-effects.js';
import { defaultIslandMods } from './gold.js';
import { ISLANDS } from '@oye/content';
import type { GameState, PlayerState, GameEvent } from './types.js';

function P(id: string, gold = 5): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character: 'flibustier', gold, maxGold: 7, alive: true };
}
function gs(players: PlayerState[]): GameState {
  return { players, phase: 'DECOUVERTE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], islandMods: defaultIslandMods() };
}

describe('island-effects (cadre)', () => {
  it('Ile deserte n a aucun effet', () => {
    const s = gs([P('a'), P('b')]);
    const ev: GameEvent[] = [];
    applyIslandEffect(s, 'ile_deserte', ev);
    expect(s.players.map((p) => p.gold)).toEqual([5, 5]);
  });

  it('un handler existe pour chacune des 37 Cartes Ile classiques', () => {
    expect(ISLANDS).toHaveLength(37);
    for (const island of ISLANDS) expect(typeof ISLAND_EFFECTS[island.id]).toBe('function');
  });
});
