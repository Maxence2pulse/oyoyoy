// EventLog.tsx — Toasts d'événements : les 2-3 derniers, le plus récent animé.
//
// `view.log` est déjà redacted côté serveur ; on ne fait que le formuler via
// `eventText`. À chaque nouvel event, le dernier toast glisse + apparaît en
// fondu (Animated). Les entrées plus anciennes restent atténuées.

import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { eventText } from '@oye/client-core';
import type { PlayerView, PublicEvent } from '@oye/server';
import { COLORS, RADIUS } from '../theme';

interface EventLogProps {
  view: PlayerView;
  /** Nombre de toasts récents affichés. */
  max?: number;
}

export function EventLog({ view, max = 3 }: EventLogProps): React.JSX.Element | null {
  const log = view.log;
  // Derniers events, le plus récent en premier.
  const recent: PublicEvent[] = log.slice(-max).reverse();

  const anim = useRef(new Animated.Value(1)).current;
  const count = useRef(log.length);

  useEffect(() => {
    if (log.length === count.current) return;
    count.current = log.length;
    anim.setValue(0);
    const a = Animated.timing(anim, { toValue: 1, duration: 350, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [log.length, anim]);

  if (recent.length === 0) return null;

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] });

  return (
    <View style={styles.wrap} pointerEvents="none">
      {recent.map((event, i) => {
        const isLatest = i === 0;
        const body = (
          <Text
            style={[styles.text, isLatest ? styles.textLatest : styles.textOld]}
            numberOfLines={2}
          >
            {eventText(event, view)}
          </Text>
        );
        if (isLatest) {
          return (
            <Animated.View
              key={`${count.current}-${i}`}
              style={[styles.toast, styles.toastLatest, { opacity: anim, transform: [{ translateY }] }]}
            >
              {body}
            </Animated.View>
          );
        }
        return (
          <View key={`${count.current}-${i}`} style={[styles.toast, { opacity: 0.6 - i * 0.12 }]}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
    alignItems: 'center',
  },
  toast: {
    backgroundColor: 'rgba(10,19,31,0.92)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    maxWidth: '94%',
  },
  toastLatest: {
    borderColor: COLORS.borderGold,
    backgroundColor: 'rgba(20,35,58,0.96)',
  },
  text: {
    fontSize: 13,
    textAlign: 'center',
  },
  textLatest: {
    color: COLORS.parchment,
    fontWeight: '600',
  },
  textOld: {
    color: COLORS.muted,
  },
});
