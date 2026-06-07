// packages/engine/src/vengeur.test.ts
import { describe, it, expect } from 'vitest';
import { changeGold, defaultIslandMods } from './gold.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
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

describe('Vengeur', () => {
  it('meurt (a 0 or) -> advance pose awaiting=PASSIVE kind VENGEUR', () => {
    const vengeur = P('vengeur', 'vengeur', 1);
    const cible = P('cible', 'flibustier', 5);
    const s = gs([vengeur, cible]);
    const events: GameEvent[] = [];

    // Faire mourir le Vengeur a 0 or
    changeGold(s, vengeur, -1, events, 'LOSS');

    expect(vengeur.alive).toBe(false);
    expect(s.pendingInterrupts).toContainEqual({ kind: 'VENGEUR', playerId: 'vengeur' });

    // advance doit poser awaiting=PASSIVE
    const advanced = advance(s);
    expect(advanced.awaiting).toMatchObject({
      type: 'PASSIVE',
      playerId: 'vengeur',
      offer: { kind: 'VENGEUR', playerId: 'vengeur' },
    });
  });

  it('enumerateLegalActions propose PASSIVE_SKIP + VENGEUR_STRIKE par cible vivante != vengeur (Gouverneur inclus)', () => {
    const vengeur = P('vengeur', 'vengeur', 1);
    const cible1 = P('cible1', 'flibustier', 5);
    const gouverneur = P('gouv', 'gouverneur', 4);
    const s = gs([vengeur, cible1, gouverneur]);
    const events: GameEvent[] = [];

    changeGold(s, vengeur, -1, events, 'LOSS');
    const advanced = advance(s);

    expect(advanced.awaiting?.type).toBe('PASSIVE');

    const actions = enumerateLegalActions(advanced, 'vengeur');

    // Doit contenir PASSIVE_SKIP
    expect(actions).toContainEqual({ type: 'PASSIVE_SKIP', playerId: 'vengeur' });

    // Doit contenir un STRIKE pour chaque cible vivante != vengeur
    expect(actions).toContainEqual({ type: 'VENGEUR_STRIKE', playerId: 'vengeur', targetId: 'cible1' });
    expect(actions).toContainEqual({ type: 'VENGEUR_STRIKE', playerId: 'vengeur', targetId: 'gouv' });

    // Pas de STRIKE vers soi-meme (vengeur est mort de toute facon)
    expect(actions).not.toContainEqual({ type: 'VENGEUR_STRIKE', playerId: 'vengeur', targetId: 'vengeur' });
  });

  it('VENGEUR_STRIKE sur une cible a 6 or -> cible passe a 2 (delta -4)', () => {
    const vengeur = P('vengeur', 'vengeur', 1);
    const cible = P('cible', 'flibustier', 6);
    const s = gs([vengeur, cible]);
    const events: GameEvent[] = [];

    changeGold(s, vengeur, -1, events, 'LOSS');
    const advanced = advance(s);

    expect(advanced.awaiting?.type).toBe('PASSIVE');

    const { state, events: applyEvents } = applyAction(advanced, {
      type: 'VENGEUR_STRIKE',
      playerId: 'vengeur',
      targetId: 'cible',
    });

    // La cible passe de 6 a 2 (perte de 4)
    const cibleState = state.players.find((p) => p.id === 'cible')!;
    expect(cibleState.gold).toBe(2);
    expect(cibleState.alive).toBe(true);

    // Event GOLD_CHANGED avec delta -4
    const goldChanged = applyEvents.find(
      (e) => e.type === 'GOLD_CHANGED' && e.playerId === 'cible',
    );
    expect(goldChanged).toMatchObject({ type: 'GOLD_CHANGED', playerId: 'cible', delta: -4, gold: 2 });

    // Event PASSIVE_TRIGGERED pour vengeur
    expect(applyEvents).toContainEqual({
      type: 'PASSIVE_TRIGGERED',
      passive: 'vengeur',
      playerId: 'vengeur',
    });
  });

  it('VENGEUR_STRIKE sur cible a 3 or -> cible meurt (PLAYER_DIED ZERO_GOLD)', () => {
    const vengeur = P('vengeur', 'vengeur', 1);
    const cible = P('cible', 'flibustier', 3);
    const s = gs([vengeur, cible]);
    const events: GameEvent[] = [];

    changeGold(s, vengeur, -1, events, 'LOSS');
    const advanced = advance(s);

    expect(advanced.awaiting?.type).toBe('PASSIVE');

    const { state, events: applyEvents } = applyAction(advanced, {
      type: 'VENGEUR_STRIKE',
      playerId: 'vengeur',
      targetId: 'cible',
    });

    // La cible est morte (3 - 4 -> 0)
    const cibleState = state.players.find((p) => p.id === 'cible')!;
    expect(cibleState.alive).toBe(false);
    expect(cibleState.gold).toBe(0);

    // Event PLAYER_DIED ZERO_GOLD pour la cible
    expect(applyEvents).toContainEqual({ type: 'PLAYER_DIED', playerId: 'cible', cause: 'ZERO_GOLD' });
  });

  it('PASSIVE_SKIP -> aucune perte', () => {
    const vengeur = P('vengeur', 'vengeur', 1);
    const cible = P('cible', 'flibustier', 6);
    const s = gs([vengeur, cible]);
    const events: GameEvent[] = [];

    changeGold(s, vengeur, -1, events, 'LOSS');
    const advanced = advance(s);

    expect(advanced.awaiting?.type).toBe('PASSIVE');

    const { state } = applyAction(advanced, {
      type: 'PASSIVE_SKIP',
      playerId: 'vengeur',
    });

    // La cible n'a pas perdu d'or
    const cibleState = state.players.find((p) => p.id === 'cible')!;
    expect(cibleState.gold).toBe(6);
    expect(cibleState.alive).toBe(true);
  });
});
