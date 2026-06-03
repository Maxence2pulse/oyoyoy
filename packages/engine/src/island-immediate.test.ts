// packages/engine/src/island-immediate.test.ts
import { describe, it, expect } from 'vitest';
import { applyIslandEffect } from './island-effects.js';
import { defaultIslandMods } from './gold.js';
import type { GameState, PlayerState, GameEvent } from './types.js';

function P(id: string, gold: number, over: Partial<PlayerState> = {}): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character: 'flibustier', gold, maxGold: 7, alive: true, ...over };
}
function run(islandId: string, players: PlayerState[]): GameState {
  const s: GameState = { players, phase: 'DECOUVERTE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], islandMods: defaultIslandMods() };
  const ev: GameEvent[] = [];
  applyIslandEffect(s, islandId, ev);
  return s;
}
const gold = (s: GameState) => s.players.map((p) => p.gold);

describe('effets immediats', () => {
  it('Coffre au tresor : tous +1', () => {
    expect(gold(run('coffre_tresor', [P('a', 3), P('b', 5)]))).toEqual([4, 6]);
  });
  it('Attaque de serpents : tous -1', () => {
    expect(gold(run('attaque_serpents', [P('a', 3), P('b', 1)]))).toEqual([2, 0]);
  });
  it('Volcan : tous -2', () => {
    expect(gold(run('volcan', [P('a', 5), P('b', 1)]))).toEqual([3, 0]);
  });
  it('Caverne doree : le strictement plus pauvre +3', () => {
    expect(gold(run('caverne_doree', [P('a', 2), P('b', 5), P('c', 4)]))).toEqual([5, 5, 4]);
  });
  it('Caverne doree : rien si egalite au minimum', () => {
    expect(gold(run('caverne_doree', [P('a', 2), P('b', 2), P('c', 4)]))).toEqual([2, 2, 4]);
  });
  it('Ile du Reconfort : <=3 or +1', () => {
    expect(gold(run('ile_reconfort', [P('a', 3), P('b', 4), P('c', 1)]))).toEqual([4, 4, 2]);
  });
  it('Totem de Cupidite : >=6 or -1', () => {
    expect(gold(run('totem_cupidite', [P('a', 6), P('b', 7), P('c', 5)]))).toEqual([5, 6, 5]);
  });
  it('Crabe geant : le plus riche -2 (tous si egalite)', () => {
    expect(gold(run('crabe_geant', [P('a', 7), P('b', 7), P('c', 3)]))).toEqual([5, 5, 3]);
  });
  it('Revolte des Flots : Gouverneur strictement + riche -> autres +1, lui -1', () => {
    const s = run('revolte_flots', [P('g', 7, { character: 'gouverneur', maxGold: 10 }), P('a', 3), P('b', 4)]);
    expect(gold(s)).toEqual([6, 4, 5]);
  });
  it('Revolte des Flots : sans suprematie du Gouverneur, aucun effet', () => {
    const s = run('revolte_flots', [P('g', 4, { character: 'gouverneur', maxGold: 10 }), P('a', 4), P('b', 4)]);
    expect(gold(s)).toEqual([4, 4, 4]);
  });
});
