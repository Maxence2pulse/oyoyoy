// DeadView.tsx — Bandeau « Équipage Maudit » quand le joueur local est mort.
//
// Affiché seulement si mon siège est mort. Les actions EQUIPAGE_* apparaissent
// dans ActionBar à leur tour. Halo violet pulsant pour l'ambiance spectrale.

import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { seats } from '@oye/client-core';
import type { PlayerView } from '@oye/server';
import { COLORS, FONTS, RADIUS } from '../theme';
import { Icon } from './Icon';

const AnimatedIcon = Animated.createAnimatedComponent(View);

interface DeadViewProps {
  view: PlayerView;
}

export function DeadView({ view }: DeadViewProps): React.JSX.Element | null {
  const monSiège = seats(view).find((s) => s.isMe);
  const pulse = useRef(new Animated.Value(0)).current;

  const mort = monSiège !== undefined && !monSiège.alive;

  useEffect(() => {
    if (!mort) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1400, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1400, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [mort, pulse]);

  if (!mort) return null;

  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });

  return (
    <View style={styles.wrap}>
      <AnimatedIcon style={[styles.titleRow, { opacity }]}>
        <Icon name="skull" size={18} color="#c084fc" />
        <Text style={styles.title}>Équipage Maudit</Text>
      </AnimatedIcon>
      <Text style={styles.text}>
        Vous avez péri, mais votre âme hante encore le navire.
      </Text>
      <Text style={styles.hint}>
        Vos actions d'outre-tombe apparaîtront ci-dessus lorsque ce sera votre tour.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: '#160a26',
    borderRadius: RADIUS.panel,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#6b21a8',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  title: {
    fontSize: 16,
    fontFamily: FONTS.title,
    color: '#c084fc',
    letterSpacing: 0.5,
  },
  text: {
    fontSize: 14,
    color: '#cbb8e8',
    marginBottom: 6,
  },
  hint: {
    fontSize: 12,
    color: '#8b6db5',
    fontStyle: 'italic',
  },
});
