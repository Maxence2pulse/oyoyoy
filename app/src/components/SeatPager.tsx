// SeatPager.tsx — Curseur « boussole épurée » au-dessus du scroll des boards.
//
// Une succession de points (un par joueur, dans l'ordre des sièges). Chaque point
// s'allonge en pilule dorée à mesure que son board approche du CENTRE de l'écran —
// piloté EN TEMPS RÉEL par la position de scroll (SharedValue Reanimated, thread
// UI), donc le curseur suit le doigt sans latence. Deux fins repères en losange
// aux extrémités évoquent une graduation de boussole. Purement décoratif.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { COLORS } from '../theme';
import { Icon } from './Icon';

interface SeatPagerProps {
  /** Nombre de boards (joueurs). */
  count: number;
  /** Position fractionnaire (0..count) du board centré, écrite en continu. */
  pos: SharedValue<number>;
  /** Mon siège (0..count-1) → placé au CENTRE de la boussole. -1 si inconnu. */
  meIndex?: number;
  /** Siège du Gouverneur → son point est remplacé par une couronne. -1 si inconnu. */
  governorIndex?: number;
}

const DOT = 8; // diamètre d'un point au repos
const PILL = 30; // longueur du point quand son board est pile au centre

function PagerDot({
  i,
  pos,
  count,
  isMe,
}: {
  i: number;
  pos: SharedValue<number>;
  count: number;
  isMe: boolean;
}): React.JSX.Element {
  const style = useAnimatedStyle(() => {
    // Distance CIRCULAIRE entre ce point et la position courante (la boucle est
    // cyclique : le board 0 et le board n-1 sont voisins).
    const halfN = count / 2;
    let d = (((pos.value - i) % count) + count) % count; // [0, count[
    if (d > halfN) d = count - d; // → [0, count/2]
    const t = Math.max(0, 1 - d); // 1 au centre, décroît jusqu'au board voisin
    const width = DOT + (PILL - DOT) * t;
    // MON point (centre de la boussole) = TOUJOURS doré (or FRANC, pas le doré
    // pâle qui tire vers le blanc) ; il s'allonge en plus quand le carrousel est
    // calé sur moi.
    if (isMe) return { width, opacity: 1, backgroundColor: COLORS.gold };
    return {
      width,
      opacity: 0.55 + 0.45 * t,
      backgroundColor: interpolateColor(t, [0, 1], [COLORS.bone, COLORS.goldBright]),
    };
  }, [isMe]);
  return <Animated.View style={[styles.dot, style]} />;
}

/** Couronne du Gouverneur (remplace son point) ; grossit quand son board est centré. */
function GovernorDot({ i, pos, count }: { i: number; pos: SharedValue<number>; count: number }): React.JSX.Element {
  const style = useAnimatedStyle(() => {
    const halfN = count / 2;
    let d = (((pos.value - i) % count) + count) % count;
    if (d > halfN) d = count - d;
    const t = Math.max(0, 1 - d);
    return { transform: [{ scale: 1 + 0.35 * t }] };
  });
  return (
    <Animated.View style={style}>
      <Icon name="crown" size={16} color={COLORS.gold} />
    </Animated.View>
  );
}

export function SeatPager({
  count,
  pos,
  meIndex = -1,
  governorIndex = -1,
}: SeatPagerProps): React.JSX.Element | null {
  if (count <= 1) return null;

  // Ordre d'affichage : on TOURNE les sièges pour que MON siège tombe pile au
  // centre de la rangée (boussole centrée sur moi). Chaque point garde son index
  // de siège réel → la pilule s'allonge toujours sur le board centré (pos).
  const center = Math.floor(count / 2);
  const seatOfSlot = (s: number): number =>
    meIndex >= 0 ? (((meIndex - center + s) % count) + count) % count : s;

  return (
    <View style={styles.row} pointerEvents="none">
      {/* Repère losange (gauche) — graduation de boussole. */}
      <View style={styles.tick} />

      {Array.from({ length: count }, (_, s) => {
        const seat = seatOfSlot(s);
        if (seat === governorIndex) return <GovernorDot key={s} i={seat} pos={pos} count={count} />;
        return <PagerDot key={s} i={seat} pos={pos} count={count} isMe={seat === meIndex} />;
      })}

      {/* Repère losange (droite). */}
      <View style={styles.tick} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 8,
    height: DOT + 10,
    paddingHorizontal: 12,
    borderRadius: 999,
    // Léger socle sombre pour détacher le curseur du ciel clair (lisibilité).
    backgroundColor: 'rgba(7,16,23,0.32)',
  },
  dot: {
    height: DOT,
    borderRadius: DOT / 2,
  },
  tick: {
    width: 5,
    height: 5,
    marginHorizontal: 2,
    backgroundColor: COLORS.gold,
    opacity: 0.6,
    transform: [{ rotate: '45deg' }],
  },
});
