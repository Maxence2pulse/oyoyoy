// MuteButton.tsx — Bouton flottant pour couper/rétablir le son (toujours visible).
//
// Rendu en overlay (App.tsx) au-dessus de tous les écrans. Se positionne LUI-MÊME
// juste sous la barre de statut (safe-area insets) pour ne jamais chevaucher
// l'horloge/encoche. Pastille discrète au liseré laiton ; l'icône bascule
// volume-high / volume-off. AUCUN emoji — icône vectorielle.

import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, RADIUS } from '../theme';
import { Icon } from './Icon';
import { toggleMute, useMuted } from '../audio/muteStore';

export function MuteButton(): React.JSX.Element {
  const muted = useMuted();
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={toggleMute}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={muted ? 'Rétablir le son' : 'Couper le son'}
      style={({ pressed }) => [
        styles.btn,
        { top: insets.top + 8, left: insets.left + 14 },
        pressed && styles.pressed,
      ]}
    >
      <Icon
        name={muted ? 'volume-off' : 'volume-high'}
        size={18}
        color={muted ? COLORS.muted : COLORS.goldBright}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    position: 'absolute',
    zIndex: 90,
    elevation: 90,
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(138,111,48,0.6)',
    backgroundColor: 'rgba(8,18,26,0.62)',
  },
  pressed: {
    opacity: 0.6,
  },
});
