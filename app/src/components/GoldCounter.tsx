// GoldCounter.tsx — Compteur d'or animé (icône pièce + nombre).
//
// Anime le nombre affiché par tween quand `value` change, avec un « pop »
// d'échelle. Listener nettoyé au démontage. Affiche `value/max` si `max` fourni.

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { COIN } from '../assets/cards';
import { COLORS, FONTS } from '../theme';

interface GoldCounterProps {
  value: number;
  max?: number;
  size?: number;
  textStyle?: StyleProp<TextStyle>;
}

export function GoldCounter({ value, max, size = 16, textStyle }: GoldCounterProps): React.JSX.Element {
  const tween = useRef(new Animated.Value(value)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const [display, setDisplay] = useState(value);
  const prev = useRef(value);

  useEffect(() => {
    const id = tween.addListener(({ value: v }) => setDisplay(Math.round(v)));
    return () => tween.removeListener(id);
  }, [tween]);

  useEffect(() => {
    if (prev.current === value) return;
    prev.current = value;

    const anim = Animated.parallel([
      Animated.timing(tween, { toValue: value, duration: 500, useNativeDriver: false }),
      Animated.sequence([
        Animated.spring(pop, { toValue: 1.35, useNativeDriver: true, speed: 40, bounciness: 14 }),
        Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 8 }),
      ]),
    ]);
    anim.start();
    return () => anim.stop();
  }, [value, tween, pop]);

  return (
    <Animated.View style={[styles.row, { transform: [{ scale: pop }] }]}>
      <Image source={COIN} style={{ width: size, height: size }} resizeMode="contain" />
      <View style={styles.textWrap}>
        <Text style={[styles.gold, { fontSize: size }, textStyle]}>
          {display}
          {max !== undefined ? <Text style={styles.max}>/{max}</Text> : null}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  textWrap: {
    flexDirection: 'row',
  },
  gold: {
    color: COLORS.goldBright,
    fontFamily: FONTS.bodyBold,
  },
  max: {
    color: COLORS.faint,
    fontFamily: FONTS.body,
  },
});
