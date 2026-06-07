// packages/engine/src/amiral.test.ts
import { describe, it, expect } from 'vitest';
import { defaultIslandMods } from './gold.js';
import { applyAction } from './actions.js';
import type { PlayerState, GameState, CharacterId } from './types.js';

function P(id: string, character: CharacterId, gold = 5, maxGold = 7): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character, gold, maxGold, alive: true };
}

/** Etat PLANCHE avec la fenetre AMIRAL_VETO ouverte, un seul votant 'a' ayant vote 'x'. */
function gsAmiralVeto(): GameState {
  const players = [
    P('amiral', 'amiral'),
    P('a', 'cuistot', 4),
    P('x', 'flibustier', 5),
    P('gov', 'gouverneur', 5, 9),
  ];
  return {
    players, phase: 'PLANCHE', round: 2,
    awaiting: { type: 'AMIRAL_VETO', playerId: 'amiral' },
    currentIsland: null,
    vote: { voters: ['a'], ballots: { a: 'x' }, cost: 1 },
    winner: null, rngSeed: 1, log: [],
    // amiral et x ont decline : seul 'a' a vote -> le vote est pret a resoudre.
    _declined: ['amiral', 'x'],
    islandMods: defaultIslandMods(), _planche_done: false, _amiralUsed: false,
  };
}

describe("L'Amiral — veto du vote", () => {
  it('retirer le seul votant annule l elimination', () => {
    const s = gsAmiralVeto();
    const { state, events } = applyAction(s, { type: 'AMIRAL_REMOVE', playerId: 'amiral', voterId: 'a' });
    // 'x' n'est plus elimine (plus aucun votant) ; le tour s'enchaine ensuite.
    expect(state.players.find((p) => p.id === 'x')!.alive).toBe(true);
    expect(events).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'amiral', playerId: 'amiral' });
  });

  it('passer le veto laisse le vote suivre son cours (x elimine)', () => {
    const s = gsAmiralVeto();
    const { state } = applyAction(s, { type: 'AMIRAL_SKIP', playerId: 'amiral' });
    expect(state.players.find((p) => p.id === 'x')!.alive).toBe(false);
    expect(state._amiralUsed).toBe(true);
  });
});
