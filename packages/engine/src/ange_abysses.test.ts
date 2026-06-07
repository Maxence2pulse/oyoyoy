// packages/engine/src/ange_abysses.test.ts
import { describe, it, expect } from 'vitest';
import { changeGold, defaultIslandMods } from './gold.js';
import { onDeath } from './passives.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import { createRng, roundSeed, ANGE_SALT } from './rng.js';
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

/** Or de resurrection deterministe pour seed=1, round=2, premier jet (index 0). */
const EXPECTED_ROLL = createRng(roundSeed(1, 2, ANGE_SALT)).die(6);

describe("L'Ange des Abysses", () => {
  it('1. non-Gouverneur meurt a 0 or + Ange a 5 or -> awaiting=PASSIVE kind ANGE_ABYSSES', () => {
    const cible = P('cible', 'flibustier', 1);
    const ange = P('ange', 'ange_abysses', 5);
    const s = gs([cible, ange]);
    const events: GameEvent[] = [];

    changeGold(s, cible, -1, events, 'LOSS');
    expect(cible.alive).toBe(false);
    expect(s.pendingInterrupts).toContainEqual({ kind: 'ANGE_ABYSSES', playerId: 'ange', deadId: 'cible' });

    const advanced = advance(s);
    expect(advanced.awaiting).toMatchObject({
      type: 'PASSIVE',
      playerId: 'ange',
      offer: { kind: 'ANGE_ABYSSES', playerId: 'ange', deadId: 'cible' },
    });
  });

  it('2. ANGE_ABYSSES_REVIVE -> mort ressuscite (alive=true, gold=jet de de, PLAYER_REVIVED), Ange 5->2', () => {
    const cible = P('cible', 'flibustier', 1);
    const ange = P('ange', 'ange_abysses', 5);
    const s = gs([cible, ange]);
    const events: GameEvent[] = [];

    changeGold(s, cible, -1, events, 'LOSS');
    const advanced = advance(s);
    expect(advanced.awaiting?.type).toBe('PASSIVE');

    const { state, events: applyEvents } = applyAction(advanced, {
      type: 'ANGE_ABYSSES_REVIVE',
      playerId: 'ange',
      deadId: 'cible',
    });

    const cibleState = state.players.find((p) => p.id === 'cible')!;
    expect(cibleState.alive).toBe(true);
    expect(cibleState.gold).toBe(EXPECTED_ROLL);

    const angeState = state.players.find((p) => p.id === 'ange')!;
    expect(angeState.gold).toBe(2); // 5 - 3 (sacrifice)
    expect(angeState.alive).toBe(true);

    expect(applyEvents).toContainEqual({ type: 'PLAYER_REVIVED', playerId: 'cible', byPlayerId: 'ange', gold: EXPECTED_ROLL });
    expect(applyEvents).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'ange_abysses', playerId: 'ange' });
  });

  it('3. Ange a exactement 3 or -> apres resurrection tombe a 0 -> meurt (PLAYER_DIED ZERO_GOLD)', () => {
    const cible = P('cible', 'flibustier', 1);
    const ange = P('ange', 'ange_abysses', 3);
    const s = gs([cible, ange]);
    const events: GameEvent[] = [];

    changeGold(s, cible, -1, events, 'LOSS');
    const advanced = advance(s);
    expect(advanced.awaiting?.type).toBe('PASSIVE');

    const { state, events: applyEvents } = applyAction(advanced, {
      type: 'ANGE_ABYSSES_REVIVE',
      playerId: 'ange',
      deadId: 'cible',
    });

    // Le mort est bien ressuscite.
    const cibleState = state.players.find((p) => p.id === 'cible')!;
    expect(cibleState.alive).toBe(true);
    expect(cibleState.gold).toBe(EXPECTED_ROLL);

    // L'Ange a sacrifie sa propre vie : 3 -> 0 -> mort.
    const angeState = state.players.find((p) => p.id === 'ange')!;
    expect(angeState.alive).toBe(false);
    expect(angeState.gold).toBe(0);
    expect(applyEvents).toContainEqual({ type: 'PLAYER_DIED', playerId: 'ange', cause: 'ZERO_GOLD' });
  });

  it('4. mort en Planche -> aucune offre Ange des Abysses', () => {
    const cible = P('cible', 'flibustier', 3);
    const ange = P('ange', 'ange_abysses', 5);
    const s = gs([cible, ange]);
    const events: GameEvent[] = [];

    // Mort par Planche (hook direct, comme depuis voting.ts).
    cible.alive = false;
    onDeath(s, 'cible', 'PLANCHE', events);

    expect(s.pendingInterrupts ?? []).not.toContainEqual({ kind: 'ANGE_ABYSSES', playerId: 'ange', deadId: 'cible' });

    // Aucune offre Ange drainee (la cible est un Flibustier Spectre : une
    // offre HERITAGE legitime peut etre posee, mais jamais une ANGE_ABYSSES ici).
    const advanced = advance(s);
    const offerKind = advanced.awaiting?.type === 'PASSIVE' ? advanced.awaiting.offer.kind : undefined;
    expect(offerKind).not.toBe('ANGE_ABYSSES');
  });

  it('5. mort du Gouverneur -> aucune offre', () => {
    const gouv = P('gouv', 'gouverneur', 1);
    const ange = P('ange', 'ange_abysses', 5);
    const s = gs([gouv, ange]);
    const events: GameEvent[] = [];

    changeGold(s, gouv, -1, events, 'LOSS');
    expect(gouv.alive).toBe(false);
    expect(s.pendingInterrupts ?? []).not.toContainEqual({ kind: 'ANGE_ABYSSES', playerId: 'ange', deadId: 'gouv' });

    const advanced = advance(s);
    expect(advanced.awaiting).toBeNull();
  });

  it('6. Ange a 2 or -> pas d\'offre (non solvable, seuil 3)', () => {
    const cible = P('cible', 'flibustier', 1);
    const ange = P('ange', 'ange_abysses', 2);
    const s = gs([cible, ange]);
    const events: GameEvent[] = [];

    changeGold(s, cible, -1, events, 'LOSS');
    expect(cible.alive).toBe(false);
    expect(s.pendingInterrupts ?? []).not.toContainEqual({ kind: 'ANGE_ABYSSES', playerId: 'ange', deadId: 'cible' });

    // Ange non solvable : pas d'offre Ange (une offre HERITAGE legitime peut
    // apparaitre car la cible est un Flibustier Spectre).
    const advanced = advance(s);
    const offerKind = advanced.awaiting?.type === 'PASSIVE' ? advanced.awaiting.offer.kind : undefined;
    expect(offerKind).not.toBe('ANGE_ABYSSES');
  });

  it('7. PASSIVE_SKIP -> le mort reste mort', () => {
    const cible = P('cible', 'flibustier', 1);
    const ange = P('ange', 'ange_abysses', 5);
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
