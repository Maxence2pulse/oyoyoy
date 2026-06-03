// packages/content/src/characters.ts
export type CharacterKind = 'DAY' | 'NIGHT' | 'PASSIVE';

export type CharacterId =
  | 'charmeur' | 'gouverneur' | 'flibustier' | 'medecin' | 'canonniere' | 'cuistot'
  | 'voleuse' | 'oracle' | 'sorciere' | 'sirene' | 'cache_sang' | 'singe'
  | 'cartographe' | 'pirate_vengeur' | 'demoiselle' | 'amiral' | 'moine'
  | 'ange_gardien' | 'marchand' | 'mendiante' | 'gardien_ancre' | 'croque_mort'
  | 'banquier' | 'maitre_poudre' | 'navigateur' | 'capitaine';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  kind: CharacterKind;
  offensive: boolean;
}

/** Ordre d'appel fixe en Phase Navigation (Jour) — livret. */
export const DAY_CALL_ORDER: CharacterId[] = [
  'charmeur', 'gouverneur', 'flibustier', 'medecin', 'canonniere', 'cuistot',
];

/** Ordre d'appel fixe en Phase Silence des Flots (Nuit) — livret. */
export const NIGHT_CALL_ORDER: CharacterId[] = [
  'voleuse', 'oracle', 'sorciere', 'sirene', 'cache_sang', 'singe',
];

export const CHARACTERS: CharacterDef[] = [
  // Actifs Jour
  { id: 'charmeur', name: 'Le Charmeur des Typhons', kind: 'DAY', offensive: false },
  { id: 'gouverneur', name: 'Le Gouverneur', kind: 'DAY', offensive: false },
  { id: 'flibustier', name: 'Le Flibustier', kind: 'DAY', offensive: true },
  { id: 'medecin', name: 'Le Medecin de Bord', kind: 'DAY', offensive: false },
  { id: 'canonniere', name: 'La Canonniere', kind: 'DAY', offensive: true },
  { id: 'cuistot', name: 'Le Cuistot', kind: 'DAY', offensive: false },
  // Actifs Nuit
  { id: 'voleuse', name: 'La Voleuse de Reliques', kind: 'NIGHT', offensive: true },
  { id: 'oracle', name: "L'Oracle des Mers", kind: 'NIGHT', offensive: false },
  { id: 'sorciere', name: 'La Sorciere Vaudou', kind: 'NIGHT', offensive: false },
  { id: 'sirene', name: 'La Sirene', kind: 'NIGHT', offensive: false },
  { id: 'cache_sang', name: 'Le Cache-Sang', kind: 'NIGHT', offensive: false },
  { id: 'singe', name: 'Le Singe', kind: 'NIGHT', offensive: false },
  // Passifs
  { id: 'cartographe', name: 'Le Cartographe', kind: 'PASSIVE', offensive: false },
  { id: 'pirate_vengeur', name: 'Le Pirate Vengeur', kind: 'PASSIVE', offensive: false },
  { id: 'ange_gardien', name: "L'Ange Gardien", kind: 'PASSIVE', offensive: false },
  { id: 'amiral', name: "L'Amiral", kind: 'PASSIVE', offensive: false },
  { id: 'mendiante', name: 'La Mendiante', kind: 'PASSIVE', offensive: false },
  { id: 'croque_mort', name: 'Le Croque-Mort', kind: 'PASSIVE', offensive: false },
  { id: 'banquier', name: 'Le Banquier', kind: 'PASSIVE', offensive: false },
  { id: 'gardien_ancre', name: "Le Gardien de l'Ancre", kind: 'PASSIVE', offensive: false },
  { id: 'demoiselle', name: 'La Demoiselle', kind: 'PASSIVE', offensive: false },
  { id: 'marchand', name: 'Le Marchand', kind: 'PASSIVE', offensive: false },
  { id: 'moine', name: 'Le Moine des Recifs', kind: 'PASSIVE', offensive: false },
  { id: 'navigateur', name: 'Le Navigateur', kind: 'PASSIVE', offensive: false },
  { id: 'maitre_poudre', name: 'Le Maitre de la Poudre', kind: 'PASSIVE', offensive: false },
  { id: 'capitaine', name: 'Le Capitaine', kind: 'PASSIVE', offensive: false },
];

/** Personnages offensifs concernes par l'Heritage Maudit. */
export const OFFENSIVE_IDS: ReadonlySet<CharacterId> = new Set<CharacterId>(
  CHARACTERS.filter((c) => c.offensive).map((c) => c.id),
);

/**
 * Priorite de distribution des actifs pour les effectifs < 12.
 * Les 7 premiers = set minimal du livret ; les 5 suivants completent jusqu'a 12.
 * (Decision de design — a valider avec l'auteur.)
 */
const ACTIVE_PRIORITY: CharacterId[] = [
  'charmeur', 'gouverneur', 'flibustier', 'medecin', 'voleuse', 'sirene', 'singe',
  'oracle', 'canonniere', 'sorciere', 'cuistot', 'cache_sang',
];

/**
 * Ordre d'ajout des passifs pour les effectifs > 12.
 * (Decision de design — a valider avec l'auteur.)
 */
export const PASSIVE_PRIORITY: CharacterId[] = [
  'cartographe', 'pirate_vengeur', 'ange_gardien', 'amiral', 'mendiante',
  'croque_mort', 'banquier', 'gardien_ancre', 'demoiselle', 'marchand',
  'moine', 'navigateur', 'maitre_poudre', 'capitaine',
];

/** Renvoie la liste des Personnages a distribuer pour un effectif donne (toujours longueur = playerCount). */
export function charactersFor(playerCount: number): CharacterId[] {
  if (playerCount < 7 || playerCount > 26) {
    throw new Error(`Effectif non supporte: ${playerCount}`);
  }
  if (playerCount <= 12) {
    return ACTIVE_PRIORITY.slice(0, playerCount);
  }
  return [...ACTIVE_PRIORITY, ...PASSIVE_PRIORITY.slice(0, playerCount - 12)];
}

export function getCharacter(id: CharacterId): CharacterDef {
  const def = CHARACTERS.find((c) => c.id === id);
  if (!def) throw new Error(`Personnage inconnu: ${id}`);
  return def;
}
