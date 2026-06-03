// packages/engine/src/pirate_vengeur.test.ts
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

describe('Pirate Vengeur', () => {
  it('meurt (a 0 or) -> advance pose awaiting=PASSIVE kind PIRATE_VENGEUR', () => {
    const vengeur = P('vengeur', 'pirate_vengeur', 1);
    const cible = P('cible', 'flibustier', 5);
    const s = gs([vengeur, cible]);
    const events: GameEvent[] = [];

    // Faire mourir le Pirate Vengeur a 0 or
    changeGold(s, vengeur, -1, events, 'LOSS');

    expect(vengeur.alive).toBe(false);
    expect(s.pendingInterrupts).toContainEqual({ kind: 'PIRATE_VENGEUR', playerId: 'vengeur' });

    // advance doit poser awaiting=PASSIVE
    const advanced = advance(s);
    expect(advanced.awaiting).toMatchObject({
      type: 'PASSIVE',
      playerId: 'vengeur',
      offer: { kind: 'PIRATE_VENGEUR', playerId: 'vengeur' },
    });
  });

  it('enumerateLegalActions propose PASSIVE_SKIP + PIRATE_VENGEUR_STRIKE par cible vivante != vengeur (Gouverneur inclus)', () => {
    const vengeur = P('vengeur', 'pirate_vengeur', 1);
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
    expect(actions).toContainEqual({ type: 'PIRATE_VENGEUR_STRIKE', playerId: 'vengeur', targetId: 'cible1' });
    expect(actions).toContainEqual({ type: 'PIRATE_VENGEUR_STRIKE', playerId: 'vengeur', targetId: 'gouv' });

    // Pas de STRIKE vers soi-meme (vengeur est mort de toute facon)
    expect(actions).not.toContainEqual({ type: 'PIRATE_VENGEUR_STRIKE', playerId: 'vengeur', targetId: 'vengeur' });
  });

  it('PIRATE_VENGEUR_STRIKE sur une cible a 6 or -> cible passe a 1 (delta -5)', () => {
    const vengeur = P('vengeur', 'pirate_vengeur', 1);
    const cible = P('cible', 'flibustier', 6);
    const s = gs([vengeur, cible]);
    const events: GameEvent[] = [];

    changeGold(s, vengeur, -1, events, 'LOSS');
    const advanced = advance(s);

    expect(advanced.awaiting?.type).toBe('PASSIVE');

    const { state, events: applyEvents } = applyAction(advanced, {
      type: 'PIRATE_VENGEUR_STRIKE',
      playerId: 'vengeur',
      targetId: 'cible',
    });

    // La cible passe de 6 a 1 (perte de 5)
    const cibleState = state.players.find((p) => p.id === 'cible')!;
    expect(cibleState.gold).toBe(1);
    expect(cibleState.alive).toBe(true);

    // Event GOLD_CHANGED avec delta -5
    const goldChanged = applyEvents.find(
      (e) => e.type === 'GOLD_CHANGED' && e.playerId === 'cible',
    );
    expect(goldChanged).toMatchObject({ type: 'GOLD_CHANGED', playerId: 'cible', delta: -5, gold: 1 });

    // Event PASSIVE_TRIGGERED pour pirate_vengeur
    expect(applyEvents).toContainEqual({
      type: 'PASSIVE_TRIGGERED',
      passive: 'pirate_vengeur',
      playerId: 'vengeur',
    });
  });

  it('PIRATE_VENGEUR_STRIKE sur cible a 3 or -> cible meurt (PLAYER_DIED ZERO_GOLD) et Croque-Mort vivant gagne +1 (cascade)', () => {
    const vengeur = P('vengeur', 'pirate_vengeur', 1);
    const cible = P('cible', 'flibustier', 3);
    const croqueMort = P('cm', 'croque_mort', 2);
    const s = gs([vengeur, cible, croqueMort]);
    const events: GameEvent[] = [];

    changeGold(s, vengeur, -1, events, 'LOSS');
    const advanced = advance(s);

    expect(advanced.awaiting?.type).toBe('PASSIVE');

    const { state, events: applyEvents } = applyAction(advanced, {
      type: 'PIRATE_VENGEUR_STRIKE',
      playerId: 'vengeur',
      targetId: 'cible',
    });

    // La cible est morte
    const cibleState = state.players.find((p) => p.id === 'cible')!;
    expect(cibleState.alive).toBe(false);
    expect(cibleState.gold).toBe(0);

    // Event PLAYER_DIED ZERO_GOLD pour la cible
    expect(applyEvents).toContainEqual({ type: 'PLAYER_DIED', playerId: 'cible', cause: 'ZERO_GOLD' });

    // Cascade : le Croque-Mort a gagne +1 quand la cible est morte (et avait deja gagne +1 sur la mort du vengeur).
    // vengeur mort (ZERO_GOLD) => cm 2->3 ; cible morte par STRIKE (ZERO_GOLD) => cm 3->4.
    const cmState = state.players.find((p) => p.id === 'cm')!;
    expect(cmState.gold).toBe(4);

    // Event PASSIVE_TRIGGERED pour croque_mort
    expect(applyEvents).toContainEqual({
      type: 'PASSIVE_TRIGGERED',
      passive: 'croque_mort',
      playerId: 'cm',
    });
  });

  it('PASSIVE_SKIP -> aucune perte', () => {
    const vengeur = P('vengeur', 'pirate_vengeur', 1);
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
