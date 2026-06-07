// GoldTrack.tsx — Piste d'or facon plateau : une rangée de `max` cases qui se
// remplissent de doublons selon l'or courant (case pleine = pièce, case vide =
// niche sombre). Remplace l'affichage « 3/7 » par la piste visuelle du plateau
// d'origine. Chaque case anime son passage plein/vide (petit ressort).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { MotiView } from 'moti';
import { COIN } from '../assets/cards';
import { COLORS } from '../theme';

const GAP = 3;

interface GoldTrackProps {
  value: number;
  max: number;
  /** Largeur disponible : la taille des pièces s'y adapte pour tenir sur 1 ligne. */
  width: number;
  /** Taille de pièce MAX (px). Défaut 22 ; plus gros pour ma propre piste. */
  maxCoin?: number;
  /**
   * Dénominateur de DIMENSIONNEMENT des pièces (défaut = max). Permet une taille
   * de pièce CONSTANTE quel que soit le max du joueur : on dimensionne pour que
   * `sizingMax` pièces tiennent (ex. 9 = Gouverneur), et un joueur à 7 garde la
   * même taille (sa piste est juste plus courte).
   */
  sizingMax?: number;
  /**
   * PERF : `false` → pièces en vues STATIQUES (pas de MotiView). Utilisé sur les
   * cartes adverses du carrousel (jusqu'à ~36 cartes × ~9 pièces = des centaines
   * de nœuds animés inutiles). Ma propre piste garde l'animation (`true`).
   */
  animated?: boolean;
}

export function GoldTrack({
  value,
  max,
  width,
  maxCoin = 22,
  sizingMax,
  animated = true,
}: GoldTrackProps): React.JSX.Element {
  const safeMax = Math.max(1, max);
  // Taille de pièce dérivée pour que `denom` pièces tiennent sur 1 ligne. En
  // fixant sizingMax (= plus grand max possible), la pièce garde la même taille
  // que le joueur soit à 7 ou à 9.
  const denom = Math.max(safeMax, sizingMax ?? safeMax);
  const coin = Math.max(7, Math.min(maxCoin, Math.floor((width - (denom - 1) * GAP) / denom)));

  return (
    <View style={[styles.track, { gap: GAP }]}>
      {Array.from({ length: safeMax }, (_, i) => {
        const filled = i < value;
        const inner = filled ? (
          <Image source={COIN} style={{ width: coin, height: coin }} contentFit="contain" />
        ) : (
          <View style={[styles.empty, { width: coin, height: coin, borderRadius: coin / 2 }]} />
        );
        if (!animated) {
          // Version statique (perf) : pas de nœud animé.
          return (
            <View
              key={i}
              style={{ width: coin, height: coin, opacity: filled ? 1 : 0.5, transform: [{ scale: filled ? 1 : 0.82 }] }}
            >
              {inner}
            </View>
          );
        }
        return (
          <MotiView
            key={i}
            animate={{ scale: filled ? 1 : 0.82, opacity: filled ? 1 : 0.5 }}
            transition={{ type: 'spring', damping: 13, stiffness: 200 }}
            style={{ width: coin, height: coin }}
          >
            {inner}
          </MotiView>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    borderWidth: 1,
    borderColor: COLORS.goldDim,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
});
