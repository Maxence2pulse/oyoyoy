// RoleKindBadge.tsx — Pastille du type de personnage : Jour / Nuit / Passif.
//
// Métadonnée factuelle (getCharacter(id).kind) — aucune règle inventée. Aide le
// joueur à situer l'ordre d'appel. Icône MaterialCommunityIcons teintée + texte.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CharacterKind } from '@oye/content';
import { COLORS, FONTS, RADIUS } from '../theme';
import { Icon, type IconName } from './Icon';

interface RoleKindBadgeProps {
  kind: CharacterKind;
  size?: number;
}

const META: Record<CharacterKind, { label: string; icon: IconName; color: string }> = {
  DAY: { label: 'Jour', icon: 'weather-sunny', color: '#f4d03f' },
  NIGHT: { label: 'Nuit', icon: 'weather-night', color: '#9db8e0' },
  PASSIVE: { label: 'Passif', icon: 'anchor', color: '#c9b896' },
};

export function RoleKindBadge({ kind, size = 11 }: RoleKindBadgeProps): React.JSX.Element {
  const m = META[kind];
  return (
    <View style={[styles.pill, { borderColor: m.color }]}>
      <Icon name={m.icon} size={size + 1} color={m.color} />
      <Text style={[styles.text, { fontSize: size, color: m.color }]}>{m.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    backgroundColor: 'rgba(10,19,31,0.7)',
  },
  text: {
    fontFamily: FONTS.title,
    letterSpacing: 0.5,
  },
});
