// GameCard.tsx — Carte illustrée réutilisable (recto / verso) avec animations.
//
// - Entrée : fondu + léger zoom au montage.
// - Flip : quand `source` change (ex. révélation null→perso, mort), rotation Y
//   0→180° avec bascule du recto/verso à mi-course.
// Tout est en `Animated` natif, nettoyé au démontage, défensif (jamais de crash).

import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Image } from 'expo-image';
import { CARD_BACK } from '../assets/cards';
import { CARD_RATIO, COLORS, RADIUS } from '../theme';

interface GameCardProps {
  /** Illustration recto (face visible). */
  source: ImageSourcePropType;
  /** Largeur de la carte ; la hauteur est dérivée du ratio. */
  width: number;
  /** Style de bordure : actif (or vif) ou normal. */
  highlighted?: boolean;
  /** Désaturé / assombri (mort). */
  faded?: boolean;
  style?: object;
}

/**
 * Compare deux sources d'image. Les `require` renvoient des numbers ; les objets
 * `{ uri }` sont comparés par référence. Sert à détecter une révélation.
 */
function sameSource(a: ImageSourcePropType, b: ImageSourcePropType): boolean {
  return a === b;
}

export function GameCard({
  source,
  width,
  highlighted = false,
  faded = false,
  style,
}: GameCardProps): React.JSX.Element {
  const height = width / CARD_RATIO;

  // Entrée (montage).
  const enter = useRef(new Animated.Value(0)).current;
  // Flip (0 → 1 sur un changement de source).
  const flip = useRef(new Animated.Value(0)).current;

  // Source réellement affichée au recto : on ne la met à jour qu'à mi-flip.
  const [shownSource, setShownSource] = React.useState<ImageSourcePropType>(source);
  const prevSource = useRef<ImageSourcePropType>(source);

  // Animation d'entrée une seule fois.
  useEffect(() => {
    const anim = Animated.timing(enter, {
      toValue: 1,
      duration: 320,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [enter]);

  // Flip quand la source change.
  useEffect(() => {
    if (sameSource(prevSource.current, source)) return;
    prevSource.current = source;

    flip.setValue(0);
    let mid = false;
    const id = flip.addListener(({ value }) => {
      // À mi-parcours, on échange l'illustration (le dos masque la transition).
      if (!mid && value >= 0.5) {
        mid = true;
        setShownSource(source);
      }
    });
    const anim = Animated.timing(flip, {
      toValue: 1,
      duration: 480,
      useNativeDriver: true,
    });
    anim.start();
    return () => {
      flip.removeListener(id);
      anim.stop();
    };
  }, [source, flip]);

  const rotateY = flip.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });
  // On contre-tourne le contenu pour qu'il ne soit jamais affiché en miroir.
  const counterRotate = flip.interpolate({
    inputRange: [0, 0.5, 0.5, 1],
    outputRange: ['0deg', '0deg', '180deg', '180deg'],
  });

  const enterScale = enter.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });

  return (
    <Animated.View
      style={[
        { width, height, opacity: enter, transform: [{ scale: enterScale }, { rotateY }] },
        style,
      ]}
    >
      <Animated.View
        style={[
          styles.frame,
          { width, height, transform: [{ rotateY: counterRotate }] },
          highlighted && styles.frameHighlighted,
        ]}
      >
        <Image
          source={shownSource ?? CARD_BACK}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
        />
        {faded && <View style={styles.deathTint} pointerEvents="none" />}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: RADIUS.card,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: COLORS.borderGold,
    backgroundColor: COLORS.panelDark,
    backfaceVisibility: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 8,
  },
  frameHighlighted: {
    borderColor: COLORS.goldBright,
  },
  deathTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10,12,20,0.62)',
  },
});
