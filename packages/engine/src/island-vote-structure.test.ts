// packages/engine/src/island-vote-structure.test.ts
import { describe, it, expect } from 'vitest';
import { openVote } from './voting.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import { applyIslandEffect } from './island-effects.js';
import { defaultIslandMods } from './gold.js';
import type { GameState, PlayerState } from './types.js';

function P(id: string, gold = 5, over: Partial<PlayerState> = {}): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character: 'flibustier', gold, maxGold: 7, alive: true, ...over };
}
function gs(players: PlayerState[]): GameState {
  return { players, phase: 'PLANCHE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], islandMods: defaultIslandMods() };
}

describe('modificateurs de vote', () => {
  it('Tribut de la Planche : cout de vote = 2', () => {
    const s = gs([P('g', 5, { character: 'gouverneur' }), P('a'), P('b')]);
    applyIslandEffect(s, 'tribut_planche', []);
    openVote(s);
    expect(s.vote!.cost).toBe(2);
  });
  it('C est ma tournee : cout de vote = 0', () => {
    const s = gs([P('g', 5, { character: 'gouverneur' }), P('a', 1), P('b')]);
    applyIslandEffect(s, 'ma_tournee', []);
    openVote(s);
    expect(s.vote!.cost).toBe(0);
  });
  it('mods neutres : cout de vote = 1', () => {
    const s = gs([P('g', 5, { character: 'gouverneur' }), P('a'), P('b')]);
    openVote(s);
    expect(s.vote!.cost).toBe(1);
  });
});

describe('modificateurs de structure', () => {
  it('Ile du Repit pose skipPlanche', () => {
    const s = gs([P('a')]);
    applyIslandEffect(s, 'ile_repit', []);
    expect(s.islandMods!.skipPlanche).toBe(true);
  });
  it('Le Kraken est affame pose doublePlanche', () => {
    const s = gs([P('a')]);
    applyIslandEffect(s, 'kraken_affame', []);
    expect(s.islandMods!.doublePlanche).toBe(true);
  });
});

describe('structure de Planche (phases)', () => {
  // Que des flibustiers : aucun appel de Nuit, scanCallOrder renvoie null d'emblee.
  function nightState(mods: Partial<ReturnType<typeof defaultIslandMods>> = {}): GameState {
    const players = [
      P('g', 5, { character: 'gouverneur' }),
      P('a', 5),
      P('b', 5),
    ];
    return {
      players, phase: 'NUIT', round: 2, awaiting: null, currentIsland: 'x', vote: null,
      winner: null, rngSeed: 1, log: [], _callIndex: 0,
      islandMods: { ...defaultIslandMods(), ...mods },
    };
  }

  it('skipPlanche : la Nuit enchaine directement sur le tour suivant (pas de vote)', () => {
    const s = advance(nightState({ skipPlanche: true }));
    expect(s.round).toBe(3);
    expect(s.phase).toBe('DECOUVERTE');
    expect(s.vote).toBeNull();
  });

  it('sans skipPlanche : la Nuit entre en Planche (vote ouvert)', () => {
    const s = advance(nightState());
    expect(s.phase).toBe('PLANCHE');
    expect(s.awaiting?.type).toBe('VOTE_DECLARE');
  });

  it('doublePlanche : deux votes consecutifs avant le tour suivant', () => {
    let s = advance(nightState({ doublePlanche: true }));
    expect(s.phase).toBe('PLANCHE');
    // Premier vote : a et b declinent -> resolution sans elimination, puis 2e vote rouvert.
    for (let guard = 0; guard < 10 && s.awaiting?.type === 'VOTE_DECLARE' && (s._plancheCount ?? 0) < 1; guard++) {
      s = applyAction(s, { type: 'VOTE_DECLARE', playerId: s.awaiting.playerId, willVote: false }).state;
    }
    // Toujours en Planche : un 2e vote a ete rouvert.
    expect(s.phase).toBe('PLANCHE');
    expect(s._plancheCount).toBe(1);
    expect(s.awaiting?.type).toBe('VOTE_DECLARE');
    // Second vote : tout le monde decline a nouveau -> tour suivant.
    for (let guard = 0; guard < 10 && s.awaiting?.type === 'VOTE_DECLARE'; guard++) {
      s = applyAction(s, { type: 'VOTE_DECLARE', playerId: s.awaiting.playerId, willVote: false }).state;
    }
    expect(s.round).toBe(3);
    expect(s.phase).toBe('DECOUVERTE');
  });
});
