// packages/engine/src/gold.test.ts
import { describe, it, expect } from 'vitest';
import { applyGoldDelta } from './gold.js';
import type { PlayerState, GameEvent } from './types.js';

function P(over: Partial<PlayerState> = {}): PlayerState {
  return { id: 'a', name: 'a', isBot: false, faction: 'PIRATE', character: 'flibustier', gold: 5, maxGold: 7, alive: true, ...over };
}

describe('applyGoldDelta', () => {
  it('ajoute de l or sans depasser le plafond', () => {
    const p = P({ gold: 6, maxGold: 7 });
    const events: GameEvent[] = [];
    applyGoldDelta(p, +5, events);
    expect(p.gold).toBe(7);
    expect(events).toContainEqual({ type: 'GOLD_CHANGED', playerId: 'a', delta: 1, gold: 7 });
  });

  it('retire de l or sans descendre sous 0', () => {
    const p = P({ gold: 2 });
    const events: GameEvent[] = [];
    applyGoldDelta(p, -5, events);
    expect(p.gold).toBe(0);
  });

  it('declenche la mort a 0 or', () => {
    const p = P({ gold: 1 });
    const events: GameEvent[] = [];
    applyGoldDelta(p, -1, events);
    expect(p.alive).toBe(false);
    expect(events).toContainEqual({ type: 'PLAYER_DIED', playerId: 'a', cause: 'ZERO_GOLD' });
  });

  it('n applique rien a un joueur deja mort', () => {
    const p = P({ gold: 0, alive: false });
    const events: GameEvent[] = [];
    applyGoldDelta(p, +3, events);
    expect(p.gold).toBe(0);
    expect(events).toHaveLength(0);
  });

  it('un delta nul ne produit pas d evenement', () => {
    const p = P({ gold: 4 });
    const events: GameEvent[] = [];
    applyGoldDelta(p, 0, events);
    expect(events).toHaveLength(0);
  });

  it('descend a 0 par un gros retrait : clamp + event + mort', () => {
    const p = P({ gold: 5 });
    const events: GameEvent[] = [];
    applyGoldDelta(p, -10, events);
    expect(p.gold).toBe(0);
    expect(events).toContainEqual({ type: 'GOLD_CHANGED', playerId: 'a', delta: -5, gold: 0 });
    expect(events).toContainEqual({ type: 'PLAYER_DIED', playerId: 'a', cause: 'ZERO_GOLD' });
  });
});
