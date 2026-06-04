// MyCard.tsx — Ma Carte privée : faction, personnage, hérités et mon or.
//
// Ces informations sont toujours disponibles (myFaction, myCharacter, etc.),
// car la vue n'est jamais redacted pour soi-même.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { characterName, factionName } from '@oye/client-core';
import type { PlayerView } from '@oye/server';

interface MyCardProps {
  view: PlayerView;
}

export function MyCard({ view }: MyCardProps): React.JSX.Element {
  const moi = view.players.find((p) => p.id === view.me);
  const or = moi?.gold ?? 0;
  const orMax = moi?.maxGold ?? 0;

  const héritésNoms = view.myInheritedCharacters.map((id) => characterName(id));

  return (
    <View style={styles.carte}>
      <Text style={styles.titre}>Ma Carte</Text>

      <View style={styles.ligne}>
        <Text style={styles.étiquette}>Faction</Text>
        <Text style={styles.valeur}>{factionName(view.myFaction)}</Text>
      </View>

      <View style={styles.ligne}>
        <Text style={styles.étiquette}>Personnage</Text>
        <Text style={styles.valeur}>{characterName(view.myCharacter)}</Text>
      </View>

      {héritésNoms.length > 0 && (
        <View style={styles.ligne}>
          <Text style={styles.étiquette}>Hérités</Text>
          <Text style={styles.valeur}>{héritésNoms.join(', ')}</Text>
        </View>
      )}

      <View style={styles.ligne}>
        <Text style={styles.étiquette}>Or</Text>
        <Text style={[styles.valeur, styles.or]}>
          {or} / {orMax}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  carte: {
    backgroundColor: '#0f3460',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1a4a80',
  },
  titre: {
    fontSize: 14,
    fontWeight: '700',
    color: '#f4d03f',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 10,
  },
  ligne: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  étiquette: {
    fontSize: 13,
    color: '#8899aa',
  },
  valeur: {
    fontSize: 13,
    color: '#e2e8f0',
    fontWeight: '500',
    flexShrink: 1,
    textAlign: 'right',
    maxWidth: '60%',
  },
  or: {
    color: '#f4d03f',
    fontWeight: '700',
  },
});
