// PirateTagline.tsx — Punchline pirate qui change toute seule (fondu croisé).
//
// Petites phrases rigolotes dans le thème (trahison, or, planche…). Rotation
// douce via Moti + AnimatePresence : l'ancienne sort en fondu/haut, la nouvelle
// entre par le bas. Purement décoratif.

import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AnimatePresence, MotiView } from 'moti';
import { COLORS, FONTS } from '../theme';

const PHRASES = [
  'Que le plus fourbe l’emporte.',
  'À bord, tout le monde ment. Surtout toi.',
  'L’or rend aveugle… surtout entre amis.',
  'Souris à ton voisin avant de le balancer.',
  'Mille sabords, qui finira à la planche ?',
  'Range ton rhum, sors tes mensonges.',
  'Le butin se partage mal entre pirates.',
  'Confiance zéro, trahison maximale.',
];

const INTERVAL_MS = 4200;

export function PirateTagline(): React.JSX.Element {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % PHRASES.length), INTERVAL_MS);
    return () => clearInterval(t);
  }, []);

  return (
    <View style={styles.wrap}>
      <AnimatePresence>
        <MotiView
          key={i}
          from={{ opacity: 0, translateY: 8 }}
          animate={{ opacity: 1, translateY: 0 }}
          exit={{ opacity: 0, translateY: -8 }}
          transition={{ type: 'timing', duration: 500 }}
          style={StyleSheet.absoluteFill}
        >
          <Text style={styles.text} numberOfLines={2}>
            {PHRASES[i]}
          </Text>
        </MotiView>
      </AnimatePresence>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 40,
    width: '100%',
    justifyContent: 'center',
    marginTop: 12,
  },
  text: {
    fontFamily: FONTS.body,
    fontStyle: 'italic',
    fontSize: 14,
    lineHeight: 19,
    color: COLORS.bone,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
});
