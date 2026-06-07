// packages/content/src/characters.ts
//
// Roster officiel « Hoy, hoy, hoy ! » : 28 Personnages = 12 actifs (8 Jour + 4 Nuit)
// + 16 passifs. Source : livret de règles (Annexes Personnages).

export type CharacterKind = 'DAY' | 'NIGHT' | 'PASSIVE';

/** Genre du Personnage (pour l'île « Honneur aux dames » : voix doublées pour les féminins). */
export type Gender = 'M' | 'F';

export type CharacterId =
  // Actifs — Phase Navigation (Jour)
  | 'charmeur' | 'gouverneur' | 'medecin' | 'flibustier' | 'canonniere' | 'cuistot' | 'voleuse' | 'singe'
  // Actifs — Phase Nuit
  | 'oracle' | 'sirene' | 'cache_sang' | 'sorciere'
  // Passifs
  | 'gardien_ancre' | 'demoiselle' | 'banquier' | 'ange_abysses' | 'croque_mort' | 'cartographe'
  | 'amiral' | 'vengeur' | 'maitre_poudre' | 'moine' | 'assassin_brumes' | 'marionnettiste'
  | 'navigateur' | 'pecheur' | 'somnambule' | 'mendiante';

export interface CharacterDef {
  id: CharacterId;
  /** Nom affiché (français, accentué). */
  name: string;
  kind: CharacterKind;
  gender: Gender;
  /** Capacité offensive directe (retrait d'or ciblé) — utilisé par l'heuristique des bots. */
  offensive: boolean;
  /** Personnage « Spectre » : lègue sa Carte Personnage à un voisin vivant à sa mort. */
  spectre: boolean;
}

/** Ordre d'appel fixe en Phase Navigation (Jour) — livret. */
export const DAY_CALL_ORDER: CharacterId[] = [
  'charmeur', 'gouverneur', 'medecin', 'flibustier', 'canonniere', 'cuistot', 'voleuse', 'singe',
];

/** Ordre d'appel fixe en Phase Nuit — livret. */
export const NIGHT_CALL_ORDER: CharacterId[] = [
  'oracle', 'sirene', 'cache_sang', 'sorciere',
];

export const CHARACTERS: CharacterDef[] = [
  // ── Actifs Jour ──────────────────────────────────────────────────────────
  { id: 'charmeur', name: 'Le Charmeur des Typhons', kind: 'DAY', gender: 'M', offensive: false, spectre: false },
  { id: 'gouverneur', name: 'Le Gouverneur', kind: 'DAY', gender: 'M', offensive: false, spectre: false },
  { id: 'medecin', name: 'Le Médecin de Bord', kind: 'DAY', gender: 'M', offensive: false, spectre: false },
  { id: 'flibustier', name: 'Le Flibustier', kind: 'DAY', gender: 'M', offensive: true, spectre: true },
  { id: 'canonniere', name: 'La Canonnière', kind: 'DAY', gender: 'F', offensive: true, spectre: true },
  { id: 'cuistot', name: 'Le Cuistot', kind: 'DAY', gender: 'M', offensive: false, spectre: false },
  { id: 'voleuse', name: 'La Voleuse de Reliques', kind: 'DAY', gender: 'F', offensive: true, spectre: false },
  { id: 'singe', name: 'Le Singe', kind: 'DAY', gender: 'M', offensive: false, spectre: false },
  // ── Actifs Nuit ──────────────────────────────────────────────────────────
  { id: 'oracle', name: "L'Oracle des Mers", kind: 'NIGHT', gender: 'F', offensive: false, spectre: false },
  { id: 'sirene', name: 'La Sirène', kind: 'NIGHT', gender: 'F', offensive: false, spectre: false },
  { id: 'cache_sang', name: 'Le Cache-Sang', kind: 'NIGHT', gender: 'M', offensive: false, spectre: false },
  { id: 'sorciere', name: 'La Sorcière Vaudou', kind: 'NIGHT', gender: 'F', offensive: false, spectre: false },
  // ── Passifs ──────────────────────────────────────────────────────────────
  { id: 'gardien_ancre', name: "Le Gardien de l'Ancre", kind: 'PASSIVE', gender: 'M', offensive: false, spectre: false },
  { id: 'demoiselle', name: 'La Demoiselle', kind: 'PASSIVE', gender: 'F', offensive: false, spectre: false },
  { id: 'banquier', name: 'Le Banquier', kind: 'PASSIVE', gender: 'M', offensive: false, spectre: false },
  { id: 'ange_abysses', name: "L'Ange des Abysses", kind: 'PASSIVE', gender: 'M', offensive: false, spectre: false },
  { id: 'croque_mort', name: 'Le Croque-Mort', kind: 'PASSIVE', gender: 'M', offensive: false, spectre: false },
  { id: 'cartographe', name: 'Le Cartographe', kind: 'PASSIVE', gender: 'M', offensive: false, spectre: false },
  { id: 'amiral', name: "L'Amiral", kind: 'PASSIVE', gender: 'M', offensive: false, spectre: false },
  { id: 'vengeur', name: 'Le Vengeur', kind: 'PASSIVE', gender: 'M', offensive: false, spectre: false },
  { id: 'maitre_poudre', name: 'Le Maître de la Poudre', kind: 'PASSIVE', gender: 'M', offensive: false, spectre: false },
  { id: 'moine', name: 'Le Moine des Récifs', kind: 'PASSIVE', gender: 'M', offensive: false, spectre: false },
  { id: 'assassin_brumes', name: "L'Assassin des Brumes", kind: 'PASSIVE', gender: 'M', offensive: false, spectre: false },
  { id: 'marionnettiste', name: 'La Marionnettiste', kind: 'PASSIVE', gender: 'F', offensive: false, spectre: false },
  { id: 'navigateur', name: 'Le Navigateur', kind: 'PASSIVE', gender: 'M', offensive: false, spectre: false },
  { id: 'pecheur', name: 'Le Pêcheur', kind: 'PASSIVE', gender: 'M', offensive: false, spectre: false },
  { id: 'somnambule', name: 'Le Somnambule', kind: 'PASSIVE', gender: 'M', offensive: false, spectre: false },
  { id: 'mendiante', name: 'La Mendiante', kind: 'PASSIVE', gender: 'F', offensive: false, spectre: false },
];

