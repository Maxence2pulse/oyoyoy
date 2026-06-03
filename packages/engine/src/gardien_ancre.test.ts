// packages/engine/src/gardien_ancre.test.ts
import { describe, it, expect } from 'vitest';
import { defaultIslandMods } from './gold.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { PlayerState, GameState } from './types.js';

/** Construit un PlayerState minimal. */
function P(id: string, character: import('./types.js').CharacterId, gold: number, maxGold = 7): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character, gold, maxGold, alive: true };
}

/**
 * Construit un GameState minimal en NUIT avec une requete ABILITY pour le
 * Flibustier `shooterId`. islandMods est reinitialise (pas de Oeil-pour-oeil).
 */
function gsWithFlibustierTurn(players: PlayerState[], shooterId: string): GameState {
  return {
    players,
    phase: 'NUIT',
    round: 2,
    awaiting: { type: 'ABILITY', playerId: shooterId, character: 'flibustier' },
    currentIsland: null,
    vote: null,
    winner: null,
    rngSeed: 1,
    log: [],
    islandMods: defaultIslandMods(),
  };
}

describe('Gardien de l\'Ancre', () => {
  it('perte non mortelle (-3) -> offre GARDIEN_ANCRE presentee EN PREMIER', () => {
    const flib = P('flib', 'flibustier', 5);
    const cible = P('cible', 'medecin', 5); // 5 - 3 = 2, survit
    const ga = P('ga', 'gardien_ancre', 6);
    const s = gsWithFlibustierTurn([flib, cible, ga], 'flib');

    let state = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'cible' }).state;
    expect(state.players.find((p) => p.id === 'cible')!.alive).toBe(true);
    expect(state.players.find((p) => p.id === 'cible')!.gold).toBe(2);

    // L'offre Gardien est empilee en premier.
    expect(state.pendingInterrupts?.[0]).toEqual({
      kind: 'GARDIEN_ANCRE', playerId: 'ga', victimId: 'cible', amount: 3, preGold: 5, lethal: false,
    });

    state = advance(state);
    expect(state.awaiting).toMatchObject({
      type: 'PASSIVE',
      playerId: 'ga',
      offer: { kind: 'GARDIEN_ANCRE', victimId: 'cible', amount: 3, preGold: 5, lethal: false },
    });

    const actions = enumerateLegalActions(state, 'ga');
    expect(actions).toContainEqual({ type: 'PASSIVE_SKIP', playerId: 'ga' });
    expect(actions).toContainEqual({ type: 'GARDIEN_ANCRE_ABSORB', playerId: 'ga', victimId: 'cible' });
  });

  it('ABSORB (non mortel) -> victime restauree a 5, Gardien 6 -> 3', () => {
    const flib = P('flib', 'flibustier', 5);
    const cible = P('cible', 'medecin', 5);
    const ga = P('ga', 'gardien_ancre', 6);
    const s = gsWithFlibustierTurn([flib, cible, ga], 'flib');

    let state = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'cible' }).state;
    state = advance(state);
    expect(state.awaiting?.type).toBe('PASSIVE');

    const { state: after, events } = applyAction(state, { type: 'GARDIEN_ANCRE_ABSORB', playerId: 'ga', victimId: 'cible' });
    expect(after.players.find((p) => p.id === 'cible')!.gold).toBe(5);
    expect(after.players.find((p) => p.id === 'cible')!.alive).toBe(true);
    expect(after.players.find((p) => p.id === 'ga')!.gold).toBe(3);
    expect(events).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'gardien_ancre', playerId: 'ga' });
  });

  it('coup mortel -> offre lethal:true ; ABSORB ressuscite la victime, le Capitaine en aval est jete', () => {
    const flib = P('flib', 'flibustier', 5);
    const cible = P('cible', 'medecin', 2); // 2 - 3 -> meurt
    const ga = P('ga', 'gardien_ancre', 6);
    const cap = P('cap', 'capitaine', 4);
    const s = gsWithFlibustierTurn([flib, cible, ga, cap], 'flib');

    let state = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'cible' }).state;
    expect(state.players.find((p) => p.id === 'cible')!.alive).toBe(false);

    // Gardien en tete (avant le Capitaine), avec lethal:true.
    // La cible n'avait que 2 or : la perte effective (realized) est 2 (plancher a 0).
    expect(state.pendingInterrupts?.[0]).toEqual({
      kind: 'GARDIEN_ANCRE', playerId: 'ga', victimId: 'cible', amount: 2, preGold: 2, lethal: true,
    });
    // Le Capitaine est bien empile (en aval).
    expect((state.pendingInterrupts ?? []).some((o) => o.kind === 'CAPITAINE')).toBe(true);

    state = advance(state);
    expect(state.awaiting).toMatchObject({ type: 'PASSIVE', playerId: 'ga', offer: { kind: 'GARDIEN_ANCRE', lethal: true } });

    const { state: after, events } = applyAction(state, { type: 'GARDIEN_ANCRE_ABSORB', playerId: 'ga', victimId: 'cible' });
    // Victime ressuscitee a preGold=2.
    const victim = after.players.find((p) => p.id === 'cible')!;
    expect(victim.alive).toBe(true);
    expect(victim.gold).toBe(2);
    expect(events).toContainEqual({ type: 'PLAYER_REVIVED', playerId: 'cible', byPlayerId: 'ga', gold: 2 });
    // Gardien -2 (6 -> 4) : il encaisse la perte effective.
    expect(after.players.find((p) => p.id === 'ga')!.gold).toBe(4);

    // La cascade revalide : l'offre Capitaine devient invalide (victime vivante) -> jetee.
    const advanced = advance(after);
    const stillCapitaine = advanced.awaiting?.type === 'PASSIVE'
      && advanced.awaiting.offer.kind === 'CAPITAINE';
    expect(stillCapitaine).toBe(false);
    expect(advanced.players.find((p) => p.id === 'cible')!.alive).toBe(true);
  });

  it('PASSIVE_SKIP -> la perte demeure', () => {
    const flib = P('flib', 'flibustier', 5);
    const cible = P('cible', 'medecin', 5);
    const ga = P('ga', 'gardien_ancre', 6);
    const s = gsWithFlibustierTurn([flib, cible, ga], 'flib');

    let state = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'cible' }).state;
    state = advance(state);
    expect(state.awaiting?.type).toBe('PASSIVE');

    const { state: after } = applyAction(state, { type: 'PASSIVE_SKIP', playerId: 'ga' });
    expect(after.players.find((p) => p.id === 'cible')!.gold).toBe(2);
    expect(after.players.find((p) => p.id === 'ga')!.gold).toBe(6);
  });

  it('Gardien === la victime -> pas d offre', () => {
    const flib = P('flib', 'flibustier', 5);
    const ga = P('ga', 'gardien_ancre', 5); // c'est lui la cible
    const tiers = P('tiers', 'medecin', 5);
    const s = gsWithFlibustierTurn([flib, ga, tiers], 'flib');

    const state = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'ga' }).state;
    const hasGaOffer = (state.pendingInterrupts ?? []).some((o) => o.kind === 'GARDIEN_ANCRE');
    expect(hasGaOffer).toBe(false);
  });
});
