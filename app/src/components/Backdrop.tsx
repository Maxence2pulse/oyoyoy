// Backdrop.tsx — Fond plein écran « mer » ANIMÉ, ambiance selon la phase. Rendu
// DERRIÈRE le contenu (y compris sous l'encoche). Couches :
//  - Sky (cross-fade par phase) : ciel + halo + mer de base + voilier + vignette ;
//  - AnimatedWaves : vagues qui ondulent (persistant) ;
//  - AnimatedStars : étoiles scintillantes (nuit) ;
//  - AnimatedCelestial : soleil/lune qui flotte + lever/coucher au changement.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AnimatePresence, MotiView } from 'moti';
import type { Phase } from '@oye/engine';
import { ambianceFor } from '../anim/ambiance';
import { Sky } from './Sky';
import { AnimatedWaves } from './AnimatedWaves';
import { AnimatedStars } from './AnimatedStars';
import { AnimatedBirds } from './AnimatedBirds';
import { AnimatedCelestial } from './AnimatedCelestial';
import { COLORS } from '../theme';

const FADE = 1200;

export function Backdrop({ phase }: { phase: Phase | null }): React.JSX.Element {
  const key = phase ?? 'DECOUVERTE';
  const ambiance = ambianceFor(phase ?? 'DECOUVERTE');
  const isNight = ambiance.celestial === 'moon';

  return (
    <View style={styles.base} pointerEvents="none">
      {/* Ciel : cross-fade — l'ancien reste pendant que le nouveau monte en fondu. */}
      <AnimatePresence>
        <MotiView
          key={key}
          from={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ type: 'timing', duration: FADE }}
          style={StyleSheet.absoluteFill}
        >
          <Sky ambiance={ambiance} />
        </MotiView>
      </AnimatePresence>

      {/* Ciel : étoiles (nuit), astre flottant, oiseaux qui traversent. */}
      {isNight && <AnimatedStars />}
      <AnimatedCelestial ambiance={ambiance} />
      <AnimatedBirds />

      {/* Vagues cartoon par-dessus la mer de base. */}
      <AnimatedWaves isNight={isNight} />
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.bgTop,
  },
});
