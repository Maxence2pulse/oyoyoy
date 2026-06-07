// theme.ts — Design system « Maritime Noir » (premium, sobre).
//
// Palette resserrée : encre marine profonde, laiton vieilli (pas jaune fluo),
// crème chaude. Typo hiérarchisée : Cinzel (titres/noms de cartes) + Inter
// (libellés, chiffres). AUCUN emoji — iconographie via le wrapper Icon.

import type { Faction, IslandCategory } from '@oye/content';
import { ISLANDS } from '@oye/content';
import type { IconName } from './components/Icon';

export const COLORS = {
  // Fonds (encre marine)
  bgTop: '#08121a',
  bgBottom: '#0a1626',
  panel: '#10212c',
  panelRaised: '#17303d',
  panelDark: '#0a131c',

  // Laiton / accents (clés héritées : gold/goldBright/goldDim)
  gold: '#c8a24c',
  goldBright: '#e7cd86',
  goldDim: '#8a6f30',

  // Texte
  parchment: '#efe6d2',
  cream: '#efe6d2',
  bone: '#d8c9a8',
  muted: '#90a3b0',
  faint: '#5c6e7b',

  // États
  danger: '#b14a40',
  dangerBright: '#e0746a',
  success: '#3fbf7f',
  gain: '#f4d36b',
  loss: '#e0746a',
  border: '#1c3140',
  borderGold: '#8a6f30',
} as const;

/** Ratio largeur/hauteur des illustrations de cartes (878/1228 ≈ 0.715). */
export const CARD_RATIO = 0.715;

/** Couleur d'accent par faction (chips, médaillon de victoire). */
export const FACTION_COLORS: Record<Faction, string> = {
  PIRATE: '#cf9d3f',
  NOBLE: '#6f9bc4',
  ECUME: '#b14a40',
};

export const RADIUS = {
  card: 14,
  panel: 16,
  pill: 999,
} as const;

/**
 * Polices :
 *  - display : grands titres gravés (Cinzel 900)
 *  - title   : noms de cartes / titres (Cinzel 700)
 *  - body    : texte courant et libellés (Inter 500) — moderne, lisible
 *  - bodyBold: chiffres / emphases (Inter 700)
 *  - label   : petits libellés en capitales espacées (Inter 600)
 * Chargées dans App.tsx (Cinzel + Inter). Repli système si non chargées.
 */
export const FONTS = {
  display: 'Cinzel_900Black',
  title: 'Cinzel_700Bold',
  body: 'Inter_500Medium',
  bodyBold: 'Inter_700Bold',
  label: 'Inter_600SemiBold',
} as const;

// ---------------------------------------------------------------------------
// Îles — code couleur + icône par catégorie (métadonnée factuelle du contenu).
// ---------------------------------------------------------------------------

export const ISLAND_CATEGORY_COLORS: Record<IslandCategory, string> = {
  BENEFIQUE: '#3fbf7f',
  NEFASTE: '#e0746a',
  CHAOS: '#a974d6',
  STRUCTURE: '#6f9bc4',
  TROUVAILLE: '#c8a24c',
};

export const ISLAND_CATEGORY_ICON: Record<IslandCategory, IconName> = {
  BENEFIQUE: 'treasure-chest',
  NEFASTE: 'skull',
  CHAOS: 'weather-hurricane',
  STRUCTURE: 'compass-rose',
  TROUVAILLE: 'diamond-stone',
};

const ISLAND_BY_ID = new Map(ISLANDS.map((i) => [i.id, i]));

export interface IslandMeta {
  name: string;
  category: IslandCategory;
  color: string;
  icon: IconName;
}

export function islandMeta(id: string | null | undefined): IslandMeta | null {
  if (!id) return null;
  const def = ISLAND_BY_ID.get(id);
  if (!def) return null;
  return {
    name: def.name,
    category: def.category,
    color: ISLAND_CATEGORY_COLORS[def.category],
    icon: ISLAND_CATEGORY_ICON[def.category],
  };
}
