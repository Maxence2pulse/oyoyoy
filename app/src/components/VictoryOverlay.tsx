// VictoryOverlay.tsx — Plein écran de victoire (scale + fade in).
//
// Affiché quand `view.winner` est non-null. Annonce la faction gagnante avec
// sa couleur. Animation d'entrée Animated (opacité + ressort d'échelle).

import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { factionName } from '@oye/client-core';
import type { Faction } from '@oye/content';
import { COLORS, FACTION_COLORS, FONTS } from '../theme';

interface VictoryOverlayProps {
  winner: Faction;
}

export function VictoryOverlay({ winner }: VictoryOverlayProps): React.JSX.Element {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.7)).current;

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 450, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 8, bounciness: 10 }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [opacity, scale]);

  const color = FACTION_COLORS[winner] ?? COLORS.gold;

  return (
    <LinearGradient colors={[COLORS.bgTop, '#06101c']} style={styles.fill}>
      <Animated.View style={[styles.center, { opacity, transform: [{ scale }] }]}>
        <Text style={styles.anchor}>⚓</Text>
        <Text style={styles.victory}>Victoire</Text>
        <View style={[styles.factionPill, { backgroundColor: color }]}>
          <Text style={styles.factionText}>{factionName(winner)}</Text>
        </View>
        <Text style={styles.sub}>remportent la partie !</Text>
      </Animated.View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 24,
  },
  anchor: {
    fontSize: 64,
    color: COLORS.gold,
  },
  victory: {
    fontSize: 44,
    fontFamily: FONTS.display,
    color: COLORS.goldBright,
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  factionPill: {
    paddingHorizontal: 22,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'rgba(245,230,200,0.4)',
  },
  factionText: {
    fontSize: 22,
    fontFamily: FONTS.title,
    color: COLORS.parchment,
  },
  sub: {
    fontSize: 16,
    fontFamily: FONTS.body,
    color: COLORS.bone,
  },
});
