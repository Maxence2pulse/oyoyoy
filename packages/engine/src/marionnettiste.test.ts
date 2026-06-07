// packages/engine/src/marionnettiste.test.ts
import { describe, it, expect } from 'vitest';
import { defaultIslandMods } from './gold.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { PlayerState, GameState, CharacterId } from './types.js';

function P(id: string, character: CharacterId, gold = 5, maxGold = 7): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character, gold, maxGold, alive: true };
}

/** Etat en NAVIGATION avec la fenetre MARIONNETTISTE_OFFER ouverte pour `meId`. */
function gsMarionnettiste(players: PlayerState[], meId: string): GameState {
  return {
    players, phase: 'NAVIGATION', round: 2,
    awaiting: { type: 'MARIONNETTISTE_OFFER', playerId: meId },
    currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [],
    islandMods: defaultIslandMods(), _naviIndex: 1, _callIndex: 0,
  };
}

describe('La Marionnettiste', () => {
  it('echange deux joueurs a or EGAL puis vole 1 or a l un d eux', () => {
    const mar = P('mar', 'marionnettiste', 5);
    const a = P('a', 'cuistot', 3);
    const b = P('b', 'oracle', 3); // meme or que a
    const gov = P('gov', 'gouverneur', 5, 9);
    const s = gsMarionnettiste([mar, a, b, gov], 'mar');

    const acts = enumerateLegalActions(s, 'mar');
    expect(acts).toContainEqual({ type: 'MARIONNETTISTE_SWAP', playerId: 'mar', aId: 'a', bId: 'b', stealFromId: 'a' });

    const { state, events } = applyAction(s, { type: 'MARIONNETTISTE_SWAP', playerId: 'mar', aId: 'a', bId: 'b', stealFromId: 'a' });
    // Cartes Personnage echangees.
    expect(state.players.find((p) => p.id === 'a')!.character).toBe('oracle');
    expect(state.players.find((p) => p.id === 'b')!.character).toBe('cuistot');
    // 1 or vole a 'a' vers la Marionnettiste.
    expect(state.players.find((p) => p.id === 'a')!.gold).toBe(2);
    expect(state.players.find((p) => p.id === 'mar')!.gold).toBe(6);
    expect(events).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'marionnettiste', playerId: 'mar' });
  });

  it('ne propose pas de paire a or different, ni le Gouverneur', () => {
    const mar = P('mar', 'marionnettiste', 5);
    const a = P('a', 'cuistot', 3);
    const b = P('b', 'oracle', 4); // or different de a
    const gov = P('gov', 'gouverneur', 3, 9); // meme or que a mais Gouverneur -> exclu
    const s = gsMarionnettiste([mar, a, b, gov], 'mar');

    const swaps = enumerateLegalActions(s, 'mar').filter((x) => x.type === 'MARIONNETTISTE_SWAP');
    // Aucune paire a or egal valide (a=3 vs b=4 ; gov exclu).
    expect(swaps).toHaveLength(0);
  });

  it('SKIP ne change rien', () => {
    const mar = P('mar', 'marionnettiste', 5);
    const a = P('a', 'cuistot', 3);
    const b = P('b', 'oracle', 3);
    const gov = P('gov', 'gouverneur', 5, 9);
    const s = gsMarionnettiste([mar, a, b, gov], 'mar');
    const { state } = applyAction(s, { type: 'MARIONNETTISTE_SKIP', playerId: 'mar' });
    expect(state.players.find((p) => p.id === 'a')!.character).toBe('cuistot');
    expect(state.players.find((p) => p.id === 'mar')!.gold).toBe(5);
  });
});
