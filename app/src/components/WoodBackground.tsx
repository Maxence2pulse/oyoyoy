// WoodBackground.tsx — Fond « pont de bateau » : planches de bois sombre
// verticales (joints, veinage, rivets de laiton), avec la lumière de la phase
// par-dessus (chaude le jour, froide la nuit) + vignette. Tout en SVG.

import React from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import type { Ambiance } from '../anim/ambiance';

const PLANK_TARGET = 66; // largeur de planche visée (px)

export function WoodBackground({ ambiance }: { ambiance: Ambiance }): React.JSX.Element {
  const { width: w, height: h } = useWindowDimensions();
  const isNight = ambiance.celestial === 'moon';

  const uid = React.useId().replace(/:/g, '');
  const woodId = `wood-${uid}`;
  const glowId = `glow-${uid}`;
  const vigId = `vig-${uid}`;

  const nPlanks = Math.max(4, Math.round(w / PLANK_TARGET));
  const plankW = w / nPlanks;
  const seams = Array.from({ length: nPlanks + 1 }, (_, i) => i * plankW);

  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={woodId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#3c2917" />
          <Stop offset="0.5" stopColor="#2b1c10" />
          <Stop offset="1" stopColor="#1c1209" />
        </LinearGradient>
        <RadialGradient
          id={glowId}
          cx={w * ambiance.glow.cx}
          cy={h * ambiance.glow.cy}
          rx={w * 0.8}
          ry={h * 0.45}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor={ambiance.glow.color} stopOpacity={0.9} />
          <Stop offset="1" stopColor={ambiance.glow.color} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient
          id={vigId}
          cx={w * 0.5}
          cy={h * 0.44}
          rx={w * 0.95}
          ry={h * 0.62}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0.5" stopColor="#0a0603" stopOpacity={0} />
          <Stop offset="1" stopColor="#0a0603" stopOpacity={0.8} />
        </RadialGradient>
      </Defs>

      {/* Bois de base */}
      <Rect x="0" y="0" width={w} height={h} fill={`url(#${woodId})`} />

      {/* Planches : 1 sur 2 légèrement assombrie + veinage. */}
      {Array.from({ length: nPlanks }, (_, i) => {
        const x = i * plankW;
        const g1 = x + plankW * 0.32;
        const g2 = x + plankW * 0.66;
        return (
          <React.Fragment key={i}>
            {i % 2 === 1 && <Rect x={x} y={0} width={plankW} height={h} fill="rgba(0,0,0,0.12)" />}
            {/* veines (légèrement ondulées) */}
            <Path
              d={`M${g1} 0 Q ${g1 + 5} ${h * 0.33} ${g1} ${h * 0.5} T ${g1} ${h}`}
              stroke="rgba(18,11,5,0.45)"
              strokeWidth={1}
              fill="none"
            />
            <Path
              d={`M${g2} 0 Q ${g2 - 4} ${h * 0.4} ${g2} ${h * 0.6} T ${g2} ${h}`}
              stroke="rgba(18,11,5,0.35)"
              strokeWidth={1}
              fill="none"
            />
          </React.Fragment>
        );
      })}

      {/* Joints entre planches (sillon sombre + fin reflet) */}
      {seams.map((x, i) => (
        <React.Fragment key={i}>
          <Rect x={x - 1} y={0} width={2} height={h} fill="#140c06" />
          <Rect x={x + 1} y={0} width={1} height={h} fill="rgba(196,162,76,0.08)" />
        </React.Fragment>
      ))}

      {/* Rivets de laiton en haut et en bas de chaque joint. */}
      {seams.slice(1, -1).map((x, i) => (
        <React.Fragment key={i}>
          {[42, h - 42].map((y, j) => (
            <React.Fragment key={j}>
              <Circle cx={x} cy={y} r={3.2} fill="#5b481f" />
              <Circle cx={x - 0.8} cy={y - 0.8} r={1.2} fill="#c8a24c" opacity={0.8} />
            </React.Fragment>
          ))}
        </React.Fragment>
      ))}

      {/* Lumière de la phase (chaude/froide) qui balaie le bois. */}
      <Rect x="0" y="0" width={w} height={h} fill={`url(#${glowId})`} />
      {/* Teinte d'ambiance globale (nuit = froid/sombre ; jour = chaleur). */}
      <Rect
        x="0"
        y="0"
        width={w}
        height={h}
        fill={isNight ? '#0c1426' : '#3a2a10'}
        opacity={isNight ? 0.32 : 0.14}
      />
      {/* Vignette */}
      <Rect x="0" y="0" width={w} height={h} fill={`url(#${vigId})`} />
    </Svg>
  );
}
