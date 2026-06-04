// Glow.tsx — Halo doré pulsant pour l'élément actif (tour en cours).
//
// Rend un calque absolu derrière/autour des enfants, animé en boucle
// (opacité + échelle). Boucle arrêtée au démontage ou quand `active` repasse à
// false. N'altère pas la mise en page (position absolute).

import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { COLORS, RADIUS } from '../theme';

interface GlowProps {
  active: boolean;
  /** Rayon de bordure du halo (doit suivre l'élément enveloppé). */
  radius?: number;
  children: React.ReactNode;
}

export function Glow({ active, radius = RADIUS.card, children }: GlowProps): React.JSX.Element {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, pulse]);

  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.9] });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });

  return (
    <Animated.View style={styles.wrap}>
      {active && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.halo,
            { borderRadius: radius + 4, opacity, transform: [{ scale }] },
          ]}
        />
      )}
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
  },
  halo: {
    ...StyleSheet.absoluteFillObject,
    margin: -6,
    borderWidth: 3,
    borderColor: COLORS.goldBright,
    shadowColor: COLORS.goldBright,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 14,
    elevation: 12,
  },
});
