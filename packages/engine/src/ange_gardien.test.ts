// packages/engine/src/ange_gardien.test.ts
import { describe, it, expect } from 'vitest';
import { changeGold, defaultIslandMods } from './gold.js';
import { onDeath } from './passives.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { PlayerState, GameEvent, GameState } from './types.js';

/** Construit un PlayerState minimal. */
function P(id: string, character: import('./types.js').CharacterId, gold: number, maxGold = 7): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character, gold, maxGold, alive: true };
}

/** GameState minimal ; islandMods reinitialise pour isoler des effets d'Ile. */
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

describe('Ange Gardien', () => {
  it('1. non-Gouverneur meurt a 0 or + Ange a 5 or -> awaiting=PASSIVE kind ANGE_GARDIEN', () => {
    const cible = P('cible', 'flibustier', 1);
    const ange = P('ange', 'ange_gardien', 5);
    const s = gs([cible, ange]);
    const events: GameEvent[] = [];

    changeGold(s, cible, -1, events, 'LOSS');
    expect(cible.alive).toBe(false);
    expect(s.pendingInterrupts).toContainEqual({ kind: 'ANGE_GARDIEN', playerId: 'ange', deadId: 'cible' });

    const advanced = advance(s);
    expect(advanced.awaiting).toMatchObject({
      type: 'PASSIVE',
      playerId: 'ange',
      offer: { kind: 'ANGE_GARDIEN', playerId: 'ange', deadId: 'cible' },
    });
  });

  it('2. ANGE_GARDIEN_REVIVE -> mort ressuscite (alive=true, gold=2, PLAYER_REVIVED), Ange 5->1', () => {
    const cible = P('cible', 'flibustier', 1);
    const ange = P('ange', 'ange_gardien', 5);
    const s = gs([cible, ange]);
    const events: GameEvent[] = [];

    changeGold(s, cible, -1, events, 'LOSS');
    const advanced = advance(s);
    expect(advanced.awaiting?.type).toBe('PASSIVE');

    const { state, events: applyEvents } = applyAction(advanced, {
      type: 'ANGE_GARDIEN_REVIVE',
      playerId: 'ange',
      deadId: 'cible',
    });

    const cibleState = state.players.find((p) => p.id === 'cible')!;
    expect(cibleState.alive).toBe(true);
    expect(cibleState.gold).toBe(2);

    const angeState = state.players.find((p) => p.id === 'ange')!;
    expect(angeState.gold).toBe(1);
    expect(angeState.alive).toBe(true);

    expect(applyEvents).toContainEqual({ type: 'PLAYER_REVIVED', playerId: 'cible', byPlayerId: 'ange', gold: 2 });
    expect(applyEvents).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'ange_gardien', playerId: 'ange' });
  });

  it('3. Ange a exactement 4 or -> apres resurrection tombe a 0 -> meurt (PLAYER_DIED ZERO_GOLD)', () => {
    const cible = P('cible', 'flibustier', 1);
    const ange = P('ange', 'ange_gardien', 4);
    const s = gs([cible, ange]);
    const events: GameEvent[] = [];

    changeGold(s, cible, -1, events, 'LOSS');
    const advanced = advance(s);
    expect(advanced.awaiting?.type).toBe('PASSIVE');

    const { state, events: applyEvents } = applyAction(advanced, {
      type: 'ANGE_GARDIEN_REVIVE',
      playerId: 'ange',
      deadId: 'cible',
    });

    // Le mort est bien ressuscite.
    const cibleState = state.players.find((p) => p.id === 'cible')!;
    expect(cibleState.alive).toBe(true);
    expect(cibleState.gold).toBe(2);

    // L'Ange a sacrifie sa propre vie : 4 -> 0 -> mort.
    const angeState = state.players.find((p) => p.id === 'ange')!;
    expect(angeState.alive).toBe(false);
    expect(angeState.gold).toBe(0);
    expect(applyEvents).toContainEqual({ type: 'PLAYER_DIED', playerId: 'ange', cause: 'ZERO_GOLD' });
  });

  it('4. mort en Planche -> aucune offre Ange Gardien', () => {
    const cible = P('cible', 'flibustier', 3);
    const ange = P('ange', 'ange_gardien', 5);
    const s = gs([cible, ange]);
    const events: GameEvent[] = [];

    // Mort par Planche (hook direct, comme depuis voting.ts).
    cible.alive = false;
    onDeath(s, 'cible', 'PLANCHE', events);

    expect(s.pendingInterrupts ?? []).not.toContainEqual({ kind: 'ANGE_GARDIEN', playerId: 'ange', deadId: 'cible' });

    // Aucune offre Ange Gardien drainee (la cible est un Flibustier offensif : une
    // offre HERITAGE legitime peut etre posee, mais jamais une ANGE_GARDIEN ici).
    const advanced = advance(s);
    const offerKind = advanced.awaiting?.type === 'PASSIVE' ? advanced.awaiting.offer.kind : undefined;
    expect(offerKind).not.toBe('ANGE_GARDIEN');
  });

  it('5. mort du Gouverneur -> aucune offre', () => {
    const gouv = P('gouv', 'gouverneur', 1);
    const ange = P('ange', 'ange_gardien', 5);
    const s = gs([gouv, ange]);
    const events: GameEvent[] = [];

    changeGold(s, gouv, -1, events, 'LOSS');
    expect(gouv.alive).toBe(false);
    expect(s.pendingInterrupts ?? []).not.toContainEqual({ kind: 'ANGE_GARDIEN', playerId: 'ange', deadId: 'gouv' });

    const advanced = advance(s);
    expect(advanced.awaiting).toBeNull();
  });

  it('6. Ange a 3 or -> pas d\'offre (non solvable)', () => {
    const cible = P('cible', 'flibustier', 1);
    const ange = P('ange', 'ange_gardien', 3);
    const s = gs([cible, ange]);
    const events: GameEvent[] = [];

    changeGold(s, cible, -1, events, 'LOSS');
    expect(cible.alive).toBe(false);
    expect(s.pendingInterrupts ?? []).not.toContainEqual({ kind: 'ANGE_GARDIEN', playerId: 'ange', deadId: 'cible' });

    // Ange non solvable : pas d'offre Ange Gardien (une offre HERITAGE legitime peut
    // apparaitre car la cible est un Flibustier offensif).
    const advanced = advance(s);
    const offerKind = advanced.awaiting?.type === 'PASSIVE' ? advanced.awaiting.offer.kind : undefined;
    expect(offerKind).not.toBe('ANGE_GARDIEN');
  });

  it('7. PASSIVE_SKIP -> le mort reste mort', () => {
    const cible = P('cible', 'flibustier', 1);
    const ange = P('ange', 'ange_gardien', 5);
    const s = gs([cible, ange]);
    const events: GameEvent[] = [];

    changeGold(s, cible, -1, events, 'LOSS');
    const advanced = advance(s);
    expect(advanced.awaiting?.type).toBe('PASSIVE');

    const { state } = applyAction(advanced, { type: 'PASSIVE_SKIP', playerId: 'ange' });

    const cibleState = state.players.find((p) => p.id === 'cible')!;
    expect(cibleState.alive).toBe(false);
    expect(cibleState.gold).toBe(0);

    // L'Ange n'a rien depense.
    const angeState = state.players.find((p) => p.id === 'ange')!;
    expect(angeState.gold).toBe(5);
  });
});
