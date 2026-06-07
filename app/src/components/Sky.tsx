// Sky.tsx — Couche STATIQUE, style illustré : CIEL net en haut, MER nette en bas,
// horizon FRANC entre les deux, + halo (soleil/lune) et un voilier lointain.
// Les éléments animés (vagues cartoon, oiseaux, étoiles, astre) sont à part.

import React from 'react';
import { HORIZON_FRAC } from '../anim/sea';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { Ambiance } from '../anim/ambiance';

export function Sky({ ambiance }: { ambiance: Ambiance }): React.JSX.Element {
  const { width: w, height: h } = useWindowDimensions();
  const isNight = ambiance.celestial === 'moon';
  const horizon = Math.round(h * HORIZON_FRAC);

  const uid = React.useId().replace(/:/g, '');
  const skyId = `sky-${uid}`;
  const seaId = `sea-${uid}`;
  const glowId = `glow-${uid}`;
  const vigId = `vig-${uid}`;

  // Palettes nettes (ciel clair vs mer franche), jour / nuit.
  const sky = isNight ? ['#0c1832', '#1c365e'] : ['#3f6f93', '#86b9d6'];
  const sea = isNight ? ['#1a4a6e', '#06131f'] : ['#1f86a6', '#0a2a3a'];
  // Petite île classique au loin (sable + palmier), teintée jour / nuit.
  const islandX = w * 0.76;
  const sand = isNight ? '#4a5a52' : '#d8c089';
  const trunk = isNight ? '#33403a' : '#86603a';
  const frond = isNight ? '#2c4a44' : '#3f9158';

  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={sky[0]} />
          <Stop offset="1" stopColor={sky[1]} />
        </LinearGradient>
        <LinearGradient id={seaId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={sea[0]} />
          <Stop offset="1" stopColor={sea[1]} />
        </LinearGradient>
        <RadialGradient
          id={glowId}
          cx={w * ambiance.glow.cx}
          cy={h * ambiance.glow.cy}
          rx={w * 0.7}
          ry={h * 0.32}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor={ambiance.glow.color} stopOpacity={0.9} />
          <Stop offset="1" stopColor={ambiance.glow.color} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient
          id={vigId}
          cx={w * 0.5}
          cy={h * 0.5}
          rx={w * 0.95}
          ry={h * 0.62}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0.6" stopColor="#03080c" stopOpacity={0} />
          <Stop offset="1" stopColor="#03080c" stopOpacity={0.6} />
        </RadialGradient>
      </Defs>

      {/* CIEL (haut) */}
      <Rect x="0" y="0" width={w} height={horizon} fill={`url(#${skyId})`} />
      <Rect x="0" y="0" width={w} height={horizon} fill={`url(#${glowId})`} />

      {/* Île classique posée sur l'horizon : monticule de sable + palmier. */}
      <G x={islandX} y={horizon} opacity={0.95}>
        {/* Monticule de sable. */}
        <Path d="M-30 0 Q -16 -16 0 -16 Q 16 -16 30 0 Z" fill={sand} />
        {/* Tronc du palmier (légèrement courbé). */}
        <Path d="M3 -13 Q -3 -26 6 -38" stroke={trunk} strokeWidth={3.4} fill="none" strokeLinecap="round" />
        {/* Palmes (cartoon, traits arrondis). */}
        <Path
          d="M6 -38 Q -8 -44 -20 -39 M6 -38 Q 20 -45 30 -40 M6 -38 Q -6 -50 -15 -52 M6 -38 Q 18 -51 26 -52 M6 -38 Q 4 -54 8 -56"
          stroke={frond}
          strokeWidth={3.4}
          fill="none"
          strokeLinecap="round"
        />
        {/* Petite noix de coco. */}
        <Path d="M4 -36 a2 2 0 1 0 0.1 0 Z" fill={trunk} />
      </G>

      {/* MER (bas) — le simple changement de couleur ciel↔mer suffit comme horizon
          (pas de trait : le créateur le trouvait trop marqué). */}
      <Rect x="0" y={horizon} width={w} height={h - horizon} fill={`url(#${seaId})`} />

      {/* Vignette */}
      <Rect x="0" y="0" width={w} height={h} fill={`url(#${vigId})`} />
    </Svg>
  );
}
