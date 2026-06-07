// ambiance.ts — Ambiance visuelle par phase de jeu (diversification).
//
// Chaque phase a son atmosphère : Navigation = jour ensoleillé (soleil, tons
// chauds), Silence des Flots = nuit (lune, indigo froid), Découverte = aube.
// La Planche et la victoire ont leurs propres écrans dédiés.

import type { Phase } from '@oye/engine';

export interface Ambiance {
  /** Dégradé vertical de fond (haut → bas). */
  base: [string, string, string];
  /** Halo de ciel (dégradé radial) : couleur + position relative (0–1). */
  glow: { color: string; cx: number; cy: number };
  /** Astre affiché en haut. */
  celestial: 'sun' | 'moon' | null;
  celestialColors: [string, string, string];
  titleColor: string;
  ruleColor: string;
  metaColor: string;
  metaStrong: string;
  /** Teinte appliquée sur les cartes adverses (froide la nuit, chaude le jour). */
  cardTint: string;
  /** Couleur du halo de la carte active. */
  activeGlow: string;
  /** Petite phrase d'ambiance. */
  hint: string;
}

const DAY: Ambiance = {
  base: ['#355863', '#1c3a42', '#0c2228'],
  glow: { color: 'rgba(255,224,150,0.55)', cx: 0.72, cy: 0.06 },
  celestial: 'sun',
  celestialColors: ['#fff6df', '#ffd97a', '#f0b24e'],
  titleColor: '#fbecc9',
  ruleColor: '#f0c869',
  // Texte SOMBRE pour le jour : lisible sur le ciel clair ensoleillé.
  metaColor: '#5a4424',
  metaStrong: '#3a2a10',
  cardTint: 'rgba(255,200,110,0.10)',
  activeGlow: '#ffe09a',
  hint: 'Les personnages du jour entrent en action…',
};

const NIGHT: Ambiance = {
  base: ['#0a1226', '#0c162e', '#070c1a'],
  glow: { color: 'rgba(150,180,220,0.30)', cx: 0.5, cy: 0.08 },
  celestial: 'moon',
  celestialColors: ['#eef1fb', '#aab6d6', '#7e88a8'],
  titleColor: '#dde6f5',
  ruleColor: '#9db8e0',
  metaColor: '#8ea3c4',
  metaStrong: '#cdd8ee',
  cardTint: 'rgba(40,55,105,0.30)',
  activeGlow: '#aec2ea',
  hint: "Les personnages de la nuit s'éveillent…",
};

const DAWN: Ambiance = {
  ...DAY,
  base: ['#3a4f63', '#243f4e', '#0e2630'],
  glow: { color: 'rgba(232,176,120,0.45)', cx: 0.5, cy: 0.05 },
  hint: 'Une île se dévoile à l’horizon…',
};

export function ambianceFor(phase: Phase): Ambiance {
  switch (phase) {
    case 'NUIT':
      return NIGHT;
    case 'DECOUVERTE':
      return DAWN;
    case 'NAVIGATION':
    default:
      return DAY;
  }
}
