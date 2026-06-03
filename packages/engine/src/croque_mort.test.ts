// packages/engine/src/croque_mort.test.ts
import { describe, it, expect } from 'vitest';
import { changeGold, defaultIslandMods } from './gold.js';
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
  it('mort par 0 or credite chaque Croque-Mort vivant de +1', () => {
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

    // Les deux Croque-Mort ont gagne +1
    expect(cm1.gold).toBe(4);
    expect(cm2.gold).toBe(6);

    // Le joueur normal n'a pas change
    expect(autre.gold).toBe(4);

    // Un PASSIVE_TRIGGERED est emis pour chaque Croque-Mort
    const triggered = events.filter((e) => e.type === 'PASSIVE_TRIGGERED');
    expect(triggered).toHaveLength(2);
    expect(triggered).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'croque_mort', playerId: 'cm1' });
    expect(triggered).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'croque_mort', playerId: 'cm2' });
  });

  it('un Croque-Mort qui meurt lui-meme ne se credite pas', () => {
    const cm = P('cm', 'croque_mort', 1);
    const autre = P('autre', 'flibustier', 4);
    const s = gs([cm, autre]);
    const events: GameEvent[] = [];

    // Le Croque-Mort meurt a 0 or
    changeGold(s, cm, -1, events, 'LOSS');

    expect(cm.alive).toBe(false);
    // Le Croque-Mort ne s'est pas credite lui-meme (il est mort, donc vivant=false)
    expect(cm.gold).toBe(0);

    // Aucun PASSIVE_TRIGGERED pour cm
    const triggered = events.filter((e) => e.type === 'PASSIVE_TRIGGERED');
    expect(triggered).toHaveLength(0);
  });

  it('mort en Planche (PLANCHE) ne credite pas le Croque-Mort', () => {
    const victime = P('victime', 'flibustier', 3);
    const cm = P('cm', 'croque_mort', 3);
    const s = gs([victime, cm]);
    const events: GameEvent[] = [];

    // Simuler une mort par Planche directement via onDeath
    victime.alive = false;
    victime.gold = 0;
    onDeath(s, victime.id, 'PLANCHE', events);

    // Le Croque-Mort ne gagne rien sur une mort en Planche
    expect(cm.gold).toBe(3);
    const triggered = events.filter((e) => e.type === 'PASSIVE_TRIGGERED');
    expect(triggered).toHaveLength(0);
  });

  it('un Croque-Mort a or max (7) ne depasse pas le plafond', () => {
    const victime = P('victime', 'flibustier', 1);
    const cm = P('cm', 'croque_mort', 7, 7); // or = max
    const s = gs([victime, cm]);
    const events: GameEvent[] = [];

    changeGold(s, victime, -1, events, 'LOSS');

    expect(victime.alive).toBe(false);
    // Le Croque-Mort est deja au max : le +1 est absorbe par le clamp
    expect(cm.gold).toBe(7);
    expect(cm.gold).toBeLessThanOrEqual(cm.maxGold);
  });
});
