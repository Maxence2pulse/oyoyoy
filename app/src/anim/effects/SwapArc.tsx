// SwapArc.tsx — Deux jetons « échange » qui se croisent entre deux cartes.
//
// Rendu en plein écran (coordonnées absolues). Chaque jeton part du centre d'une
// carte et rejoint l'autre, en suivant un léger arc (keyframes Moti).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { MotiView } from 'moti';
import type { Rect } from '../CardAnchorContext';
import { Icon } from '../../components/Icon';
import { COLORS } from '../../theme';

interface SwapArcProps {
  rectA: Rect;
  rectB: Rect;
  tint?: string;
}

const TOKEN = 30;

function center(r: Rect): { x: number; y: number } {
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

export function SwapArc({ rectA, rectB, tint = COLORS.gold }: SwapArcProps): React.JSX.Element {
  const a = center(rectA);
  const b = center(rectB);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lift = Math.max(40, Math.abs(dx) * 0.25);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Jeton A → B (arc vers le haut) */}
      <MotiView
        from={{ opacity: 0, translateX: 0, translateY: 0, scale: 0.7 }}
        animate={{ opacity: [0, 1, 1, 0.9], translateX: [0, dx], translateY: [0, -lift, dy], scale: 1 }}
        transition={{ type: 'timing', duration: 720 }}
        style={[styles.token, { left: a.x - TOKEN / 2, top: a.y - TOKEN / 2, borderColor: tint }]}
      >
        <Icon name="swap-horizontal" size={18} color={tint} />
      </MotiView>

      {/* Jeton B → A (arc vers le bas) */}
      <MotiView
        from={{ opacity: 0, translateX: 0, translateY: 0, scale: 0.7 }}
        animate={{ opacity: [0, 1, 1, 0.9], translateX: [0, -dx], translateY: [0, lift, -dy], scale: 1 }}
        transition={{ type: 'timing', duration: 720 }}
        style={[styles.token, { left: b.x - TOKEN / 2, top: b.y - TOKEN / 2, borderColor: tint }]}
      >
        <Icon name="swap-horizontal" size={18} color={tint} />
      </MotiView>
    </View>
  );
}

const styles = StyleSheet.create({
  token: {
    position: 'absolute',
    width: TOKEN,
    height: TOKEN,
    borderRadius: TOKEN / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    backgroundColor: 'rgba(8,14,22,0.85)',
  },
});
