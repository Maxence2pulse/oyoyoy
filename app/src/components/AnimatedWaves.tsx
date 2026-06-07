// AnimatedWaves.tsx — Mer style dessin animé : bandes de vagues à crêtes
// arrondies coiffées d'écume blanche, qui DÉRIVENT en parallaxe (boucle sans
// couture). Par-dessus, de petites vagues « clapotent » par-ci par-là (écume qui
// scintille + léger bob), pour une mer vivante et cartoon.

import React from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { MotiView } from 'moti';
import { Easing } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { HORIZON_FRAC } from '../anim/sea';

interface Row {
  offset: number; // sous l'horizon
  humpW: number; // largeur d'une crête
  amp: number; // hauteur de crête
  fill: string;
  foam: string;
  dur: number; // ms pour dériver d'une période
  dir: 1 | -1; // sens de dérive
}

const DAY: Row[] = [
  { offset: 4, humpW: 64, amp: 7, fill: '#2f9fc0', foam: 'rgba(240,253,255,0.9)', dur: 5200, dir: -1 },
  { offset: 34, humpW: 84, amp: 10, fill: '#1c7a98', foam: 'rgba(224,249,255,0.7)', dur: 6600, dir: 1 },
  { offset: 76, humpW: 112, amp: 13, fill: '#0f5b76', foam: 'rgba(205,242,253,0.55)', dur: 8200, dir: -1 },
];
const NIGHT: Row[] = [
  { offset: 4, humpW: 64, amp: 7, fill: '#2a6f96', foam: 'rgba(214,233,255,0.7)', dur: 5200, dir: -1 },
  { offset: 34, humpW: 84, amp: 10, fill: '#1b5377', foam: 'rgba(186,212,250,0.55)', dur: 6600, dir: 1 },
  { offset: 76, humpW: 112, amp: 13, fill: '#103b59', foam: 'rgba(165,196,240,0.45)', dur: 8200, dir: -1 },
];

/** Bord supérieur en crêtes arrondies (∩∩∩) sur [0, totalW]. */
function crestEdge(totalW: number, baseY: number, humpW: number, amp: number): string {
  let d = `M 0 ${baseY + amp}`;
  for (let x = 0; x < totalW; x += humpW) {
    d += ` Q ${x + humpW / 2} ${baseY - amp} ${x + humpW} ${baseY + amp}`;
  }
  return d;
}

// Petites vagues d'écume éparpillées (clapotis). Positions fixes déterministes.
const SPARKLES = [
  { xf: 0.16, yf: 0.18, dur: 2600, delay: 0 },
  { xf: 0.42, yf: 0.36, dur: 3100, delay: 600 },
  { xf: 0.7, yf: 0.24, dur: 2800, delay: 300 },
  { xf: 0.28, yf: 0.6, dur: 3400, delay: 900 },
  { xf: 0.58, yf: 0.72, dur: 3000, delay: 450 },
  { xf: 0.84, yf: 0.54, dur: 2700, delay: 1200 },
  { xf: 0.1, yf: 0.82, dur: 3300, delay: 200 },
  { xf: 0.9, yf: 0.86, dur: 2900, delay: 750 },
];

function Sparkle({
  left,
  top,
  dur,
  delay,
  color,
}: {
  left: number;
  top: number;
  dur: number;
  delay: number;
  color: string;
}): React.JSX.Element {
  return (
    <MotiView
      from={{ opacity: 0.12, translateY: 2 }}
      animate={{ opacity: 0.85, translateY: -2 }}
      transition={{ type: 'timing', duration: dur, delay, loop: true, repeatReverse: true, easing: Easing.inOut(Easing.quad) }}
      style={{ position: 'absolute', left, top }}
    >
      <Svg width={22} height={12}>
        {/* Petit clapot : deux arcs « ≈ ». */}
        <Path d="M1 4 Q 6 0 11 4 Q 16 8 21 4" stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" />
        <Path d="M3 9 Q 7 6 11 9 Q 15 12 19 9" stroke={color} strokeWidth={1.6} fill="none" strokeLinecap="round" opacity={0.7} />
      </Svg>
    </MotiView>
  );
}

// Android : moins de bandes de vagues + moins de clapotis (perf).
const ANDROID = Platform.OS === 'android';

export function AnimatedWaves({ isNight }: { isNight: boolean }): React.JSX.Element {
  const { width: w, height: h } = useWindowDimensions();
  const horizon = Math.round(h * HORIZON_FRAC);
  const allRows = isNight ? NIGHT : DAY;
  const rows = ANDROID ? allRows.slice(0, 2) : allRows;
  const sparkles = ANDROID ? SPARKLES.slice(0, 3) : SPARKLES;
  const seaH = h - horizon;
  const sparkleColor = isNight ? 'rgba(196,220,255,0.85)' : 'rgba(248,255,255,0.95)';

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {rows.map((r, i) => {
        const totalW = w + r.humpW * 3; // marge pour la dérive
        const baseY = r.amp + 3;
        const H = h - (horizon + r.offset) + 20;
        const edge = crestEdge(totalW, baseY, r.humpW, r.amp);
        const fillPath = `${edge} L ${totalW} ${H} L 0 ${H} Z`;
        // Dérive d'EXACTEMENT une période (humpW) → boucle invisible.
        const from = r.dir === -1 ? 0 : -r.humpW;
        const to = r.dir === -1 ? -r.humpW : 0;
        return (
          <MotiView
            key={i}
            from={{ translateX: from }}
            animate={{ translateX: to }}
            transition={{ type: 'timing', duration: r.dur, loop: true, repeatReverse: false, easing: Easing.linear }}
            style={{ position: 'absolute', left: -r.humpW, top: horizon + r.offset, width: totalW, height: H }}
          >
            <Svg width={totalW} height={H}>
              <Path d={fillPath} fill={r.fill} />
              {/* Écume : liseré clair sur les crêtes. */}
              <Path d={edge} fill="none" stroke={r.foam} strokeWidth={3.5} strokeLinecap="round" />
            </Svg>
          </MotiView>
        );
      })}

      {/* Petites vagues qui clapotent par-ci par-là. */}
      {sparkles.map((s, i) => (
        <Sparkle
          key={i}
          left={Math.round(s.xf * (w - 24))}
          top={Math.round(horizon + 24 + s.yf * (seaH - 36))}
          dur={s.dur}
          delay={s.delay}
          color={sparkleColor}
        />
      ))}
    </View>
  );
}
