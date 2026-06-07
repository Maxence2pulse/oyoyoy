// DeathMark.tsx — Voile sombre + crâne qui apparaît sur une carte éliminée.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { MotiView } from 'moti';
import type { Rect } from '../CardAnchorContext';
import { Icon } from '../../components/Icon';
import { COLORS, RADIUS } from '../../theme';

interface DeathMarkProps {
  rect: Rect;
}

export function DeathMark({ rect }: DeathMarkProps): React.JSX.Element {
  const size = Math.round(Math.min(rect.width, rect.height) * 0.5);
  return (
    <View pointerEvents="none" style={[styles.anchor, rectStyle(rect)]}>
      <MotiView
        from={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ type: 'timing', duration: 320 }}
        style={styles.tint}
      />
      <MotiView
        from={{ opacity: 0, scale: 0.4, rotate: '-12deg' }}
        animate={{ opacity: 1, scale: 1, rotate: '0deg' }}
        transition={{ type: 'spring', damping: 10, stiffness: 150 }}
      >
        <Icon name="skull-crossbones" size={size} color={COLORS.dangerBright} />
      </MotiView>
    </View>
  );
}

function rectStyle(rect: Rect): object {
  return { left: rect.x, top: rect.y, width: rect.width, height: rect.height };
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(8,4,8,0.55)',
    borderRadius: RADIUS.card,
  },
});
