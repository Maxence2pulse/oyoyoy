// CardModal.tsx — Vue zoomée d'une carte (art grand, nom, faction si connue).
//
// Ouverture/fermeture animées (scale + fade, ressort) via Animated natif.
// Rendu dans un Modal transparent ; tap sur le fond ou la carte ferme.
// Défensif : ne crash jamais si character/name absents (fallback "?").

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
import type { CharacterId, Faction } from '@oye/content';
import { characterCard } from '../assets/cards';
import { COLORS, FACTION_COLORS, FONTS, RADIUS } from '../theme';
import { GameCard } from './GameCard';

/** Donnée minimale d'une carte zoomée. faction null = inconnue (ne pas afficher). */
export interface ZoomedCard {
  character: CharacterId | null;
  faction: Faction | null;
  /** Nom de personnage déjà résolu (FR) ; fallback "?" si null. */
  name: string | null;
  /** Nom de faction déjà résolu (FR) ; affiché seulement si faction connue. */
  factionLabel?: string | null;
}

interface CardModalProps {
  /** Carte à afficher, ou null pour fermer/masquer. */
  card: ZoomedCard | null;
  onClose: () => void;
}

export function CardModal({ card, onClose }: CardModalProps): React.JSX.Element {
  // Anim 0 (fermé) → 1 (ouvert). Pilote scale + opacité.
  const anim = useRef(new Animated.Value(0)).current;
  // Carte « retenue » pendant l'animation de fermeture (sinon contenu disparaît avant la fin).
  const [shown, setShown] = React.useState<ZoomedCard | null>(card);

  useEffect(() => {
    if (card !== null) {
      // Ouverture : on affiche puis on anime vers 1.
      setShown(card);
      anim.setValue(0);
      const a = Animated.spring(anim, {
        toValue: 1,
        useNativeDriver: true,
        speed: 14,
        bounciness: 6,
      });
      a.start();
      return () => a.stop();
    }
    // Fermeture : anime vers 0 puis démonte le contenu.
    const a = Animated.timing(anim, {
      toValue: 0,
      duration: 180,
      useNativeDriver: true,
    });
    a.start(({ finished }) => {
      if (finished) setShown(null);
    });
    return () => a.stop();
  }, [card, anim]);

  const visible = card !== null || shown !== null;
  if (!visible || shown === null) {
    // Rien à rendre : Modal fermé.
    return <Modal visible={false} transparent onRequestClose={onClose} />;
  }

  const { width: screenW, height: screenH } = Dimensions.get('window');
  // Carte large mais bornée à l'écran (≈ 70% largeur, plafonnée par la hauteur).
  const cardWidth = Math.min(screenW * 0.7, screenH * 0.5 * 0.715, 320);

  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  const factionColor =
    shown.faction !== null ? FACTION_COLORS[shown.faction] ?? COLORS.gold : COLORS.gold;
  const showFaction = shown.faction !== null && (shown.factionLabel ?? '') !== '';

  return (
    <Modal visible transparent statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button">
        <Animated.View style={[styles.backdropTint, { opacity: anim }]} />
        {/* Pressable interne pour éviter que le tap sur la carte ne se propage,
            mais on ferme aussi au tap sur la carte (UX simple). */}
        <Animated.View
          style={[styles.center, { opacity: anim, transform: [{ scale }] }]}
          pointerEvents="box-none"
        >
          <Pressable onPress={onClose} accessibilityRole="button">
            <GameCard source={characterCard(shown.character)} width={cardWidth} highlighted />
          </Pressable>

          <Text style={styles.name} numberOfLines={2}>
            {shown.name ?? '?'}
          </Text>

          {showFaction && (
            <View style={[styles.factionPill, { backgroundColor: factionColor }]}>
              <Text style={styles.factionText} numberOfLines={1}>
                {shown.factionLabel}
              </Text>
            </View>
          )}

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
  factionPill: {
    paddingHorizontal: 20,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: 'rgba(245,230,200,0.4)',
  },
  factionText: {
    fontSize: 16,
    fontFamily: FONTS.title,
    color: COLORS.parchment,
  },
  hint: {
    marginTop: 4,
    fontSize: 12,
    fontFamily: FONTS.body,
    color: COLORS.muted,
  },
});
