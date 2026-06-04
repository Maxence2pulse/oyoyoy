// ActionBar.tsx — Boutons d'action légaux (uniquement quand c'est mon tour).
//
// Utilise `actionButtons(view)` (libellés FR testés). TOUTES les actions sont
// visibles d'un coup : les plaques s'enroulent (flexWrap) au lieu de défiler,
// rien n'est tronqué. Chaque plaque est un parchemin doré (texture PARCH_PANEL
// + dégradé d'or + bordure dorée + texte Cinzel), avec un « pop » à l'appui.

import React, { useRef } from 'react';
import { Animated, ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { actionButtons, isMyTurn } from '@oye/client-core';
import type { ClientMessage } from '@oye/client-core';
import type { Action } from '@oye/engine';
import type { PlayerView } from '@oye/server';
import { COLORS, FONTS, RADIUS } from '../theme';
import { PARCH_PANEL } from '../assets/cards';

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
      >
        <ImageBackground
          source={PARCH_PANEL}
          style={styles.plaque}
          imageStyle={styles.plaqueImg}
          resizeMode="stretch"
        >
          {/* Glacis doré translucide par-dessus le parchemin pour l'éclat. */}
          <LinearGradient
            colors={['rgba(244,208,63,0.35)', 'rgba(184,138,46,0.30)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Text style={styles.plaqueText} numberOfLines={2}>
            {label}
          </Text>
        </ImageBackground>
      </Pressable>
    </Animated.View>
  );
}

export function ActionBar({ view, send }: ActionBarProps): React.JSX.Element | null {
  if (!isMyTurn(view)) return null;
  const boutons = actionButtons(view);
  if (boutons.length === 0) return null;

  const fire = (action: Action): void => send({ type: 'action', action });
  const full = boutons.length === 1;

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Vos actions</Text>
      <View style={styles.row}>
        {boutons.map((btn, i) => (
          <Plaque key={i} label={btn.label} full={full} onPress={() => fire(btn.action)} />
        ))}
      </View>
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
    // largeur naturelle ; deux par ligne env. via minWidth
    minWidth: '46%',
    flexShrink: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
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
    borderWidth: 1.5,
    borderColor: '#f8e3a0',
    minHeight: 52,
  },
  plaqueImg: {
    borderRadius: RADIUS.panel,
  },
  plaqueText: {
    color: '#2a1d05',
    fontFamily: FONTS.title,
    fontSize: 14,
    textAlign: 'center',
  },
});
