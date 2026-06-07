// WoodPanel.tsx — Fond « planche de bois pirate » pour une tuile de joueur.
//
// PERF Android : rendu 100 % GPU (LinearGradient + Views), AUCUN SVG. Le SVG était
// re-rastérisé à chaque frame quand le coverflow transforme la carte → grosses
// saccades sur Android. Ici tout est composité par le GPU et se transforme sans
// coût. Remplit le parent (pas besoin de mesurer la taille).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

interface WoodPanelProps {
  /** Siège actif → bois un peu plus chaud/lumineux. */
  lit?: boolean;
  /** Ma propre planche → bois acajou distinct (repère « moi » à la table). */
  me?: boolean;
}

// Palettes de bois : chêne vieilli (autres joueurs) vs acajou (moi). [haut, milieu, bas]
const WOOD = {
  oak: ['#4a3119', '#35220f', '#251609'] as const,
  oakLit: ['#5a3d22', '#43290f', '#321e0c'] as const,
  mahogany: ['#6b2f1e', '#511f12', '#3a140a'] as const,
  mahoganyLit: ['#7d3a25', '#5e2616', '#451a0d'] as const,
};

function Bolt({ style }: { style: object }): React.JSX.Element {
  return (
    <View style={[styles.bolt, style]}>
      <View style={styles.boltHi} />
    </View>
  );
}

export function WoodPanel({ lit = false, me = false }: WoodPanelProps): React.JSX.Element {
  const colors = me ? (lit ? WOOD.mahoganyLit : WOOD.mahogany) : lit ? WOOD.oakLit : WOOD.oak;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Bois de base (dégradé vertical). */}
      <LinearGradient colors={colors} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />

      {/* Joints de planches (2 lignes horizontales : sillon sombre + reflet). */}
      <View style={[styles.seam, { top: '34%' }]} />
      <View style={[styles.seamHi, { top: '35%' }]} />
      <View style={[styles.seam, { top: '67%' }]} />
      <View style={[styles.seamHi, { top: '68%' }]} />

      {/* Assombrissement des bords (ombre interne : haut + bas). */}
      <LinearGradient
        colors={['rgba(10,5,2,0.35)', 'transparent', 'rgba(8,4,1,0.5)']}
        locations={[0, 0.4, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Boulons de laiton aux coins. */}
      <Bolt style={styles.tl} />
      <Bolt style={styles.tr} />
      <Bolt style={styles.bl} />
      <Bolt style={styles.br} />
    </View>
  );
}

const M = 8; // marge des boulons depuis les coins
const styles = StyleSheet.create({
  seam: {
    position: 'absolute',
    left: 2,
    right: 2,
    height: 1.5,
    backgroundColor: '#140c06',
  },
  seamHi: {
    position: 'absolute',
    left: 2,
    right: 2,
    height: 1,
    backgroundColor: 'rgba(214,180,110,0.12)',
  },
  bolt: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#6e5526',
    alignItems: 'center',
    justifyContent: 'center',
  },
  boltHi: {
    width: 2.6,
    height: 2.6,
    borderRadius: 1.3,
    backgroundColor: '#e7cd86',
    marginTop: -1,
    marginLeft: -1,
  },
  tl: { top: M, left: M },
  tr: { top: M, right: M },
  bl: { bottom: M, left: M },
  br: { bottom: M, right: M },
});
