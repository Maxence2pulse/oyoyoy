// Avatar.tsx — Pastille ronde du joueur : son selfie s'il existe, sinon un repli
// (initiale gravée). Cerclée de laiton. Réutilisée sur l'accueil, le lobby et
// les sièges en jeu (relier le visage à la personne autour de la table).

import React from 'react';
import { StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { Image } from 'expo-image';
import { COLORS, FONTS } from '../theme';

interface AvatarProps {
  uri?: string | null;
  /** Source locale (require) — ex. visage de bot. Prioritaire après `uri`. */
  source?: ImageSourcePropType | null;
  /** Diamètre (carré). Ignoré si width/height fournis. */
  size?: number;
  /** Dimensions explicites (portrait rectangulaire). */
  width?: number;
  height?: number;
  /** Rayon des coins ; défaut = cercle (min(w,h)/2). */
  radius?: number;
  /** Nom (pour l'initiale de repli). */
  name?: string;
  /** Couleur du liseré (défaut laiton). */
  ring?: string;
  /** Épaisseur du liseré. */
  ringWidth?: number;
  /** Désaturé / assombri (joueur mort). */
  faded?: boolean;
}

export function Avatar({
  uri,
  source,
  size = 48,
  width,
  height,
  radius,
  name,
  ring = COLORS.gold,
  ringWidth = 2,
  faded = false,
}: AvatarProps): React.JSX.Element {
  const w = width ?? size;
  const h = height ?? size;
  const r = radius ?? Math.min(w, h) / 2;
  const initial = (name?.trim()?.[0] ?? '?').toUpperCase();
  const imgSource = uri ? { uri } : source ?? null;
  return (
    <View
      style={[
        styles.wrap,
        { width: w, height: h, borderRadius: r, borderWidth: ringWidth, borderColor: ring },
      ]}
    >
      {imgSource ? (
        <Image source={imgSource} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      ) : (
        <Text style={[styles.initial, { fontSize: Math.min(w, h) * 0.44 }]}>{initial}</Text>
      )}
      {faded && <View style={styles.fadeTint} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.panelDark,
  },
  initial: {
    fontFamily: FONTS.display,
    color: COLORS.goldBright,
  },
  fadeTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(8,8,14,0.55)',
  },
});
