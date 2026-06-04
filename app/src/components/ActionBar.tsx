// ActionBar.tsx — Boutons d'action légaux (uniquement quand c'est mon tour).
//
// Utilise `actionButtons(view)` (libellés FR testés). Chaque bouton est une
// plaque dorée avec animation d'échelle à l'appui (Animated.spring).

import React, { useRef } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { actionButtons, isMyTurn } from '@oye/client-core';
import type { ClientMessage } from '@oye/client-core';
import type { Action } from '@oye/engine';
import type { PlayerView } from '@oye/server';
import { COLORS, RADIUS } from '../theme';

interface ActionBarProps {
  view: PlayerView;
  send: (msg: ClientMessage) => void;
}

interface PlaqueProps {
  label: string;
  onPress: () => void;
}

function Plaque({ label, onPress }: PlaqueProps): React.JSX.Element {
  const scale = useRef(new Animated.Value(1)).current;

  const press = (to: number): void => {
    Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 50, bounciness: 6 }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        onPressIn={() => press(0.95)}
        onPressOut={() => press(1)}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <LinearGradient
          colors={['#f4d03f', '#e0b04a', '#b88a2e']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.plaque}
        >
          <Text style={styles.plaqueText}>{label}</Text>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

export function ActionBar({ view, send }: ActionBarProps): React.JSX.Element | null {
  if (!isMyTurn(view)) return null;
  const boutons = actionButtons(view);
  if (boutons.length === 0) return null;

  const fire = (action: Action): void => send({ type: 'action', action });

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Vos actions</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {boutons.map((btn, i) => (
          <Plaque key={i} label={btn.label} onPress={() => fire(btn.action)} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
  title: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.gold,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: 8,
    marginLeft: 4,
  },
  row: {
    gap: 10,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  plaque: {
    borderRadius: RADIUS.panel,
    paddingHorizontal: 18,
    paddingVertical: 14,
    maxWidth: 240,
    borderWidth: 1.5,
    borderColor: '#f8e3a0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 6,
    elevation: 6,
  },
  plaqueText: {
    color: '#2a1d05',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
});
