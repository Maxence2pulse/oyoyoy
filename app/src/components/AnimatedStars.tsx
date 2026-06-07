// AnimatedStars.tsx — Étoiles qui scintillent (nuit). Positions fixes, opacité
// qui pulse en boucle avec un déphasage par étoile. Couche persistante.

import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { MotiView } from 'moti';
import { useWindowDimensions } from 'react-native';

// [x, y, taille] en fractions d'écran (zone haute, au-dessus de l'horizon).
const STARS: [number, number, number][] = [
  [0.1, 0.08, 2], [0.22, 0.16, 1.5], [0.34, 0.07, 2.4], [0.46, 0.13, 1.5],
  [0.58, 0.09, 2], [0.69, 0.19, 1.5], [0.8, 0.11, 2.6], [0.9, 0.2, 1.5],
  [0.15, 0.26, 1.5], [0.4, 0.24, 2], [0.74, 0.29, 1.5], [0.28, 0.34, 1.5],
  [0.86, 0.35, 2], [0.53, 0.31, 1.5], [0.64, 0.04, 1.6], [0.05, 0.18, 1.6],
];

// Android : moins d'éléments animés (perf).
const STARS_SHOWN = Platform.OS === 'android' ? STARS.slice(0, 8) : STARS;

export function AnimatedStars(): React.JSX.Element {
  const { width: w, height: h } = useWindowDimensions();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {STARS_SHOWN.map(([fx, fy, r], i) => (
        <MotiView
          key={i}
          from={{ opacity: 0.2 }}
          animate={{ opacity: 0.85 }}
          transition={{
            type: 'timing',
            duration: 1300 + (i % 5) * 320,
            loop: true,
            repeatReverse: true,
            delay: (i % 7) * 220,
          }}
          style={{
            position: 'absolute',
            left: fx * w,
            top: fy * h,
            width: r * 2,
            height: r * 2,
            borderRadius: r,
            backgroundColor: '#eaf0ff',
          }}
        />
      ))}
    </View>
  );
}
