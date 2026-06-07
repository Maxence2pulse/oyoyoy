// PhaseHeader.tsx — En-tête minimal centré (Option A), couleurs selon la phase.
//
// Grand titre de phase gravé, filet doré dégradé, puis « Tour N · Île » en
// discret. Pas de boîte. Les teintes viennent de l'ambiance (jour/nuit/aube).

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { Phase } from '@oye/engine';
import { COLORS, FONTS, islandMeta } from '../theme';
import type { Ambiance } from '../anim/ambiance';
import { Icon } from './Icon';

interface PhaseHeaderProps {
  phase: Phase;
  round: number;
  islandId: string | null;
  ambiance: Ambiance;
  /** Tap sur l'île → fiche d'effet (géré par le parent). */
  onIslandPress?: () => void;
}

function phaseLabel(phase: Phase): string {
  switch (phase) {
    case 'DECOUVERTE':
      return 'Découverte';
    case 'NAVIGATION':
      return 'Navigation';
    case 'NUIT':
      return 'Nuit';
    case 'PLANCHE':
      return 'La Planche';
    case 'TERMINE':
      return 'Terminée';
    default:
      return phase;
  }
}

export function PhaseHeader({
  phase,
  round,
  islandId,
  ambiance,
  onIslandPress,
}: PhaseHeaderProps): React.JSX.Element {
  const island = islandMeta(islandId);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: ambiance.titleColor }]} numberOfLines={1}>
        {phaseLabel(phase)}
      </Text>
      <LinearGradient
        colors={['transparent', ambiance.ruleColor, 'transparent']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.rule}
      />
      {/* Ligne meta : couleurs CLAIRES fixes (le fond est sombre dans toutes les
          phases) → lisible quelle que soit l'ambiance, avec ombre portée. */}
      <View style={styles.meta}>
        <Text style={[styles.metaText, { color: COLORS.bone }]}>
          Tour <Text style={[styles.metaStrong, { color: COLORS.goldBright }]}>{round}</Text>
        </Text>
        {island !== null && (
          <>
            <Text style={[styles.dotSep, { color: COLORS.bone }]}>·</Text>
            <Pressable
              onPress={onIslandPress}
              accessibilityRole="button"
              accessibilityLabel={`Île : ${island.name}`}
              style={styles.islandBtn}
              hitSlop={8}
            >
              <View style={[styles.dot, { backgroundColor: island.color }]} />
              <Text style={[styles.metaText, { color: COLORS.goldBright }]} numberOfLines={1}>
                {island.name}
              </Text>
              <Icon name="information-outline" size={14} color={COLORS.bone} />
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 6,
    paddingTop: 2,
  },
  title: {
    fontFamily: FONTS.display,
    fontSize: 22,
    letterSpacing: 3,
    textTransform: 'uppercase',
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 12,
  },
  rule: {
    width: 118,
    height: 1,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  metaText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 13,
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  metaStrong: {
    fontFamily: FONTS.bodyBold,
  },
  dotSep: {
    fontSize: 12,
  },
  islandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
});
