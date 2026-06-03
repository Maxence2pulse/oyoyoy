// packages/engine/src/island-chaos.test.ts
import { describe, it, expect } from 'vitest';
import { applyIslandEffect } from './island-effects.js';
import { defaultIslandMods } from './gold.js';
import { isVotableTarget } from './voting.js';
import type { GameState, PlayerState, CharacterId } from './types.js';

function P(id: string, character: CharacterId, over: Partial<PlayerState> = {}): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character, gold: 5, maxGold: 7, alive: true, ...over };
}
function gs(players: PlayerState[]): GameState {
  return { players, phase: 'DECOUVERTE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], islandMods: defaultIslandMods() };
}

describe('cartes de chaos', () => {
  it('Perroquet farceur : rotation des Cartes Personnage (hors Gouverneur)', () => {
    const s = gs([P('a', 'flibustier'), P('b', 'medecin'), P('g', 'gouverneur'), P('c', 'singe')]);
    applyIslandEffect(s, 'perroquet_farceur', []);
    // g (gouverneur) inchange ; a,b,c font une rotation entre eux
    expect(s.players.find((p) => p.id === 'g')!.character).toBe('gouverneur');
    const chars = [s.players.find((p) => p.id === 'a')!.character, s.players.find((p) => p.id === 'b')!.character, s.players.find((p) => p.id === 'c')!.character];
    expect([...chars].sort()).toEqual(['flibustier', 'medecin', 'singe'].sort()); // permutation
  });

  it('Triangle des Bermudes : permutation deterministe (gouverneur fixe)', () => {
    const s = gs([P('a', 'flibustier'), P('b', 'medecin'), P('g', 'gouverneur'), P('c', 'singe')]);
    applyIslandEffect(s, 'triangle_bermudes', []);
    expect(s.players.find((p) => p.id === 'g')!.character).toBe('gouverneur');
    const chars = s.players.filter((p) => p.id !== 'g').map((p) => p.character);
    expect([...chars].sort()).toEqual(['flibustier', 'medecin', 'singe'].sort());
  });

  it('Ile des Cannibales : pose un sacrifie inciblable + cannotVote + asleep', () => {
    const s = gs([P('g', 'gouverneur'), P('a', 'flibustier'), P('b', 'medecin')]);
    applyIslandEffect(s, 'ile_cannibales', []);
    const sac = s.islandMods!.sacrificedId!;
    expect(sac).toBeTruthy();
    const sacP = s.players.find((p) => p.id === sac)!;
    expect(sacP.cannotVote).toBe(true);
    expect(sacP.asleep).toBe(true);
    expect(isVotableTarget(s, 'a', sac)).toBe(false); // inciblable
  });

  it('Ile des Revelations : un PERSONA_PEEKED par vivant', () => {
    const s = gs([P('a', 'flibustier'), P('b', 'medecin'), P('c', 'singe')]);
    const ev = s.log;
    applyIslandEffect(s, 'ile_revelations', ev);
    const peeks = s.log.filter((e) => e.type === 'PERSONA_PEEKED');
    expect(peeks.length).toBe(3);
  });
});
