// useBoardMetrics.ts — Dimensionnement des cartes piloté par la HAUTEUR RÉELLE
// disponible (safe-area aware), pour que tout tienne sur UN écran quel que soit
// le téléphone (encoches/insets variables) — d'où une mise en page responsive.

import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PlayerView } from '@oye/server';
import { CARD_RATIO } from '../theme';

export interface BoardMetrics {
  /** Largeur d'une carte adverse (rangée du milieu). */
  seatCardWidth: number;
  /** Largeur de la carte du joueur (bas). */
  myCardWidth: number;
  /** Hauteur fixe de la bande des adversaires (image + nom + or). */
  seatBandHeight: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

// Réserves verticales NON-cartes, exprimées en proportions/constantes mesurées.
const HEADER = 92; // en-tête de phase + boussole + ligne d'île
const V_PADDING = 24; // padding vertical du plateau (board)

/**
 * Calcule des tailles de cartes adaptées à la hauteur RÉELLE (hors safe-area),
 * recalculées à la rotation et selon les insets du device (responsive).
 */
export function useBoardMetrics(view: PlayerView): BoardMetrics {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  // Le panneau central (vote / mort) est affiché en Planche ou quand on est mort.
  const meAlive = view.players.find((p) => p.id === view.me)?.alive ?? true;
  const hasCenter = view.vote !== null || !meAlive;

  // Hauteur réellement disponible pour le contenu = fenêtre − safe-area − chrome.
  const avail = Math.max(320, height - insets.top - insets.bottom - HEADER - V_PADDING);

  const centerH = hasCenter ? Math.round(avail * 0.18) : 0;
  // Bas (ma carte + faction + or + actions) ≈ 42 % du dispo, borné raisonnablement.
  const bottomH = clamp(avail * 0.42, 196, 340);
  const seatBandHeight = clamp(avail - bottomH - centerH, 132, 480);

  const seatImgH = seatBandHeight - 46; // 46 ≈ nom + or sous la carte
  const seatCardWidth = clamp(seatImgH * CARD_RATIO, 92, 190);

  const myImgH = bottomH - 132; // 132 ≈ faction + grosse piste d'or + ? + marge actions
  const myCardWidth = clamp(Math.min(myImgH * CARD_RATIO, width * 0.42), 104, 168);

  return { seatCardWidth, myCardWidth, seatBandHeight };
}
