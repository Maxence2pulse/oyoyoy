// packages/content/src/factions.ts
export const Faction = {
  PIRATE: 'PIRATE',
  NOBLE: 'NOBLE',
  ECUME: 'ECUME',
} as const;

export type Faction = (typeof Faction)[keyof typeof Faction];

export interface FactionCounts {
  PIRATE: number;
  NOBLE: number;
  ECUME: number;
}

/** Repartition officielle des Cartes Faction (livret p.4), hors MJ. Gouverneur inclus dans NOBLE. */
export const FACTION_DISTRIBUTION: Record<number, FactionCounts> = {
  7: { PIRATE: 3, NOBLE: 3, ECUME: 1 },
  8: { PIRATE: 3, NOBLE: 3, ECUME: 2 },
  9: { PIRATE: 3, NOBLE: 4, ECUME: 2 },
  10: { PIRATE: 3, NOBLE: 4, ECUME: 3 },
  11: { PIRATE: 4, NOBLE: 4, ECUME: 3 },
  12: { PIRATE: 4, NOBLE: 5, ECUME: 3 },
  13: { PIRATE: 4, NOBLE: 5, ECUME: 4 },
  14: { PIRATE: 5, NOBLE: 5, ECUME: 4 },
  15: { PIRATE: 5, NOBLE: 6, ECUME: 4 },
  16: { PIRATE: 5, NOBLE: 6, ECUME: 5 },
  17: { PIRATE: 6, NOBLE: 6, ECUME: 5 },
  18: { PIRATE: 6, NOBLE: 7, ECUME: 5 },
  19: { PIRATE: 6, NOBLE: 7, ECUME: 6 },
  20: { PIRATE: 7, NOBLE: 7, ECUME: 6 },
  21: { PIRATE: 7, NOBLE: 8, ECUME: 6 },
  22: { PIRATE: 7, NOBLE: 8, ECUME: 7 },
  23: { PIRATE: 8, NOBLE: 8, ECUME: 7 },
  24: { PIRATE: 8, NOBLE: 9, ECUME: 7 },
  25: { PIRATE: 8, NOBLE: 9, ECUME: 8 },
  26: { PIRATE: 9, NOBLE: 9, ECUME: 8 },
};

export const MIN_PLAYERS = 7;
export const MAX_PLAYERS = 26;

export function factionCountsFor(playerCount: number): FactionCounts {
  const counts = FACTION_DISTRIBUTION[playerCount];
  if (!counts) {
    throw new Error(`Effectif non supporte: ${playerCount} (attendu ${MIN_PLAYERS}-${MAX_PLAYERS})`);
  }
  return counts;
}
