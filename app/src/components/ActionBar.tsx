// ActionBar.tsx — Boutons d'action légaux, GROUPÉS PAR VERBE (mon tour seulement).
//
// `enumerateLegalActions` renvoie une action par (verbe, cible). On les regroupe
// via `actionGroups(view)` : UN bouton par verbe (« Charmer », « Drainer »…).
//   - groupe à 1 option SANS cible (Passer, Gagner 1 or…) → envoi direct.
//   - sinon → ouvre un TargetPicker pour choisir la cible (joueur / île / paire).
//
// VISUEL : plaques sombres premium (navy translucide + fine bordure dorée +
// léger glacis doré + Cinzel). AUCUNE texture parchemin bitmap.

import React, { useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { actionGroups, isMyTurn } from '@oye/client-core';
import type { ActionGroup, ClientMessage } from '@oye/client-core';
import type { Action } from '@oye/engine';
import type { PlayerView } from '@oye/server';
import { COLORS, FONTS, RADIUS } from '../theme';
import { TargetPicker } from './TargetPicker';

interface ActionBarProps {
  view: PlayerView;
  send: (msg: ClientMessage) => void;
}

interface PlaqueProps {
  label: string;
  /** true → la plaque prend toute la largeur (cas d'un bouton unique). */
  full: boolean;
  onPress: () => void;
}

function Plaque({ label, full, onPress }: PlaqueProps): React.JSX.Element {
  const scale = useRef(new Animated.Value(1)).current;

  const press = (to: number): void => {
    Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 50, bounciness: 6 }).start();
  };

  return (
    <Animated.View style={[styles.plaqueWrap, full && styles.plaqueWrapFull, { transform: [{ scale }] }]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => press(0.95)}
        onPressOut={() => press(1)}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={styles.plaque}
      >
        {/* Glacis doré subtil par-dessus le navy sombre. */}
        <LinearGradient
          colors={['rgba(224,176,74,0.20)', 'rgba(224,176,74,0.04)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <Text style={styles.plaqueText} numberOfLines={2}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export function ActionBar({ view, send }: ActionBarProps): React.JSX.Element | null {
  // État du sélecteur de cible (groupe ouvert, ou null). Déclaré avant tout return.
  const [picking, setPicking] = useState<ActionGroup | null>(null);

  if (!isMyTurn(view)) return null;
  const groupes = actionGroups(view);
  if (groupes.length === 0) return null;

  const fire = (action: Action): void => {
    setPicking(null);
    send({ type: 'action', action });
  };

  // Un groupe est « direct » s'il a exactement 1 option sans cible.
  const isDirect = (g: ActionGroup): boolean =>
    g.options.length === 1 && g.options[0]!.targetId === null;

  const onGroupPress = (g: ActionGroup): void => {
    if (isDirect(g)) {
      fire(g.options[0]!.action);
    } else {
      setPicking(g);
    }
  };

  const full = groupes.length === 1;

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Vos actions</Text>
      <View style={styles.row}>
        {groupes.map((g) => (
          <Plaque key={g.key} label={g.verb} full={full} onPress={() => onGroupPress(g)} />
        ))}
      </View>

      <TargetPicker group={picking} onSelect={fire} onClose={() => setPicking(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
  title: {
    fontFamily: FONTS.title,
    fontSize: 12,
    color: COLORS.gold,
    textTransform: 'uppercase',
    letterSpacing: 2,
    marginBottom: 8,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
  },
  plaqueWrap: {
    borderRadius: RADIUS.panel,
    minWidth: '46%',
    flexShrink: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 6,
  },
  plaqueWrapFull: {
    minWidth: '92%',
  },
  plaque: {
    borderRadius: RADIUS.panel,
    overflow: 'hidden',
    paddingHorizontal: 16,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.gold,
    backgroundColor: COLORS.panelRaised,
    minHeight: 52,
  },
  plaqueText: {
    color: COLORS.parchment,
    fontFamily: FONTS.title,
    fontSize: 14,
    textAlign: 'center',
  },
});
