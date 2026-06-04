// theme.ts — Palette et constantes de style partagées (Hearthstone / trésor pirate).
//
// Source unique des couleurs et dimensions de cartes. Importé par tous les
// composants pour garder une direction artistique cohérente : navy profond,
// or antique, parchemin, cramoisi pour le danger.

import type { Faction } from '@oye/content';

export const COLORS = {
  // Fonds
  bgTop: '#0d1b2a',
  bgBottom: '#1b263b',
  panel: '#14233a',
  panelRaised: '#1b2d49',
  panelDark: '#0a131f',

  // Or / accents
  gold: '#e0b04a',
  goldBright: '#f4d03f',
  goldDim: '#9a7b32',

  // Texte
  parchment: '#f5e6c8',
  bone: '#d8c9a8',
  muted: '#8a99ad',
  faint: '#5a6b80',

  // États
  danger: '#8b2635',
  dangerBright: '#d14b5c',
  success: '#3fbf7f',
  border: '#2a3a5e',
  borderGold: '#6b5320',
} as const;

/** Ratio largeur/hauteur des illustrations de cartes (878/1228 ≈ 0.715). */
export const CARD_RATIO = 0.715;

/** Couleur d'accent par faction (badges, rubans). */
export const FACTION_COLORS: Record<Faction, string> = {
  PIRATE: '#b8860b',
  NOBLE: '#5b8db8',
  ECUME: '#8b2635',
};

export const RADIUS = {
  card: 14,
  panel: 14,
  pill: 999,
} as const;
