// Celestial.tsx — Soleil (jour, disque) ou LUNE EN CROISSANT (nuit), façon dessin
// animé, avec halo diffus. Ne se positionne PAS lui-même : placement + lever/
// coucher gérés par AnimatedCelestial. Rend juste le SVG dimensionné.

import React from 'react';
import Svg, { Circle, Defs, Mask, RadialGradient, Stop } from 'react-native-svg';
import type { Ambiance } from '../anim/ambiance';

export const CELESTIAL_SIZE = 150;
const R = 30;

export function Celestial({ ambiance }: { ambiance: Ambiance }): React.JSX.Element | null {
  if (ambiance.celestial === null) return null;
  const isMoon = ambiance.celestial === 'moon';
  const [inner, mid, outer] = ambiance.celestialColors;
  const uid = React.useId().replace(/:/g, '');
  const haloId = `halo-${uid}`;
  const discId = `disc-${uid}`;
  const maskId = `crescent-${uid}`;
  const S = CELESTIAL_SIZE;
  const cx = S / 2;
  const cy = S / 2;

  return (
    <Svg width={S} height={S} pointerEvents="none">
      <Defs>
        <RadialGradient id={haloId} cx={cx} cy={cy} r={S / 2} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={mid} stopOpacity={0.45} />
          <Stop offset="0.4" stopColor={mid} stopOpacity={0.18} />
          <Stop offset="1" stopColor={mid} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={discId} cx={cx - 6} cy={cy - 6} r={R} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={inner} />
          <Stop offset="0.6" stopColor={mid} />
          <Stop offset="1" stopColor={outer} />
        </RadialGradient>
        {isMoon && (
          // Croissant : pleine lune MOINS un disque décalé (la « morsure »).
          <Mask id={maskId} maskUnits="userSpaceOnUse">
            <Circle cx={cx} cy={cy} r={R} fill="#fff" />
            <Circle cx={cx + 15} cy={cy - 7} r={R - 1} fill="#000" />
          </Mask>
        )}
      </Defs>

      <Circle cx={cx} cy={cy} r={S / 2} fill={`url(#${haloId})`} />
      {isMoon ? (
        <Circle cx={cx} cy={cy} r={R} fill={`url(#${discId})`} mask={`url(#${maskId})`} />
      ) : (
        <Circle cx={cx} cy={cy} r={R} fill={`url(#${discId})`} />
      )}
    </Svg>
  );
}
