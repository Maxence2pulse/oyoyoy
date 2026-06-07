// ThinkingIndicator.tsx — Voyant « X réfléchit… » animé et soigné.
//
// Remplace le simple texte gris : une pastille au liseré laiton, fond marine
// translucide, avec une roue de gouvernail qui tourne lentement (réflexion /
// cap à trouver) et trois points qui pulsent en cascade. S'adapte à l'ambiance
// de la phase (couleur d'accent + halo). AUCUN emoji — icône vectorielle.

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MotiView } from 'moti';
import { Icon } from './Icon';
import { COLORS, FONTS, RADIUS } from '../theme';

interface ThinkingIndicatorProps {
  /** Nom du joueur/bot en train de réfléchir. */
  name: string;
  /** Couleur d'accent (halo + icône + liseré), issue de l'ambiance de la phase. */
  accent: string;
  /** Outil de test CACHÉ : tap sur la pastille (aucun indice visuel). */
  onPress?: () => void;
}

/** Trois points qui pulsent en cascade. */
function Dots({ color }: { color: string }): React.JSX.Element {
  return (
    <View style={styles.dots}>
      {[0, 1, 2].map((i) => (
        <MotiView
          key={i}
          from={{ opacity: 0.25, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{
            type: 'timing',
            duration: 460,
            loop: true,
            repeatReverse: true,
            delay: i * 180,
          }}
          style={[styles.dot, { backgroundColor: color }]}
        />
      ))}
    </View>
  );
}

export function ThinkingIndicator({
  name,
  accent,
  onPress,
}: ThinkingIndicatorProps): React.JSX.Element {
  // La pastille a TOUJOURS un fond marine sombre → texte clair en permanence
  // (indépendant de l'ambiance de la phase, dont les couleurs visent le ciel).
  // La pastille est tapable (outil de test caché) : pas de feedback visuel au
  // press (style identique pressé/non-pressé) pour ne rien trahir à l'écran.
  // Compact sur 2 lignes (nom au-dessus, « réfléchit » + points dessous) → tient
  // dans le slot étroit des actions sans déborder.
  return (
    <View style={styles.wrap}>
      <Pressable onPress={onPress} style={[styles.pill, { borderColor: accent }]}>
        <View style={styles.line}>
          {/* Gouvernail qui tourne : cap en cours de calcul. */}
          <MotiView
            from={{ rotate: '0deg' }}
            animate={{ rotate: '360deg' }}
            transition={{ type: 'timing', duration: 2600, loop: true, repeatReverse: false }}
          >
            <Icon name="ship-wheel" size={16} color={accent} />
          </MotiView>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
        </View>
        <View style={styles.line}>
          <Text style={styles.verb}>réfléchit</Text>
          <Dots color={accent} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 3,
    maxWidth: '100%',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    backgroundColor: 'rgba(8,18,26,0.55)',
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
  },
  name: {
    flexShrink: 1,
    fontFamily: FONTS.title,
    fontSize: 14,
    letterSpacing: 0.3,
    color: COLORS.parchment,
  },
  verb: {
    fontFamily: FONTS.body,
    fontSize: 12,
    fontStyle: 'italic',
    color: COLORS.bone,
    opacity: 0.85,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    marginLeft: 1,
    marginBottom: 2,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
