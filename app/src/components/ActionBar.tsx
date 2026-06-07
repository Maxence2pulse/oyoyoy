// ActionBar.tsx — Boutons d'action légaux, GROUPÉS PAR VERBE (mon tour seulement).
//
// `actionGroups(view)` : UN bouton par verbe (« Charmer », « Drainer »…).
//   - groupe à 1 option SANS cible (Passer, Gagner 1 or…) → envoi direct.
//   - sinon → ouvre un TargetPicker pour choisir la cible.
//
// Mise en page robuste : 1 bouton = pleine largeur, 2 = moitié, 3+ = compacts sur
// une rangée (pas de débordement vertical). Pas de libellé « Vos actions ».

import React, { useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type DimensionValue } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { actionGroups, isMyTurn } from '@oye/client-core';
import type { ActionGroup, ClientMessage } from '@oye/client-core';
import type { Action } from '@oye/engine';
import type { PlayerView } from '@oye/server';
import { COLORS, FONTS } from '../theme';
import { TargetPicker } from './TargetPicker';
import { playSfx } from '../audio/sfx';

interface ActionBarProps {
  view: PlayerView;
  send: (msg: ClientMessage) => void;
  /** Avatars (selfies) keyés par id de joueur. */
  avatars?: Record<string, string>;
  /** 'row' (défaut) = boutons côte à côte ; 'column' = empilés (les uns sous les autres). */
  layout?: 'row' | 'column';
}

interface PlaqueProps {
  label: string;
  basis: DimensionValue;
  /** Empilé verticalement → la plaque prend la LARGEUR (pas la hauteur via flexBasis). */
  column: boolean;
  compact: boolean;
  primary: boolean;
  onPress: () => void;
}

function Plaque({ label, basis, column, compact, primary, onPress }: PlaqueProps): React.JSX.Element {
  const scale = useRef(new Animated.Value(1)).current;
  const press = (to: number): void => {
    Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 50, bounciness: 6 }).start();
  };

  return (
    <Animated.View
      style={[
        styles.plaqueWrap,
        // En colonne : largeur pleine, hauteur naturelle. En rangée : flexBasis = largeur.
        column ? { width: '100%' } : { flexBasis: basis },
        primary && styles.plaqueWrapPrimary,
        { transform: [{ scale }] },
      ]}
    >
      <Pressable
        onPress={onPress}
        onPressIn={() => press(0.95)}
        onPressOut={() => press(1)}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={[
          styles.plaque,
          compact && styles.plaqueCompact,
          primary ? styles.plaquePrimary : styles.plaqueSecondary,
        ]}
      >
        <LinearGradient
          colors={primary ? ['#d8b258', '#a87f2e'] : ['#1d3340', '#142532']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={primary ? styles.innerHiPrimary : styles.innerHi} pointerEvents="none" />
        <Text
          style={[styles.plaqueText, compact && styles.plaqueTextCompact, primary && styles.plaqueTextPrimary]}
          numberOfLines={2}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export function ActionBar({ view, send, avatars = {}, layout = 'row' }: ActionBarProps): React.JSX.Element | null {
  const [picking, setPicking] = useState<ActionGroup | null>(null);

  if (!isMyTurn(view)) return null;
  const groupes = actionGroups(view);
  if (groupes.length === 0) return null;

  const fire = (action: Action): void => {
    setPicking(null);
    playSfx('tap');
    send({ type: 'action', action });
  };

  const isDirect = (g: ActionGroup): boolean =>
    g.options.length === 1 && g.options[0]!.targetId === null;

  const onGroupPress = (g: ActionGroup): void => {
    if (isDirect(g)) {
      fire(g.options[0]!.action);
    } else {
      setPicking(g);
    }
  };

  const n = groupes.length;
  const column = layout === 'column';
  // Empilé → pleine largeur ; sinon 1 → pleine, 2 → moitié, 3+ → tiers.
  const basis: DimensionValue = column ? '100%' : n === 1 ? '100%' : n === 2 ? '47%' : '31%';
  const compact = !column && n > 2;

  return (
    <View style={styles.wrap}>
      <View style={[column ? styles.col : styles.row, compact && styles.rowCompact]}>
        {groupes.map((g, i) => (
          <Plaque
            key={g.key}
            label={g.verb}
            basis={basis}
            column={column}
            compact={compact}
            primary={i === n - 1}
            onPress={() => onGroupPress(g)}
          />
        ))}
      </View>

      <TargetPicker group={picking} view={view} avatars={avatars} onSelect={fire} onClose={() => setPicking(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
  },
  col: {
    flexDirection: 'column',
    gap: 10,
  },
  rowCompact: {
    gap: 8,
  },
  plaqueWrap: {
    borderRadius: 14,
    flexGrow: 0,
    flexShrink: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
    elevation: 8,
  },
  plaqueWrapPrimary: {
    shadowColor: '#a87f2e',
    shadowOpacity: 0.4,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  plaque: {
    borderRadius: 14,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    minHeight: 54,
  },
  plaqueCompact: {
    paddingHorizontal: 8,
    paddingVertical: 11,
    minHeight: 46,
  },
  plaqueSecondary: {
    borderColor: 'rgba(231,205,134,0.5)',
  },
  plaquePrimary: {
    borderColor: '#e7cd86',
  },
  innerHi: {
    ...StyleSheet.absoluteFillObject,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  innerHiPrimary: {
    ...StyleSheet.absoluteFillObject,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.4)',
  },
  plaqueText: {
    color: COLORS.cream,
    fontFamily: FONTS.title,
    fontSize: 15,
    letterSpacing: 0.5,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  plaqueTextCompact: {
    fontSize: 13,
    letterSpacing: 0.2,
  },
  plaqueTextPrimary: {
    color: '#1a1206',
    textShadowColor: 'rgba(255,255,255,0.25)',
  },
});
