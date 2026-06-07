// Logo.tsx — Emblème de « Hoy, hoy, hoy ! » : un doublon d'or (médaillon à bord
// cranté façon pièce) frappé d'une tête de mort aux sabres croisés. Tout en
// vectoriel (react-native-svg + icône) → net à toute taille. AUCUN emoji.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, RadialGradient, LinearGradient, Stop } from 'react-native-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../theme';

export function Logo({ size = 112 }: { size?: number }): React.JSX.Element {
  const S = size;
  const c = S / 2;
  const rOuter = c - 2; // anneau extérieur
  const rField = c - 11; // disque intérieur (champ frappé)
  const uid = React.useId().replace(/:/g, '');
  const ring = `ring-${uid}`;
  const field = `field-${uid}`;

  // Bord cranté (reeding) : petits traits réguliers entre les deux anneaux.
  const TICKS = 48;
  const rTickIn = c - 9;
  const rTickOut = c - 3.5;
  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const a = (i / TICKS) * Math.PI * 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    return {
      x1: c + cos * rTickIn,
      y1: c + sin * rTickIn,
      x2: c + cos * rTickOut,
      y2: c + sin * rTickOut,
    };
  });

  return (
    <View style={[styles.wrap, { width: S, height: S }]}>
      <Svg width={S} height={S}>
        <Defs>
          <LinearGradient id={ring} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#f3e0a6" />
            <Stop offset="0.5" stopColor={COLORS.gold} />
            <Stop offset="1" stopColor="#7a601f" />
          </LinearGradient>
          <RadialGradient id={field} cx={c} cy={c * 0.82} r={rField} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#16303d" />
            <Stop offset="1" stopColor="#0a151d" />
          </RadialGradient>
        </Defs>

        {/* Champ intérieur frappé. */}
        <Circle cx={c} cy={c} r={rField} fill={`url(#${field})`} />
        {/* Anneau extérieur épais (or). */}
        <Circle cx={c} cy={c} r={rOuter} fill="none" stroke={`url(#${ring})`} strokeWidth={3} />
        {/* Bord cranté. */}
        {ticks.map((t, i) => (
          <Line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke={COLORS.goldDim} strokeWidth={1} opacity={0.55} />
        ))}
        {/* Filet doré intérieur (cercle fin). */}
        <Circle cx={c} cy={c} r={rField - 1} fill="none" stroke={COLORS.goldBright} strokeWidth={0.8} opacity={0.4} />
      </Svg>

      {/* Tête de mort aux sabres croisés, gravée au centre. */}
      <View style={styles.center} pointerEvents="none">
        <MaterialCommunityIcons name="skull-crossbones" size={Math.round(S * 0.5)} color={COLORS.goldBright} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 14,
  },
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
