// packages/ai/src/info.test.ts
import { describe, it, expect } from 'vitest';
import type { GameState, GameEvent, PlayerState } from '@oye/engine';
import { Faction } from '@oye/content';
import { factionKnownTo, classify } from './info.js';

// ---------------------------------------------------------------------------
// Helpers — constructeurs de GameState minimal pour les tests
// ---------------------------------------------------------------------------

/** Crée un PlayerState minimal. */
function makePlayer(
  id: string,
  faction: typeof Faction[keyof typeof Faction],
  alive = true,
): PlayerState {
  return {
    id,
    name: id,
    isBot: false,
    faction,
    character: 'flibustier',
    gold: 3,
    maxGold: 7,
    alive,
  };
}

/** Crée un GameState minimal à partir de joueurs et d'un journal. */
function makeState(players: PlayerState[], log: GameEvent[] = []): GameState {
  return {
    players,
    phase: 'NUIT',
    round: 1,
    awaiting: null,
    currentIsland: null,
    vote: null,
    winner: null,
    rngSeed: 0,
    log,
  };
}

// ---------------------------------------------------------------------------
// Tests factionKnownTo
// ---------------------------------------------------------------------------

describe('factionKnownTo', () => {
  it('(1) retourne ma propre faction (soi-même)', () => {
    const me = makePlayer('p1', Faction.PIRATE);
    const state = makeState([me]);
    expect(factionKnownTo(state, 'p1', 'p1')).toBe(Faction.PIRATE);
  });

  it("(2) retourne la faction d'un joueur mort (connue de tous)", () => {
    const me = makePlayer('p1', Faction.PIRATE);
    const dead = makePlayer('p2', Faction.NOBLE, false); // mort
    const state = makeState([me, dead]);
    expect(factionKnownTo(state, 'p1', 'p2')).toBe(Faction.NOBLE);
  });

  it('(3) retourne null pour un vivant sans info', () => {
    const me = makePlayer('p1', Faction.PIRATE);
    const other = makePlayer('p2', Faction.NOBLE, true); // vivant
    const state = makeState([me, other]);
    expect(factionKnownTo(state, 'p1', 'p2')).toBeNull();
  });

  it('(4) ORACLE_RESULT adressé à moi → faction connue', () => {
    const me = makePlayer('p1', Faction.PIRATE);
    const target = makePlayer('p3', Faction.ECUME, true);
    const log: GameEvent[] = [
      { type: 'ORACLE_RESULT', playerId: 'p1', aboutId: 'p3', faction: Faction.ECUME },
    ];
    const state = makeState([me, target], log);
    expect(factionKnownTo(state, 'p1', 'p3')).toBe(Faction.ECUME);
  });

  it('(5) ORACLE_RESULT adressé à un autre joueur → null pour moi (pas de fuite)', () => {
    const me = makePlayer('p1', Faction.PIRATE);
    const target = makePlayer('p3', Faction.ECUME, true);
    const log: GameEvent[] = [
      // Adressé à p2, pas à p1
      { type: 'ORACLE_RESULT', playerId: 'p2', aboutId: 'p3', faction: Faction.ECUME },
    ];
    const state = makeState([me, target], log);
    expect(factionKnownTo(state, 'p1', 'p3')).toBeNull();
  });

  it('(6a) FACTION_PEEKED adressé à moi → faction connue', () => {
    const me = makePlayer('p1', Faction.NOBLE);
    const target = makePlayer('p4', Faction.PIRATE, true);
    const log: GameEvent[] = [
      { type: 'FACTION_PEEKED', playerId: 'p1', aboutId: 'p4', faction: Faction.PIRATE },
    ];
    const state = makeState([me, target], log);
    expect(factionKnownTo(state, 'p1', 'p4')).toBe(Faction.PIRATE);
  });

  it('(6b) FACTION_PEEKED adressé à un autre joueur → null pour moi (pas de fuite)', () => {
    const me = makePlayer('p1', Faction.NOBLE);
    const target = makePlayer('p4', Faction.PIRATE, true);
    const log: GameEvent[] = [
      // Adressé à p2, pas à p1
      { type: 'FACTION_PEEKED', playerId: 'p2', aboutId: 'p4', faction: Faction.PIRATE },
    ];
    const state = makeState([me, target], log);
    expect(factionKnownTo(state, 'p1', 'p4')).toBeNull();
  });

  it("retourne null si le joueur cible n'existe pas dans la partie", () => {
    const me = makePlayer('p1', Faction.PIRATE);
    const state = makeState([me]);
    expect(factionKnownTo(state, 'p1', 'inconnu')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Tests classify
// ---------------------------------------------------------------------------

describe('classify', () => {
  it('(7a) ALLY si même faction connue', () => {
    const me = makePlayer('p1', Faction.PIRATE);
    const ally = makePlayer('p2', Faction.PIRATE, false); // mort → faction connue
    const state = makeState([me, ally]);
    expect(classify(state, 'p1', 'p2')).toBe('ALLY');
  });

  it('(7b) ENEMY si faction connue différente', () => {
    const me = makePlayer('p1', Faction.PIRATE);
    const enemy = makePlayer('p3', Faction.NOBLE, false); // mort → faction connue
    const state = makeState([me, enemy]);
    expect(classify(state, 'p1', 'p3')).toBe('ENEMY');
  });

  it("(7c) UNKNOWN si pas d'info sur un vivant", () => {
    const me = makePlayer('p1', Faction.PIRATE);
    const other = makePlayer('p2', Faction.NOBLE, true); // vivant, pas de peek
    const state = makeState([me, other]);
    expect(classify(state, 'p1', 'p2')).toBe('UNKNOWN');
  });

  it('(7d) ALLY pour soi-même', () => {
    const me = makePlayer('p1', Faction.ECUME);
    const state = makeState([me]);
    expect(classify(state, 'p1', 'p1')).toBe('ALLY');
  });

  it('(7e) ENEMY via ORACLE_RESULT adressé à moi', () => {
    const me = makePlayer('p1', Faction.PIRATE);
    const target = makePlayer('p5', Faction.NOBLE, true);
    const log: GameEvent[] = [
      { type: 'ORACLE_RESULT', playerId: 'p1', aboutId: 'p5', faction: Faction.NOBLE },
    ];
    const state = makeState([me, target], log);
    expect(classify(state, 'p1', 'p5')).toBe('ENEMY');
  });

  it('(7f) UNKNOWN via ORACLE_RESULT adressé à un autre (pas de fuite)', () => {
    const me = makePlayer('p1', Faction.PIRATE);
    const target = makePlayer('p5', Faction.NOBLE, true);
    const log: GameEvent[] = [
      { type: 'ORACLE_RESULT', playerId: 'p2', aboutId: 'p5', faction: Faction.NOBLE },
    ];
    const state = makeState([me, target], log);
    expect(classify(state, 'p1', 'p5')).toBe('UNKNOWN');
  });
});
