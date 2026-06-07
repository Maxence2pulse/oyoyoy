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

/**
 * Répartition officielle des Cartes Faction (livret « Hoy, hoy, hoy ! », 7 à 20 joueurs, hors MJ).
 *
 * Le livret compte les Nobles *hors Gouverneur* ; ici `NOBLE` inclut le Gouverneur
 * (la somme PIRATE+NOBLE+ECUME = nombre de joueurs). `setup.ts` retire ensuite un
 * Noble du sac pour l'attribuer d'office au Gouverneur (qui ne reçoit pas de carte).
 *
 * Table officielle (Nobles hors Gouverneur → ici +1) :
 *   7→3/1/2  8→3/1/3  9→4/2/2  10→4/2/3  11→4/2/4  12→5/3/3  13→5/3/4
 *   14→5/3/5 15→6/4/4 16→6/4/5 17→6/4/6 18→7/4/6 19→7/5/6 20→7/5/7
 */
export const FACTION_DISTRIBUTION: Record<number, FactionCounts> = {
  7: { PIRATE: 3, NOBLE: 2, ECUME: 2 },
  8: { PIRATE: 3, NOBLE: 2, ECUME: 3 },
  9: { PIRATE: 4, NOBLE: 3, ECUME: 2 },
  10: { PIRATE: 4, NOBLE: 3, ECUME: 3 },
  11: { PIRATE: 4, NOBLE: 3, ECUME: 4 },
  12: { PIRATE: 5, NOBLE: 4, ECUME: 3 },
  13: { PIRATE: 5, NOBLE: 4, ECUME: 4 },
  14: { PIRATE: 5, NOBLE: 4, ECUME: 5 },
  15: { PIRATE: 6, NOBLE: 5, ECUME: 4 },
  16: { PIRATE: 6, NOBLE: 5, ECUME: 5 },
  17: { PIRATE: 6, NOBLE: 5, ECUME: 6 },
  18: { PIRATE: 7, NOBLE: 5, ECUME: 6 },
  19: { PIRATE: 7, NOBLE: 6, ECUME: 6 },
  20: { PIRATE: 7, NOBLE: 6, ECUME: 7 },
};

export const MIN_PLAYERS = 7;
export const MAX_PLAYERS = 20;

export function factionCountsFor(playerCount: number): FactionCounts {
  const counts = FACTION_DISTRIBUTION[playerCount];
  if (!counts) {
    throw new Error(`Effectif non supporté: ${playerCount} (attendu ${MIN_PLAYERS}-${MAX_PLAYERS})`);
  }
  return counts;
}
