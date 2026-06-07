// IslandModal.tsx — Vue zoomée d'une Île, alignée sur CardModal (art grand,
// nom, pastille catégorie). Même présentation « flottante » que les cartes
// Personnage : pas de panneau encadré, fond assombri, ouverture/fermeture
// animées (scale + fade, ressort) avec rétention du contenu pendant la sortie.
// L'art d'île garde son ratio natif (790/1186) dans un cadre serti laiton
// identique à GameCard ; fallback texte si l'illustration manque.

import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { IslandCategory } from '@oye/content';
import { COLORS, FONTS, RADIUS, islandMeta } from '../theme';
import { islandEffect } from '../data/islandEffects';
import { islandCard } from '../assets/cards';
import { Icon } from './Icon';

const CATEGORY_LABEL: Record<IslandCategory, string> = {
  BENEFIQUE: 'Bénéfique',
  NEFASTE: 'Néfaste',
  CHAOS: 'Chaos',
  STRUCTURE: 'Structure',
  TROUVAILLE: 'Trouvaille',
};

/** Ratio natif des cartes Île découpées (plus haut que les cartes Personnage). */
const ISLAND_RATIO = 790 / 1186;

export function IslandModal({
  islandId,
  onClose,
}: {
  islandId: string | null;
  onClose: () => void;
}): React.JSX.Element {
  // Anim 0 (fermé) → 1 (ouvert), pilote scale + opacité (comme CardModal).
  const anim = useRef(new Animated.Value(0)).current;
  // Id « retenu » pendant l'animation de fermeture (sinon le contenu disparaît avant la fin).
  const [shown, setShown] = React.useState<string | null>(islandId);

  useEffect(() => {
    if (islandId !== null) {
      setShown(islandId);
      anim.setValue(0);
      const a = Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 6 });
      a.start();
      return () => a.stop();
    }
    const a = Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: true });
    a.start(({ finished }) => {
      if (finished) setShown(null);
    });
    return () => a.stop();
  }, [islandId, anim]);

  const meta = islandMeta(shown);
  const visible = islandId !== null || shown !== null;
  if (!visible || shown === null || meta === null) {
    return <Modal visible={false} transparent onRequestClose={onClose} />;
  }

  const { width: screenW, height: screenH } = Dimensions.get('window');
  // Art large mais borné : largeur ≈ 74% écran, plafonnée par la hauteur dispo.
  const artWidth = Math.min(screenW * 0.74, screenH * 0.6 * ISLAND_RATIO, 330);
  const artHeight = artWidth / ISLAND_RATIO;

  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  const art = islandCard(shown);
  const effect = islandEffect(shown);

  return (
    <Modal visible transparent statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button">
        <Animated.View style={[styles.backdropTint, { opacity: anim }]} />
        <Animated.View
          style={[styles.center, { opacity: anim, transform: [{ scale }] }]}
          pointerEvents="box-none"
        >
          <Pressable onPress={onClose} accessibilityRole="button">
            {art ? (
              // Cadre serti laiton identique à GameCard, au ratio natif de l'île.
              <View style={[styles.frame, { width: artWidth, height: artHeight }]}>
                <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
                <LinearGradient
                  colors={['rgba(255,250,235,0.16)', 'transparent']}
                  locations={[0, 0.34]}
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                />
                <View style={styles.innerLine} pointerEvents="none" />
              </View>
            ) : (
              // Fallback texte (illustration absente) : net, sur le fond assombri.
              <View style={[styles.fallback, { width: artWidth, borderColor: meta.color }]}>
                <Text style={styles.name}>{meta.name}</Text>
                <View style={[styles.rule, { backgroundColor: meta.color }]} />
                <Text style={styles.effect}>{effect ?? 'Effet inconnu.'}</Text>
              </View>
            )}
          </Pressable>

          <Text style={styles.name} numberOfLines={2}>
            {meta.name}
          </Text>

          <View style={[styles.catPill, { borderColor: meta.color }]}>
            <Icon name={meta.icon} size={14} color={meta.color} />
            <Text style={[styles.catText, { color: meta.color }]}>{CATEGORY_LABEL[meta.category]}</Text>
          </View>

          <Text style={styles.hint}>Toucher pour fermer</Text>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdropTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4,8,14,0.88)',
  },
  center: {
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 24,
  },
  frame: {
    borderRadius: RADIUS.card,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: COLORS.goldBright,
    backgroundColor: COLORS.panelDark,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.55,
    shadowRadius: 14,
    elevation: 12,
  },
  innerLine: {
    ...StyleSheet.absoluteFillObject,
    margin: 3,
    borderRadius: RADIUS.card - 4,
    borderWidth: 1,
    borderColor: 'rgba(231,205,134,0.8)',
  },
  fallback: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 24,
    paddingHorizontal: 22,
    borderRadius: RADIUS.panel,
    borderWidth: 1.5,
    backgroundColor: 'rgba(13,27,42,0.98)',
  },
  name: {
    color: COLORS.goldBright,
    fontSize: 24,
    fontFamily: FONTS.display,
    letterSpacing: 0.5,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  rule: {
    width: 80,
    height: 1,
    opacity: 0.7,
  },
  effect: {
    fontFamily: FONTS.body,
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.cream,
    textAlign: 'center',
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    backgroundColor: 'rgba(8,12,18,0.6)',
  },
  catText: {
    fontFamily: FONTS.label,
    fontSize: 12,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  hint: {
    marginTop: 4,
    fontSize: 12,
    fontFamily: FONTS.body,
    color: COLORS.muted,
  },
});
