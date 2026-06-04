// packages/engine/src/mendiante.test.ts
import { describe, it, expect } from 'vitest';
import { advance } from './phases.js';
import { applyNavigationStartGains } from './phase-passives.js';
import { defaultIslandMods } from './gold.js';
import type { GameState, GameEvent, PlayerState } from './types.js';

/** Construit un PlayerState minimal. */
function P(id: string, character: import('./types.js').CharacterId, gold: number, maxGold = 7): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character, gold, maxGold, alive: true };
}

/** Construit un GameState minimal en phase DECOUVERTE, avec une ile deja tiree (round 2). */
function gs(players: PlayerState[]): GameState {
  return {
    players,
    phase: 'DECOUVERTE',
    round: 2,
    awaiting: null,
    currentIsland: 'ile_deserte', // ile sans effet : la sous-machine DECOUVERTE l'applique (no-op)
    vote: null,
    winner: null,
    rngSeed: 1,
    log: [],
    islandMods: defaultIslandMods(),
    pendingInterrupts: [],
  };
}

describe('Mendiante — passif entree Navigation', () => {
  it('cas 1 : Mendiante a 1 or passe a 3 (+2) et emet PASSIVE_TRIGGERED', () => {
    const mendiante = P('m1', 'mendiante', 1);
    const autre = P('a1', 'flibustier', 5);
    const s = gs([mendiante, autre]);
    const events: GameEvent[] = [];
    applyNavigationStartGains(s, events);

    expect(s.players.find((p) => p.id === 'm1')!.gold).toBe(3);
    expect(events).toContainEqual({ type: 'GOLD_CHANGED', playerId: 'm1', delta: 2, gold: 3 });
    expect(events).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'mendiante', playerId: 'm1' });
  });

  it('cas 2 : Mendiante a 2 or passe a 4', () => {
    const mendiante = P('m1', 'mendiante', 2);
    const autre = P('a1', 'flibustier', 5);
    const s = gs([mendiante, autre]);
    const events: GameEvent[] = [];
    applyNavigationStartGains(s, events);

    expect(s.players.find((p) => p.id === 'm1')!.gold).toBe(4);
    expect(events).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'mendiante', playerId: 'm1' });
  });

  it('cas 3 : Mendiante a 3 or -> inchangee (seuil > 2, pas d effet)', () => {
    const mendiante = P('m1', 'mendiante', 3);
    const autre = P('a1', 'flibustier', 5);
    const s = gs([mendiante, autre]);
    const events: GameEvent[] = [];
    applyNavigationStartGains(s, events);

    expect(s.players.find((p) => p.id === 'm1')!.gold).toBe(3);
    expect(events).toHaveLength(0);
  });

  it('cas 4 : deux Mendiantes a <=2 or recoivent chacune +2', () => {
    const m1 = P('m1', 'mendiante', 1);
    const m2 = P('m2', 'mendiante', 2);
    const autre = P('a1', 'flibustier', 5);
    const s = gs([m1, m2, autre]);
    const events: GameEvent[] = [];
    applyNavigationStartGains(s, events);

    expect(s.players.find((p) => p.id === 'm1')!.gold).toBe(3);
    expect(s.players.find((p) => p.id === 'm2')!.gold).toBe(4);
    expect(events.filter((e) => e.type === 'PASSIVE_TRIGGERED')).toHaveLength(2);
  });

  it('cas 5 : plafond respecte (maxGold=3, Mendiante a 2 -> 3 au lieu de 4)', () => {
    const mendiante = P('m1', 'mendiante', 2, 3); // maxGold = 3
    const autre = P('a1', 'flibustier', 5);
    const s = gs([mendiante, autre]);
    const events: GameEvent[] = [];
    applyNavigationStartGains(s, events);

    // +2 serait 4, mais clamp a maxGold=3
    expect(s.players.find((p) => p.id === 'm1')!.gold).toBe(3);
    expect(events).toContainEqual({ type: 'GOLD_CHANGED', playerId: 'm1', delta: 1, gold: 3 });
    expect(events).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'mendiante', playerId: 'm1' });
  });

  it('cas 6 (via advance) : le hook se declenche a la transition DECOUVERTE->NAVIGATION', () => {
    // On pilote via advance() pour prouver que le hook est bien raccorde dans phases.ts.
    const mendiante = P('m1', 'mendiante', 1);
    const autre = P('a1', 'flibustier', 5);
    const gouverneur = P('g1', 'gouverneur', 10, 10);
    const s = gs([mendiante, autre, gouverneur]);

    const s2 = advance(s); // devrait traverser DECOUVERTE->NAVIGATION et s'arreter sur ABILITY

    // La Mendiante doit avoir recu +2 (etait a 1, doit etre a 3)
    expect(s2.players.find((p) => p.id === 'm1')!.gold).toBe(3);
    expect(s2.log).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'mendiante', playerId: 'm1' });
    // La machine est en NAVIGATION (soit ABILITY soit aucune capacite de jour presente)
    expect(s2.phase).toBe('NAVIGATION');
  });

  it('cas 7 (via advance) : Vents contraires saute la Navigation -> pas de gain Mendiante', () => {
    // Quand la Navigation est sautee ce tour, la Mendiante ne recoit rien (decision #18).
    const mendiante = P('m1', 'mendiante', 1);
    const autre = P('a1', 'flibustier', 5);
    const gouverneur = P('g1', 'gouverneur', 10, 10);
    const s = gs([mendiante, autre, gouverneur]);
    // L'effet differe de Vents contraires est applique par la sous-machine
    // DECOUVERTE (pose skipNavigation), AVANT la porte de gain Mendiante.
    s.currentIsland = 'vents_contraires';

    const s2 = advance(s);

    // La Mendiante reste a 1 or (gain saute avec la Navigation).
    expect(s2.players.find((p) => p.id === 'm1')!.gold).toBe(1);
    expect(s2.log.some((e) => e.type === 'PASSIVE_TRIGGERED' && e.passive === 'mendiante')).toBe(false);
  });
});
