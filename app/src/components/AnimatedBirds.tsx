// AnimatedBirds.tsx — 2-3 mouettes stylisées (silhouette « M ») qui traversent
// le ciel en BOUCLE continue, avec un léger battement d'ailes et un bobbing.
// Couche persistante, au-dessus du ciel et sous le contenu.

import React from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { MotiView } from 'moti';
import { Easing } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

interface Bird {
  yFrac: number; // hauteur dans le ciel (fraction d'écran)
  scale: number;
  dur: number; // ms pour traverser
  delay: number;
}

const BIRDS: Bird[] = [
  { yFrac: 0.14, scale: 1, dur: 14000, delay: 0 },
  { yFrac: 0.2, scale: 0.75, dur: 18000, delay: 3000 },
  { yFrac: 0.1, scale: 0.6, dur: 22000, delay: 8000 },
];

/** Silhouette de mouette (deux arcs), pointe vers le bas. */
function Gull({ scale }: { scale: number }): React.JSX.Element {
  const W = 30 * scale;
  const H = 12 * scale;
  return (
    <Svg width={W} height={H}>
      <Path
        d={`M${2 * scale} ${8 * scale} Q ${7.5 * scale} ${1 * scale} ${15 * scale} ${7 * scale} Q ${22.5 * scale} ${1 * scale} ${28 * scale} ${8 * scale}`}
        stroke="rgba(20,30,45,0.7)"
        strokeWidth={2 * scale}
        fill="none"
        strokeLinecap="round"
      />
    </Svg>
  );
}

// Android : 2 oiseaux au lieu de 3 (perf).
const BIRDS_SHOWN = Platform.OS === 'android' ? BIRDS.slice(0, 2) : BIRDS;

export function AnimatedBirds(): React.JSX.Element {
  const { width: w, height: h } = useWindowDimensions();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {BIRDS_SHOWN.map((b, i) => (
        <MotiView
          key={i}
          from={{ translateX: -40 }}
          animate={{ translateX: w + 40 }}
          transition={{
            type: 'timing',
            duration: b.dur,
            loop: true,
            repeatReverse: false,
            easing: Easing.linear,
            delay: b.delay,
          }}
          style={{ position: 'absolute', top: h * b.yFrac }}
        >
          {/* Bobbing vertical + battement d'ailes (scaleY). */}
          <MotiView
            from={{ translateY: -4, scaleY: 1 }}
            animate={{ translateY: 4, scaleY: 0.7 }}
            transition={{ type: 'timing', duration: 900, loop: true, repeatReverse: true }}
          >
            <Gull scale={b.scale} />
          </MotiView>
        </MotiView>
      ))}
    </View>
  );
}
