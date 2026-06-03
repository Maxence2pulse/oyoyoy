// packages/engine/src/gold.test.ts
import { describe, it, expect } from 'vitest';
import { applyGoldDelta, changeGold, defaultIslandMods } from './gold.js';
import type { PlayerState, GameEvent, GameState } from './types.js';

function P(over: Partial<PlayerState> = {}): PlayerState {
  return { id: 'a', name: 'a', isBot: false, faction: 'PIRATE', character: 'flibustier', gold: 5, maxGold: 7, alive: true, ...over };
}

function gsWith(mods: Partial<import('./types.js').IslandMods> = {}): GameState {
  return {
    players: [], phase: 'NAVIGATION', round: 2, awaiting: null, currentIsland: null,
    vote: null, winner: null, rngSeed: 1, log: [],
    islandMods: { ...defaultIslandMods(), ...mods },
  };
}

describe('applyGoldDelta', () => {
  it('ajoute de l or sans depasser le plafond', () => {
    const p = P({ gold: 6, maxGold: 7 });
    const s = gsWith(); s.players = [p];
    const events: GameEvent[] = [];
    applyGoldDelta(s, p, +5, events);
    expect(p.gold).toBe(7);
    expect(events).toContainEqual({ type: 'GOLD_CHANGED', playerId: 'a', delta: 1, gold: 7 });
  });

  it('retire de l or sans descendre sous 0', () => {
    const p = P({ gold: 2 });
    const s = gsWith(); s.players = [p];
    const events: GameEvent[] = [];
    applyGoldDelta(s, p, -5, events);
    expect(p.gold).toBe(0);
  });

  it('declenche la mort a 0 or', () => {
    const p = P({ gold: 1 });
    const s = gsWith(); s.players = [p];
    const events: GameEvent[] = [];
    applyGoldDelta(s, p, -1, events);
    expect(p.alive).toBe(false);
    expect(events).toContainEqual({ type: 'PLAYER_DIED', playerId: 'a', cause: 'ZERO_GOLD' });
  });

  it('n applique rien a un joueur deja mort', () => {
    const p = P({ gold: 0, alive: false });
    const s = gsWith(); s.players = [p];
    const events: GameEvent[] = [];
    applyGoldDelta(s, p, +3, events);
    expect(p.gold).toBe(0);
    expect(events).toHaveLength(0);
  });

  it('un delta nul ne produit pas d evenement', () => {
    const p = P({ gold: 4 });
    const s = gsWith(); s.players = [p];
    const events: GameEvent[] = [];
    applyGoldDelta(s, p, 0, events);
    expect(events).toHaveLength(0);
  });

  it('descend a 0 par un gros retrait : clamp + event + mort', () => {
    const p = P({ gold: 5 });
    const s = gsWith(); s.players = [p];
    const events: GameEvent[] = [];
    applyGoldDelta(s, p, -10, events);
    expect(p.gold).toBe(0);
    expect(events).toContainEqual({ type: 'GOLD_CHANGED', playerId: 'a', delta: -5, gold: 0 });
    expect(events).toContainEqual({ type: 'PLAYER_DIED', playerId: 'a', cause: 'ZERO_GOLD' });
  });
});

describe('changeGold (modificateurs d ile)', () => {
  it('GAIN applique bonus puis multiplicateur', () => {
    const p = P({ gold: 1, maxGold: 10 });
    const s = gsWith({ goldGainBonus: 1, goldGainMultiplier: 2 }); s.players = [p];
    const ev: GameEvent[] = [];
    changeGold(s, p, 2, ev, 'GAIN'); // (2*2)+1 = 5
    expect(p.gold).toBe(6);
  });

  it('GAIN annule par noGoldGain (Tresor maudit)', () => {
    const p = P({ gold: 3 }); const s = gsWith({ noGoldGain: true }); s.players = [p];
    changeGold(s, p, 3, [], 'GAIN');
    expect(p.gold).toBe(3);
  });

  it('LOSS aggrave par extraLossPerLoss (mauvais oeil)', () => {
    const p = P({ gold: 5 }); const s = gsWith({ extraLossPerLoss: 1 }); s.players = [p];
    changeGold(s, p, -2, [], 'LOSS'); // -3
    expect(p.gold).toBe(2);
  });

  it('NEUTRAL ignore les modificateurs (transfert)', () => {
    const p = P({ gold: 5 }); const s = gsWith({ goldGainMultiplier: 2, extraLossPerLoss: 5 }); s.players = [p];
    changeGold(s, p, -1, [], 'NEUTRAL');
    expect(p.gold).toBe(4);
  });

  it('sans islandMods, changeGold == applyGoldDelta', () => {
    const p = P({ gold: 5 }); const s: GameState = gsWith(); delete s.islandMods; s.players = [p];
    changeGold(s, p, +3, [], 'GAIN');
    expect(p.gold).toBe(7);
  });
});
