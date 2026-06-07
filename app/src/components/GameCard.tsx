// GameCard.tsx — Carte illustrée réutilisable, cadre serti laiton.
//
// - Entrée : fondu + léger zoom au montage.
// - Changement de source (ex. échange du Singe) : cross-fade géré par expo-image
//   (prop `transition`). On a RETIRÉ l'ancien flip rotateY + backfaceVisibility,
//   qui pouvait laisser la carte « de profil » / face cachée → carte invisible.

import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { CARD_BACK } from '../assets/cards';
import { CARD_RATIO, COLORS, RADIUS } from '../theme';

interface GameCardProps {
  /** Illustration recto (face visible). */
  source: ImageSourcePropType;
  /** Largeur de la carte ; la hauteur est dérivée du ratio. */
  width: number;
  /** Style de bordure : actif (or vif) ou normal. */
  highlighted?: boolean;
  /** Désaturé / assombri (mort). */
  faded?: boolean;
  style?: object;
}

export function GameCard({
  source,
  width,
  highlighted = false,
  faded = false,
  style,
}: GameCardProps): React.JSX.Element {
  const height = width / CARD_RATIO;

  // Entrée (montage) : fondu + léger zoom, en driver natif.
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(enter, { toValue: 1, duration: 320, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [enter]);

  const enterScale = enter.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });

  return (
    <Animated.View style={[{ width, height, opacity: enter, transform: [{ scale: enterScale }] }, style]}>
      <View style={[styles.frame, { width, height }, highlighted && styles.frameHighlighted]}>
        <Image
          source={source ?? CARD_BACK}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={220}
        />
        {/* Reflet de gloss en haut (verre / vernis) — sur ~34% de la hauteur. */}
        <LinearGradient
          colors={['rgba(255,250,235,0.16)', 'transparent']}
          locations={[0, 0.34]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        {/* Filet doré intérieur (double bordure ornée). */}
        <View style={[styles.innerLine, highlighted && styles.innerLineHi]} pointerEvents="none" />
        {faded && <View style={styles.deathTint} pointerEvents="none" />}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: RADIUS.card,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: COLORS.goldDim,
    backgroundColor: COLORS.panelDark,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.55,
    shadowRadius: 14,
    elevation: 12,
  },
  frameHighlighted: {
    borderColor: COLORS.goldBright,
  },
  // Filet doré intérieur : seconde ligne fine pour un cadre « gravé » (inset 3).
  innerLine: {
    ...StyleSheet.absoluteFillObject,
    margin: 3,
    borderRadius: RADIUS.card - 4,
    borderWidth: 1,
    borderColor: 'rgba(231,205,134,0.35)',
  },
  innerLineHi: {
    borderColor: 'rgba(231,205,134,0.8)',
  },
  deathTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(8,8,14,0.55)',
  },
});
