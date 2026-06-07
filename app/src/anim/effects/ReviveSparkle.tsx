// ReviveSparkle.tsx — Étincelle + anneau doré sur une carte ressuscitée.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { MotiView } from 'moti';
import type { Rect } from '../CardAnchorContext';
import { Icon } from '../../components/Icon';
import { COLORS, RADIUS } from '../../theme';

interface ReviveSparkleProps {
  rect: Rect;
}

export function ReviveSparkle({ rect }: ReviveSparkleProps): React.JSX.Element {
  const size = Math.round(Math.min(rect.width, rect.height) * 0.46);
  return (
    <View pointerEvents="none" style={[styles.anchor, rectStyle(rect)]}>
      <MotiView
        from={{ opacity: 0.9, scale: 0.6 }}
        animate={{ opacity: 0, scale: 1.25 }}
        transition={{ type: 'timing', duration: 700 }}
        style={styles.ring}
      />
      <MotiView
        from={{ opacity: 0, scale: 0.3, rotate: '-40deg' }}
        animate={{ opacity: 1, scale: 1, rotate: '0deg' }}
        transition={{ type: 'spring', damping: 9, stiffness: 140 }}
      >
        <Icon name="star-four-points" size={size} color={COLORS.goldBright} />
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
  ring: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: RADIUS.card,
    borderWidth: 3,
    borderColor: COLORS.goldBright,
  },
});
