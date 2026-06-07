// AnimatedCelestial.tsx — Astre animé (soleil/lune) avec lever & coucher.
//
// Couche persistante : à chaque changement d'astre (jour↔nuit), AnimatePresence
// fait SORTIR l'ancien et ENTRER le nouveau EN MÊME TEMPS, ce qui donne la
// cinématique voulue : le soleil glisse vers la droite et descend (coucher) en
// fondu, tandis que la lune arrive de la gauche en fondu (lever). Purement
// décoratif (pointerEvents none), rendu dans le fond derrière l'en-tête.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnimatePresence, MotiView } from 'moti';
import type { Ambiance } from '../anim/ambiance';
import { Celestial } from './Celestial';

const DURATION = 1400;

// Position de repos + trajectoires d'entrée/sortie par astre.
// translateX > 0 = vers la droite ; translateY > 0 = vers le bas.
const SUN = {
  rest: { top: -34, right: -18, left: undefined as number | undefined },
  from: { translateX: -40, translateY: 44, opacity: 0 }, // se lève : monte depuis le bas-gauche
  exit: { translateX: 70, translateY: 60, opacity: 0 }, // se couche : glisse bas-droite
};
const MOON = {
  rest: { top: -22, left: -12, right: undefined as number | undefined },
  from: { translateX: -80, translateY: 8, opacity: 0 }, // arrive de la gauche
  exit: { translateX: -60, translateY: -6, opacity: 0 }, // repart vers la gauche
};

export function AnimatedCelestial({ ambiance }: { ambiance: Ambiance }): React.JSX.Element {
  const type = ambiance.celestial; // 'sun' | 'moon' | null
  const cfg = type === 'moon' ? MOON : SUN;
  // Le fond passe SOUS la barre de statut : on décale l'astre du safe-area top
  // pour qu'il s'installe sous l'encoche/batterie (au repos).
  const insets = useSafeAreaInsets();
  const restTop = (cfg.rest.top ?? 0) + insets.top;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <AnimatePresence>
        {type !== null && (
          <MotiView
            key={type}
            from={cfg.from}
            animate={{ translateX: 0, translateY: 0, opacity: 1 }}
            exit={cfg.exit}
            transition={{ type: 'timing', duration: DURATION }}
            style={[
              styles.anchor,
              { top: restTop, left: cfg.rest.left, right: cfg.rest.right },
            ]}
          >
            {/* Flottement doux continu (indépendant du lever/coucher). */}
            <MotiView
              from={{ translateY: -5 }}
              animate={{ translateY: 5 }}
              transition={{ type: 'timing', duration: 4000, loop: true, repeatReverse: true }}
            >
              <Celestial ambiance={ambiance} />
            </MotiView>
          </MotiView>
        )}
      </AnimatePresence>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
  },
});
