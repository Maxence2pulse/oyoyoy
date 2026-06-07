// VictoryOverlay.tsx — Plein écran de victoire (scale + fade in).
//
// Affiché quand `view.winner` est non-null. Médaillon ancre, titre gravé,
// pastille de faction gagnante. Bouton « Nouvelle partie » (style or massif).

import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { factionName } from '@oye/client-core';
import type { Faction } from '@oye/content';
import { COLORS, FACTION_COLORS, FONTS, RADIUS } from '../theme';
import { Icon } from './Icon';

interface VictoryOverlayProps {
  winner: Faction;
  onNewGame?: () => void;
}

export function VictoryOverlay({ winner, onNewGame }: VictoryOverlayProps): React.JSX.Element {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.7)).current;
  const btnScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 450, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 8, bounciness: 10 }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [opacity, scale]);

  const press = (to: number): void => {
    Animated.spring(btnScale, { toValue: to, useNativeDriver: true, speed: 50, bounciness: 6 }).start();
  };

  const color = FACTION_COLORS[winner] ?? COLORS.gold;

  return (
    <LinearGradient colors={[COLORS.bgTop, '#06101c']} style={styles.fill}>
      <Animated.View style={[styles.center, { opacity, transform: [{ scale }] }]}>
        <View style={styles.crest}>
          <Icon name="anchor" size={48} color={COLORS.goldBright} />
        </View>
        <Text style={styles.victory}>VICTOIRE</Text>
        <View style={[styles.factionPill, { backgroundColor: color }]}>
          <Text style={styles.factionText}>{factionName(winner)}</Text>
        </View>
        <Text style={styles.sub}>remportent la partie</Text>
      </Animated.View>

      <Animated.View style={[styles.againWrap, { transform: [{ scale: btnScale }] }]}>
        <Pressable
          onPress={() => onNewGame?.()}
          onPressIn={() => press(0.96)}
          onPressOut={() => press(1)}
          accessibilityRole="button"
          accessibilityLabel="Nouvelle partie"
          style={styles.again}
        >
          <LinearGradient
            colors={['#d8b258', '#a87f2e']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={styles.againHi} pointerEvents="none" />
          <Text style={styles.againText}>Nouvelle partie</Text>
        </Pressable>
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
    gap: 16,
    paddingHorizontal: 24,
  },
  crest: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: COLORS.gold,
    backgroundColor: 'rgba(12,25,34,0.6)',
    shadowColor: COLORS.goldBright,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 24,
    elevation: 12,
  },
  victory: {
    fontSize: 42,
    fontFamily: FONTS.display,
    color: COLORS.goldBright,
    letterSpacing: 4,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 18,
  },
  factionPill: {
    paddingHorizontal: 26,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 18,
  },
  factionText: {
    fontSize: 20,
    fontFamily: FONTS.title,
    color: '#fff',
  },
  sub: {
    fontSize: 15,
    fontFamily: FONTS.body,
    color: COLORS.cream,
  },
  againWrap: {
    position: 'absolute',
    left: 40,
    right: 40,
    bottom: 40,
    borderRadius: 14,
    shadowColor: '#a87f2e',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 18,
    elevation: 8,
  },
  again: {
    borderRadius: 14,
    overflow: 'hidden',
    paddingVertical: 15,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e7cd86',
    minHeight: 54,
  },
  againHi: {
    ...StyleSheet.absoluteFillObject,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.4)',
  },
  againText: {
    color: '#1a1206',
    fontFamily: FONTS.title,
    fontSize: 15,
    letterSpacing: 0.5,
    textShadowColor: 'rgba(255,255,255,0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
});
