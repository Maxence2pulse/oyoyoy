// PhaseTransition.tsx — Animation plein écran au CHANGEMENT de phase.
//
// Quand la phase change, un voile teinté de l'ambiance balaie l'écran et le nom
// de la nouvelle phase apparaît en grand (zoom + fondu), puis disparaît. Purement
// visuel (pointerEvents none) → ne bloque jamais l'interaction.

import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MotiView } from 'moti';
import type { Phase } from '@oye/engine';
import { ambianceFor } from '../anim/ambiance';
import { FONTS } from '../theme';

function phaseLabel(phase: Phase): string {
  switch (phase) {
    case 'DECOUVERTE':
      return 'Découverte';
    case 'NAVIGATION':
      return 'Navigation';
    case 'NUIT':
      return 'Nuit';
    case 'PLANCHE':
      return 'La Planche';
    case 'TERMINE':
      return 'Terminée';
    default:
      return phase;
  }
}

export function PhaseTransition({ phase }: { phase: Phase }): React.JSX.Element | null {
  const prev = useRef<Phase>(phase);
  const counter = useRef(0);
  const [shown, setShown] = useState<{ phase: Phase; id: number } | null>(null);

  useEffect(() => {
    if (prev.current === phase) return;
    prev.current = phase;
    counter.current += 1;
    setShown({ phase, id: counter.current });
    const t = setTimeout(() => setShown(null), 1700);
    return () => clearTimeout(t);
  }, [phase]);

  if (shown === null) return null;
  const amb = ambianceFor(shown.phase);

  return (
    <View style={styles.overlay} pointerEvents="none">
      {/* Voile teinté qui apparaît puis s'efface. */}
      <MotiView
        key={`v${shown.id}`}
        from={{ opacity: 0 }}
        animate={{ opacity: [0, 0.42, 0.42, 0] }}
        transition={{ opacity: { type: 'timing', duration: 1700 } }}
        style={[StyleSheet.absoluteFill, { backgroundColor: amb.glow.color }]}
      />
      <MotiView
        key={`d${shown.id}`}
        from={{ opacity: 0 }}
        animate={{ opacity: [0, 0.4, 0.4, 0] }}
        transition={{ opacity: { type: 'timing', duration: 1700 } }}
        style={[StyleSheet.absoluteFill, styles.scrim]}
      />
      {/* Nom de la phase. */}
      <View style={styles.center}>
        <MotiView
          key={`t${shown.id}`}
          from={{ opacity: 0, scale: 0.82, translateY: 10 }}
          animate={{ opacity: [0, 1, 1, 0], scale: [0.82, 1, 1, 1.05], translateY: [10, 0, 0, 0] }}
          transition={{
            opacity: { type: 'timing', duration: 1700 },
            scale: { type: 'timing', duration: 1700 },
            translateY: { type: 'timing', duration: 1700 },
          }}
        >
          <Text style={[styles.title, { color: amb.titleColor }]}>{phaseLabel(shown.phase)}</Text>
        </MotiView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 70,
    elevation: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrim: {
    backgroundColor: '#040a10',
  },
  center: {
    alignItems: 'center',
  },
  title: {
    fontFamily: FONTS.display,
    fontSize: 30,
    letterSpacing: 4,
    textTransform: 'uppercase',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 16,
  },
});