/** Personnages offensifs (heuristique des bots : préfèrent agir offensivement). */
export const OFFENSIVE_IDS: ReadonlySet<CharacterId> = new Set<CharacterId>(
  CHARACTERS.filter((c) => c.offensive).map((c) => c.id),
);

/** Personnages « Spectre » concernés par l'Héritage (Flibustier, Canonnière). */
export const SPECTRE_IDS: ReadonlySet<CharacterId> = new Set<CharacterId>(
  CHARACTERS.filter((c) => c.spectre).map((c) => c.id),
);

/** Personnages féminins (île « Honneur aux dames »). */
export const FEMININE_IDS: ReadonlySet<CharacterId> = new Set<CharacterId>(
  CHARACTERS.filter((c) => c.gender === 'F').map((c) => c.id),
);

/**
 * Priorité de distribution des 12 actifs.
 * Les 7 premiers = set « essentiel » conseillé par le livret pour 7 joueurs ;
 * les 5 suivants complètent jusqu'à 12. (Défaut ajustable — décision de design.)
 */
const ACTIVE_PRIORITY: CharacterId[] = [
  'charmeur', 'gouverneur', 'flibustier', 'canonniere', 'cuistot', 'singe', 'cache_sang',
  'medecin', 'voleuse', 'oracle', 'sirene', 'sorciere',
];

/**
 * Ordre d'ajout des 16 passifs pour les effectifs > 12 (du plus simple au plus
 * complexe, suivant les recommandations du livret). (Défaut ajustable.)
 */
export const PASSIVE_PRIORITY: CharacterId[] = [
  'vengeur', 'demoiselle', 'somnambule', 'croque_mort', 'banquier', 'pecheur', 'mendiante', 'navigateur',
  'moine', 'assassin_brumes', 'cartographe', 'gardien_ancre', 'amiral', 'ange_abysses', 'maitre_poudre', 'marionnettiste',
];

/** Renvoie la liste des Personnages à distribuer pour un effectif donné (longueur = playerCount). */
export function charactersFor(playerCount: number): CharacterId[] {
  if (playerCount < 7 || playerCount > 20) {
    throw new Error(`Effectif non supporté: ${playerCount}`);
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
