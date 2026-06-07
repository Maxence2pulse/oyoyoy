// GoldFly.tsx — Pièces qui montent (+N or / −N or) au-dessus d'une carte.
//
// Positionné en coordonnées écran (rect issu de measureInWindow). Moti anime
// l'entrée puis l'effet reste posé jusqu'au tap suivant.

import React from 'react';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { MotiView } from 'moti';
import type { Rect } from '../CardAnchorContext';
import { COIN } from '../../assets/cards';
import { FONTS } from '../../theme';

interface GoldFlyProps {
  rect: Rect;
  delta: number;
  tint: string;
}

export function GoldFly({ rect, delta, tint }: GoldFlyProps): React.JSX.Element {
  const gain = delta >= 0;
  const signe = gain ? '+' : '−';
  return (
    <View pointerEvents="none" style={[styles.anchor, rectStyle(rect)]}>
      <MotiView
        from={{ opacity: 0, translateY: 14, scale: 0.6 }}
        animate={{ opacity: 1, translateY: -rect.height * 0.34, scale: 1 }}
        transition={{ type: 'spring', damping: 13, stiffness: 180 }}
        style={styles.row}
      >
        <Text style={[styles.delta, { color: tint }]}>
          {signe}
          {Math.abs(delta)}
        </Text>
        <Image source={COIN} style={styles.coin} contentFit="contain" />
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  delta: {
    fontFamily: FONTS.display,
    fontSize: 40,
    letterSpacing: 1,
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  coin: {
    width: 34,
    height: 34,
  },
});
