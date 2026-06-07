// StatusPop.tsx — Icône d'effet qui « pop » au centre d'une carte.
//
// Générique : endormi, ensorcelé, charmé, protégé, et tout effet ciblé. Moti
// anime un scale-in + halo ; l'icône reste posée jusqu'au tap.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { MotiView } from 'moti';
import type { Rect } from '../CardAnchorContext';
import { Icon, type IconName } from '../../components/Icon';

interface StatusPopProps {
  rect: Rect;
  icon: IconName;
  tint: string;
}

export function StatusPop({ rect, icon, tint }: StatusPopProps): React.JSX.Element {
  const size = Math.round(Math.min(rect.width, rect.height) * 0.42);
  return (
    <View pointerEvents="none" style={[styles.anchor, rectStyle(rect)]}>
      <MotiView
        from={{ opacity: 0, scale: 0.3 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', damping: 11, stiffness: 160 }}
        style={[styles.disc, { borderColor: tint }]}
      >
        <Icon name={icon} size={size} color={tint} />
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
  disc: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    borderRadius: 999,
    borderWidth: 2,
    backgroundColor: 'rgba(8,14,22,0.78)',
  },
});
