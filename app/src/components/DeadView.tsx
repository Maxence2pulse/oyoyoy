// DeadView.tsx — Vue « Équipage Maudit » pour les joueurs morts.
//
// Affichée uniquement si le joueur local est mort (seats(view).isMe.alive === false).
// Les actions EQUIPAGE_* apparaissent dans ActionBar quand c'est leur tour.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { seats } from '@oye/client-core';
import type { PlayerView } from '@oye/server';

interface DeadViewProps {
  view: PlayerView;
}

export function DeadView({ view }: DeadViewProps): React.JSX.Element | null {
  const monSiège = seats(view).find((s) => s.isMe);

  // Afficher uniquement si je suis mort.
  if (!monSiège || monSiège.alive) {
    return null;
  }

  return (
    <View style={styles.conteneur}>
      <Text style={styles.titre}>☠ Équipage Maudit</Text>
      <Text style={styles.texte}>
        Vous êtes mort(e), mais votre âme erre sur le navire.
      </Text>
      <Text style={styles.conseil}>
        Si vous avez des actions d'Équipage Maudit disponibles, elles apparaissent
        dans le panneau d'actions ci-dessous lorsque c'est votre tour.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: {
    backgroundColor: '#1a0a2e',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#6b21a8',
  },
  titre: {
    fontSize: 16,
    fontWeight: '700',
    color: '#c084fc',
    marginBottom: 8,
  },
  texte: {
    fontSize: 14,
    color: '#a78bfa',
    marginBottom: 6,
  },
  conseil: {
    fontSize: 12,
    color: '#7c3aed',
    fontStyle: 'italic',
  },
});
