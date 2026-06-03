// packages/engine/src/capitaine.test.ts
import { describe, it, expect } from 'vitest';
import { defaultIslandMods } from './gold.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { enqueueAbilityLossOffers } from './passives.js';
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

describe('Capitaine', () => {
  it('un Flibustier (-3) tue une cible a 3 or -> offre CAPITAINE presentee a un Capitaine vivant', () => {
    const flib = P('flib', 'flibustier', 5);
    const cible = P('cible', 'medecin', 3);
    const cap = P('cap', 'capitaine', 4);
    const s = gsWithFlibustierTurn([flib, cible, cap], 'flib');

    // Le Flibustier tire sur la cible (-3) -> cible morte (0).
    let state = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'cible' }).state;

    // La cible est morte ; pas d'autre passif de mort -> la seule offre en file est CAPITAINE.
    expect(state.players.find((p) => p.id === 'cible')!.alive).toBe(false);

    // advance draine la file et pose awaiting=PASSIVE pour le Capitaine.
    state = advance(state);
    expect(state.awaiting).toMatchObject({
      type: 'PASSIVE',
      playerId: 'cap',
      offer: { kind: 'CAPITAINE', playerId: 'cap', killerId: 'flib', victimId: 'cible' },
    });

    const actions = enumerateLegalActions(state, 'cap');
    expect(actions).toContainEqual({ type: 'PASSIVE_SKIP', playerId: 'cap' });
    expect(actions).toContainEqual({ type: 'CAPITAINE_TAKE', playerId: 'cap', killerId: 'flib' });
  });

  it('CAPITAINE_TAKE -> tueur -1, Capitaine +1', () => {
    const flib = P('flib', 'flibustier', 5);
    const cible = P('cible', 'medecin', 3);
    const cap = P('cap', 'capitaine', 4);
    const s = gsWithFlibustierTurn([flib, cible, cap], 'flib');

    let state = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'cible' }).state;
    state = advance(state);
    expect(state.awaiting?.type).toBe('PASSIVE');

    // Le Flibustier a depense 3 or sur le tir ? Non : le tir retire l'or A LA CIBLE.
    // Le Flibustier conserve ses 5 or ; apres TAKE il en a 4.
    const { state: after, events } = applyAction(state, { type: 'CAPITAINE_TAKE', playerId: 'cap', killerId: 'flib' });

    expect(after.players.find((p) => p.id === 'flib')!.gold).toBe(4);
    expect(after.players.find((p) => p.id === 'cap')!.gold).toBe(5);
    expect(events).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'capitaine', playerId: 'cap' });
  });

  it('perte NON mortelle par capacite -> pas d offre Capitaine', () => {
    const flib = P('flib', 'flibustier', 5);
    const cible = P('cible', 'medecin', 6); // 6 - 3 = 3, survit
    const cap = P('cap', 'capitaine', 4);
    const s = gsWithFlibustierTurn([flib, cible, cap], 'flib');

    let state = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'cible' }).state;
    expect(state.players.find((p) => p.id === 'cible')!.alive).toBe(true);

    const hasCapOffer = (state.pendingInterrupts ?? []).some((o) => o.kind === 'CAPITAINE');
    expect(hasCapOffer).toBe(false);

    state = advance(state);
    expect(state.awaiting?.type).not.toBe('PASSIVE');
  });

  it('tueur === le Capitaine -> pas d offre (exclusion p.id !== attackerId)', () => {
    // Le tueur est lui-meme un Capitaine : il ne se propose pas d'offre sur son propre kill.
    // On exerce directement le point d'empilage avec attackerId == l'id du Capitaine.
    const cap = P('cap', 'capitaine', 5);
    const victime = P('victime', 'medecin', 3);
    victime.alive = false; // simule une victime tuee par le coup
    victime.gold = 0;
    const s = gsWithFlibustierTurn([cap, victime], 'cap');
    s.awaiting = null;

    enqueueAbilityLossOffers(s, 'cap', 'victime', 3, 3);

    const hasCapOffer = (s.pendingInterrupts ?? []).some((o) => o.kind === 'CAPITAINE');
    expect(hasCapOffer).toBe(false);
  });

  it('PASSIVE_SKIP -> pas de transfert', () => {
    const flib = P('flib', 'flibustier', 5);
    const cible = P('cible', 'medecin', 3);
    const cap = P('cap', 'capitaine', 4);
    const s = gsWithFlibustierTurn([flib, cible, cap], 'flib');

    let state = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'cible' }).state;
    state = advance(state);
    expect(state.awaiting?.type).toBe('PASSIVE');

    const { state: after } = applyAction(state, { type: 'PASSIVE_SKIP', playerId: 'cap' });
    expect(after.players.find((p) => p.id === 'flib')!.gold).toBe(5);
    expect(after.players.find((p) => p.id === 'cap')!.gold).toBe(4);
  });
});
