// packages/engine/src/maitre_poudre.test.ts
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
 * Gouverneur `govId`. islandMods est reinitialise (pas d'effets d'Ile).
 */
function gsWithGouverneurTurn(players: PlayerState[], govId: string): GameState {
  return {
    players,
    phase: 'NUIT',
    round: 2,
    awaiting: { type: 'ABILITY', playerId: govId, character: 'gouverneur' },
    currentIsland: null,
    vote: null,
    winner: null,
    rngSeed: 1,
    log: [],
    islandMods: defaultIslandMods(),
  };
}

describe('Maitre de la Poudre', () => {
  it('Gouverneur draine (-2) une cible a 6 or (->4) : un Maitre vivant a 3 or -> offre MAITRE_POUDRE', () => {
    const gov = P('gov', 'gouverneur', 5, 10);
    const cible = P('cible', 'medecin', 6);
    const mp = P('mp', 'maitre_poudre', 3);
    const s = gsWithGouverneurTurn([gov, cible, mp], 'gov');

    // Le Gouverneur draine la cible (-2) -> 6-2=4, la cible survit.
    let state = applyAction(s, {
      type: 'GOUVERNEUR_ACTION', playerId: 'gov', character: 'gouverneur', mode: 'DRAIN', targetId: 'cible',
    }).state;

    expect(state.players.find((p) => p.id === 'cible')!.gold).toBe(4);
    expect(state.players.find((p) => p.id === 'cible')!.alive).toBe(true);

    // advance draine la file et pose awaiting=PASSIVE pour le Maitre de la Poudre.
    state = advance(state);
    expect(state.awaiting).toMatchObject({
      type: 'PASSIVE',
      playerId: 'mp',
      offer: { kind: 'MAITRE_POUDRE', playerId: 'mp', victimId: 'cible' },
    });
  });

  it('enumerateLegalActions propose PASSIVE_SKIP + MAITRE_POUDRE_SPEND amount=1..3 (borne par or du Maitre)', () => {
    const gov = P('gov', 'gouverneur', 5, 10);
    const cible = P('cible', 'medecin', 6);
    const mp = P('mp', 'maitre_poudre', 3);
    const s = gsWithGouverneurTurn([gov, cible, mp], 'gov');

    let state = applyAction(s, {
      type: 'GOUVERNEUR_ACTION', playerId: 'gov', character: 'gouverneur', mode: 'DRAIN', targetId: 'cible',
    }).state;
    state = advance(state);
    expect(state.awaiting?.type).toBe('PASSIVE');

    const actions = enumerateLegalActions(state, 'mp');
    expect(actions).toContainEqual({ type: 'PASSIVE_SKIP', playerId: 'mp' });
    expect(actions).toContainEqual({ type: 'MAITRE_POUDRE_SPEND', playerId: 'mp', victimId: 'cible', amount: 1 });
    expect(actions).toContainEqual({ type: 'MAITRE_POUDRE_SPEND', playerId: 'mp', victimId: 'cible', amount: 2 });
    expect(actions).toContainEqual({ type: 'MAITRE_POUDRE_SPEND', playerId: 'mp', victimId: 'cible', amount: 3 });
    // Pas de amount=4 (borne par or=3 du Maitre)
    expect(actions.some((a) => a.type === 'MAITRE_POUDRE_SPEND' && a.amount === 4)).toBe(false);
  });

  it('MAITRE_POUDRE_SPEND amount=2 -> Maitre -2, victime -2 supplementaires', () => {
    const gov = P('gov', 'gouverneur', 5, 10);
    const cible = P('cible', 'medecin', 6);
    const mp = P('mp', 'maitre_poudre', 3);
    const s = gsWithGouverneurTurn([gov, cible, mp], 'gov');

    let state = applyAction(s, {
      type: 'GOUVERNEUR_ACTION', playerId: 'gov', character: 'gouverneur', mode: 'DRAIN', targetId: 'cible',
    }).state;
    // Apres DRAIN : cible=4, Maitre=3
    state = advance(state);
    expect(state.awaiting?.type).toBe('PASSIVE');

    const { state: after, events } = applyAction(state, {
      type: 'MAITRE_POUDRE_SPEND', playerId: 'mp', victimId: 'cible', amount: 2,
    });

    // Maitre : 3 - 2 = 1
    expect(after.players.find((p) => p.id === 'mp')!.gold).toBe(1);
    // Victime : 4 - 2 = 2
    expect(after.players.find((p) => p.id === 'cible')!.gold).toBe(2);
    expect(after.players.find((p) => p.id === 'cible')!.alive).toBe(true);
    // Events attendus
    expect(events).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'maitre_poudre', playerId: 'mp' });
    // Deux GOLD_CHANGED : un pour le Maitre (-2), un pour la victime (-2)
    const goldEvents = events.filter((e) => e.type === 'GOLD_CHANGED');
    expect(goldEvents.length).toBeGreaterThanOrEqual(2);
  });

  it('perte mortelle initiale (victime morte) -> pas d offre MAITRE_POUDRE (mais offre CAPITAINE possible)', () => {
    // Gouverneur draine (-2) une cible a exactement 2 or -> cible morte
    const gov = P('gov', 'gouverneur', 5, 10);
    const cible = P('cible', 'medecin', 2); // 2 - 2 = 0 -> morte
    const mp = P('mp', 'maitre_poudre', 3);
    const s = gsWithGouverneurTurn([gov, cible, mp], 'gov');

    let state = applyAction(s, {
      type: 'GOUVERNEUR_ACTION', playerId: 'gov', character: 'gouverneur', mode: 'DRAIN', targetId: 'cible',
    }).state;

    // La cible est morte (0 or) : pas d'offre MAITRE_POUDRE en file.
    expect(state.players.find((p) => p.id === 'cible')!.alive).toBe(false);
    const hasMPOffer = (state.pendingInterrupts ?? []).some((o) => o.kind === 'MAITRE_POUDRE');
    expect(hasMPOffer).toBe(false);
  });

  it('Maitre a 0 or -> pas d offre MAITRE_POUDRE', () => {
    const gov = P('gov', 'gouverneur', 5, 10);
    const cible = P('cible', 'medecin', 6);
    const mp = P('mp', 'maitre_poudre', 0); // 0 or : non solvable
    const s = gsWithGouverneurTurn([gov, cible, mp], 'gov');

    let state = applyAction(s, {
      type: 'GOUVERNEUR_ACTION', playerId: 'gov', character: 'gouverneur', mode: 'DRAIN', targetId: 'cible',
    }).state;

    const hasMPOffer = (state.pendingInterrupts ?? []).some((o) => o.kind === 'MAITRE_POUDRE');
    expect(hasMPOffer).toBe(false);

    // advance ne doit pas poser d'awaiting PASSIVE pour le Maitre
    state = advance(state);
    const awaitingMP = state.awaiting?.type === 'PASSIVE' &&
      state.awaiting.offer.kind === 'MAITRE_POUDRE';
    expect(awaitingMP).toBe(false);
  });
});
