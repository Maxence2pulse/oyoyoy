// VotePanel.tsx — Panneau de vote (Planche) avec le décompte des voix.
//
// Affiche le panneau uniquement lorsque `votePanel(view)` renvoie un objet
// non-null (i.e., une Planche est en cours). Les actions de vote elles-mêmes
// (VOTE_DECLARE / VOTE_TARGET) passent par ActionBar.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { votePanel } from '@oye/client-core';
import type { PlayerView } from '@oye/server';

interface VotePanelProps {
  view: PlayerView;
}

export function VotePanel({ view }: VotePanelProps): React.JSX.Element | null {
  const panneau = votePanel(view);
  if (panneau === null) {
    return null;
  }

  return (
    <View style={styles.conteneur}>
      <Text style={styles.titre}>⚓ La Planche</Text>
      <Text style={styles.coût}>Coût du vote : {panneau.cost} or</Text>

      {panneau.tally.length === 0 ? (
        <Text style={styles.aucunVote}>Aucun vote déclaré pour l'instant.</Text>
      ) : (
        <View style={styles.décompte}>
          <Text style={styles.titreDécompte}>Décompte :</Text>
          {panneau.tally.map((ligne, index) => (
            <View key={index} style={styles.ligneDécompte}>
              <Text style={styles.nomCible}>{ligne.name}</Text>
              <Text style={styles.voix}>{ligne.votes} voix</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: {
    backgroundColor: '#2d1b00',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#92400e',
  },
  titre: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fbbf24',
    marginBottom: 6,
  },
  coût: {
    fontSize: 13,
    color: '#fcd34d',
    marginBottom: 8,
  },
  aucunVote: {
    fontSize: 13,
    color: '#9ca3af',
    fontStyle: 'italic',
  },
  décompte: {
    gap: 4,
  },
  titreDécompte: {
    fontSize: 12,
    color: '#d97706',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  ligneDécompte: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#3d2b10',
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  nomCible: {
    fontSize: 14,
    color: '#e2e8f0',
  },
  voix: {
    fontSize: 14,
    color: '#fbbf24',
    fontWeight: '600',
  },
});
