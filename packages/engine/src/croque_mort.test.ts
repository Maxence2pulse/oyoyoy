// packages/engine/src/croque_mort.test.ts
import { describe, it, expect } from 'vitest';
import { changeGold, defaultIslandMods } from './gold.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { onDeath } from './passives.js';
import type { PlayerState, GameEvent, GameState } from './types.js';

/**
 * Construit un PlayerState minimal.
 */
function P(id: string, character: import('./types.js').CharacterId, gold: number, maxGold = 7): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character, gold, maxGold, alive: true };
}

/**
 * Construit un GameState minimal avec les joueurs donnes.
 * islandMods est reinitialise a defaultIslandMods() pour isoler des effets d'Ile.
 */
function gs(players: PlayerState[]): GameState {
  return {
    players,
    phase: 'NUIT',
    round: 2,
    awaiting: null,
    currentIsland: null,
    vote: null,
    winner: null,
    rngSeed: 1,
    log: [],
    islandMods: defaultIslandMods(),
  };
}

describe('Croque-Mort', () => {
  it('mort par 0 or empile une offre CROQUE_MORT par Croque-Mort vivant (≠ le mort)', () => {
    const victime = P('victime', 'flibustier', 1);
    const cm1 = P('cm1', 'croque_mort', 3);
    const cm2 = P('cm2', 'croque_mort', 5);
    const autre = P('autre', 'gouverneur', 4);
    const s = gs([victime, cm1, cm2, autre]);
    const events: GameEvent[] = [];

    // Faire mourir la victime a 0 or via changeGold LOSS
    changeGold(s, victime, -1, events, 'LOSS');

    expect(victime.alive).toBe(false);
    expect(victime.gold).toBe(0);

    // Une offre passive CROQUE_MORT empilee pour chaque Croque-Mort vivant
    expect(s.pendingInterrupts).toContainEqual({ kind: 'CROQUE_MORT', playerId: 'cm1' });
    expect(s.pendingInterrupts).toContainEqual({ kind: 'CROQUE_MORT', playerId: 'cm2' });

    // Pas de credit automatique : l'or des Croque-Mort est inchange.
    expect(cm1.gold).toBe(3);
    expect(cm2.gold).toBe(5);
    expect(autre.gold).toBe(4);

    // advance pose awaiting=PASSIVE sur la premiere offre.
    const advanced = advance(s);
    expect(advanced.awaiting).toMatchObject({
      type: 'PASSIVE',
      offer: { kind: 'CROQUE_MORT' },
    });
  });

  it('CROQUE_MORT_STRIKE retire 2 or a la cible choisie + PASSIVE_TRIGGERED', () => {
    const victime = P('victime', 'flibustier', 1);
    const cm = P('cm', 'croque_mort', 3);
    const cible = P('cible', 'gouverneur', 5);
    const s = gs([victime, cm, cible]);
    const events: GameEvent[] = [];

    changeGold(s, victime, -1, events, 'LOSS');
    const advanced = advance(s);

    expect(advanced.awaiting?.type).toBe('PASSIVE');
    expect((advanced.awaiting as { offer: { kind: string; playerId: string } }).offer).toEqual({
      kind: 'CROQUE_MORT',
      playerId: 'cm',
    });

    // enumerateLegalActions propose PASSIVE_SKIP + un STRIKE par cible vivante (≠ cm).
    const actions = enumerateLegalActions(advanced, 'cm');
    expect(actions).toContainEqual({ type: 'PASSIVE_SKIP', playerId: 'cm' });
    expect(actions).toContainEqual({ type: 'CROQUE_MORT_STRIKE', playerId: 'cm', targetId: 'cible' });
    expect(actions).not.toContainEqual({ type: 'CROQUE_MORT_STRIKE', playerId: 'cm', targetId: 'cm' });

    const { state, events: applyEvents } = applyAction(advanced, {
      type: 'CROQUE_MORT_STRIKE',
      playerId: 'cm',
      targetId: 'cible',
    });

    // La cible passe de 5 a 3 (perte de 2).
    const cibleState = state.players.find((p) => p.id === 'cible')!;
    expect(cibleState.gold).toBe(3);
    expect(cibleState.alive).toBe(true);

    const goldChanged = applyEvents.find(
      (e) => e.type === 'GOLD_CHANGED' && e.playerId === 'cible',
    );
    expect(goldChanged).toMatchObject({ type: 'GOLD_CHANGED', playerId: 'cible', delta: -2, gold: 3 });

    expect(applyEvents).toContainEqual({
      type: 'PASSIVE_TRIGGERED',
      passive: 'croque_mort',
      playerId: 'cm',
    });
  });

  it('CROQUE_MORT_STRIKE peut tuer la cible (cascade ZERO_GOLD)', () => {
    const victime = P('victime', 'flibustier', 1);
    const cm = P('cm', 'croque_mort', 3);
    const cible = P('cible', 'gouverneur', 2);
    const s = gs([victime, cm, cible]);
    const events: GameEvent[] = [];

    changeGold(s, victime, -1, events, 'LOSS');
    const advanced = advance(s);

    const { state, events: applyEvents } = applyAction(advanced, {
      type: 'CROQUE_MORT_STRIKE',
      playerId: 'cm',
      targetId: 'cible',
    });

    const cibleState = state.players.find((p) => p.id === 'cible')!;
    expect(cibleState.alive).toBe(false);
    expect(cibleState.gold).toBe(0);
    expect(applyEvents).toContainEqual({ type: 'PLAYER_DIED', playerId: 'cible', cause: 'ZERO_GOLD' });
  });

  it('mort en Planche (PLANCHE) n empile aucune offre Croque-Mort', () => {
    const victime = P('victime', 'flibustier', 3);
    const cm = P('cm', 'croque_mort', 3);
    const s = gs([victime, cm]);
    const events: GameEvent[] = [];

    // Simuler une mort par Planche directement via onDeath
    victime.alive = false;
    victime.gold = 0;
    onDeath(s, victime.id, 'PLANCHE', events);

    expect(s.pendingInterrupts ?? []).not.toContainEqual({ kind: 'CROQUE_MORT', playerId: 'cm' });
    expect(cm.gold).toBe(3);
  });

  it('PASSIVE_SKIP ne retire rien a personne', () => {
    const victime = P('victime', 'flibustier', 1);
    const cm = P('cm', 'croque_mort', 3);
    const cible = P('cible', 'gouverneur', 5);
    const s = gs([victime, cm, cible]);
    const events: GameEvent[] = [];

    changeGold(s, victime, -1, events, 'LOSS');
    const advanced = advance(s);

    expect(advanced.awaiting?.type).toBe('PASSIVE');

    const { state, events: applyEvents } = applyAction(advanced, {
      type: 'PASSIVE_SKIP',
      playerId: 'cm',
    });

    // La cible n'a rien perdu, le Croque-Mort non plus.
    expect(state.players.find((p) => p.id === 'cible')!.gold).toBe(5);
    expect(state.players.find((p) => p.id === 'cm')!.gold).toBe(3);
    expect(applyEvents).not.toContainEqual(
      expect.objectContaining({ type: 'PASSIVE_TRIGGERED', passive: 'croque_mort' }),
    );
  });

  it('un Croque-Mort qui meurt lui-meme par 0 or ne recoit pas d offre pour lui-meme', () => {
    const cm = P('cm', 'croque_mort', 1);
    const autre = P('autre', 'flibustier', 4);
    const s = gs([cm, autre]);
    const events: GameEvent[] = [];

    changeGold(s, cm, -1, events, 'LOSS');

    expect(cm.alive).toBe(false);
    expect(s.pendingInterrupts ?? []).not.toContainEqual({ kind: 'CROQUE_MORT', playerId: 'cm' });
  });
});
