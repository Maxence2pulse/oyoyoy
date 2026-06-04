// packages/engine/src/cartographe.test.ts
import { describe, it, expect } from 'vitest';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { defaultIslandMods } from './gold.js';
import { createRng, roundSeed, ISLAND_SALT } from './rng.js';
import { ISLANDS } from '@oye/content';
import type { GameState, PlayerState } from './types.js';

function P(id: string, character: import('./types.js').CharacterId, gold: number, maxGold = 7, faction: import('./types.js').Faction = 'PIRATE'): PlayerState {
  return { id, name: id, isBot: false, faction, character, gold, maxGold, alive: true };
}

/** Gouverneur endormi pour eviter une victoire immediate, sans interferer. */
function noble(): PlayerState {
  return { ...P('g1', 'gouverneur', 10, 10, 'NOBLE'), asleep: true };
}

/**
 * GameState en DECOUVERTE avec currentIsland=null : advance revele le candidat
 * primaire deterministe a partir du seed/round (1er tirage RNG).
 */
function gs(players: PlayerState[], seed = 7, round = 2): GameState {
  return {
    players,
    phase: 'DECOUVERTE',
    round,
    awaiting: null,
    currentIsland: null,
    vote: null,
    winner: null,
    rngSeed: seed,
    log: [],
    islandMods: defaultIslandMods(),
    pendingInterrupts: [],
  };
}

/** Recompute les N premiers candidats deterministes (memes que le moteur). */
function expectedCandidates(seed: number, round: number, n: number): string[] {
  const rng = createRng(roundSeed(seed, round, ISLAND_SALT));
  const out: string[] = [];
  for (let guard = 0; guard < 1000 && out.length < n; guard++) {
    const id = ISLANDS[rng.int(ISLANDS.length)]!.id;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

describe('Cartographe — revelation d Ile interactive (effet differe)', () => {
  it('cas 1 : avec un Cartographe vivant, advance pose CARTOGRAPHE_CHOOSE avec 2 candidats, effet NON applique', () => {
    const carto = P('c1', 'cartographe', 5);
    const s = advance(gs([carto, noble()], 7, 2));

    const [c1, c2] = expectedCandidates(7, 2, 2);
    expect(c1).toBe('coffre_tresor'); // candidat primaire deterministe
    expect(s.awaiting).toEqual({ type: 'CARTOGRAPHE_CHOOSE', playerId: 'c1', candidates: [c1, c2] });
    expect(s.phase).toBe('DECOUVERTE');
    // L effet de coffre_tresor (+1 a tous) N est PAS encore applique.
    expect(s.players.find((p) => p.id === 'c1')!.gold).toBe(5);
    expect(s.log.some((e) => e.type === 'GOLD_CHANGED')).toBe(false);
    expect(s.log.some((e) => e.type === 'ISLAND_EFFECT_APPLIED')).toBe(false);
  });

  it('cas 1b : determinisme — meme seed/round => memes 2 candidats', () => {
    const a = advance(gs([P('c1', 'cartographe', 5), noble()], 7, 2));
    const b = advance(gs([P('c1', 'cartographe', 5), noble()], 7, 2));
    expect(a.awaiting).toEqual(b.awaiting);
    expect(a._islandCandidates).toEqual(b._islandCandidates);
  });

  it('cas 2 : enumerate propose un CARTOGRAPHE_PICK par candidat', () => {
    const s = advance(gs([P('c1', 'cartographe', 5), noble()], 7, 2));
    const [c1, c2] = expectedCandidates(7, 2, 2);
    const acts = enumerateLegalActions(s, 'c1');
    expect(acts).toEqual([
      { type: 'CARTOGRAPHE_PICK', playerId: 'c1', islandId: c1 },
      { type: 'CARTOGRAPHE_PICK', playerId: 'c1', islandId: c2 },
    ]);
  });

  it('cas 3 : CARTOGRAPHE_PICK -> currentIsland = choix, effet applique, ISLAND_CHOSEN, NAVIGATION', () => {
    const carto = P('c1', 'cartographe', 5);
    const flib = P('f1', 'flibustier', 4);
    const s = advance(gs([carto, flib, noble()], 7, 2));
    const c2 = expectedCandidates(7, 2, 2)[1]!; // 2e candidat = remedes_perimes

    const { state, events } = applyAction(s, { type: 'CARTOGRAPHE_PICK', playerId: 'c1', islandId: c2 });
    expect(events).toContainEqual({ type: 'ISLAND_CHOSEN', islandId: c2, byPlayerId: 'c1' });
    expect(state.currentIsland).toBe(c2);
    // remedes_perimes : pose islandMods.medecinCap=1, pas de GOLD ; effet applique.
    expect(state.islandMods?.medecinCap).toBe(1);
    expect(state.phase).toBe('NAVIGATION');
  });

  it('cas 3b : choisir le candidat primaire applique bien son effet (+1 a tous pour coffre_tresor)', () => {
    const carto = P('c1', 'cartographe', 5);
    const s = advance(gs([carto, noble()], 7, 2));
    const c1 = expectedCandidates(7, 2, 2)[0]!; // coffre_tresor

    const { state } = applyAction(s, { type: 'CARTOGRAPHE_PICK', playerId: 'c1', islandId: c1 });
    expect(state.currentIsland).toBe('coffre_tresor');
    expect(state.players.find((p) => p.id === 'c1')!.gold).toBe(6); // +1
  });

  it('cas 4 : sans Cartographe -> comportement identique a l actuel (ile + effet, pas de requete)', () => {
    const flib = P('f1', 'flibustier', 4);
    const autre = P('a1', 'oracle', 4);
    const s = advance(gs([flib, autre, noble()], 7, 2));

    expect(s.awaiting?.type).not.toBe('CARTOGRAPHE_CHOOSE');
    // Le candidat primaire est tire ET son effet applique dans la meme passe.
    expect(s.currentIsland).toBe('coffre_tresor');
    // coffre_tresor : +1 a tous.
    expect(s.players.find((p) => p.id === 'f1')!.gold).toBe(5);
    expect(s.players.find((p) => p.id === 'a1')!.gold).toBe(5);
    expect(s.phase).toBe('NAVIGATION');
  });

  it('throw : CARTOGRAPHE_PICK hors candidats', () => {
    const s = advance(gs([P('c1', 'cartographe', 5), noble()], 7, 2));
    expect(() => applyAction(s, { type: 'CARTOGRAPHE_PICK', playerId: 'c1', islandId: 'volcan' })).toThrow();
  });
});
