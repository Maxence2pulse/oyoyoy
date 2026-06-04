// EventLog.tsx — Journal des événements de la partie.
//
// Affiche view.log en utilisant `eventText(event, view)` de @oye/client-core
// pour obtenir des libellés FR. Les événements sont déjà redacted côté serveur.
// Les plus récents sont affichés en haut (log inversé).

import React, { useRef, useEffect } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { eventText } from '@oye/client-core';
import type { PlayerView } from '@oye/server';

interface EventLogProps {
  view: PlayerView;
}

export function EventLog({ view }: EventLogProps): React.JSX.Element {
  // Inverser pour montrer les plus récents en premier.
  const entrées = [...view.log].reverse();

  const listRef = useRef<FlatList>(null);

  // Faire défiler vers le haut quand un nouvel événement arrive.
  useEffect(() => {
    if (entrées.length > 0) {
      listRef.current?.scrollToIndex({ index: 0, animated: true });
    }
  }, [entrées.length]);

  if (entrées.length === 0) {
    return (
      <View style={styles.conteneur}>
        <Text style={styles.titre}>Journal</Text>
        <Text style={styles.vide}>Aucun événement pour l'instant.</Text>
      </View>
    );
  }

  return (
    <View style={styles.conteneur}>
      <Text style={styles.titre}>Journal</Text>
      <FlatList
        ref={listRef}
        data={entrées}
        keyExtractor={(_, index) => String(index)}
        style={styles.liste}
        renderItem={({ item, index }) => (
          <Text style={[styles.entrée, index === 0 && styles.entréeRécente]}>
            {eventText(item, view)}
          </Text>
        )}
        onScrollToIndexFailed={() => {
          // Ignorer silencieusement les échecs de défilement.
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: {
    backgroundColor: '#0d1117',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#2a3a5e',
  },
  titre: {
    fontSize: 13,
    fontWeight: '700',
    color: '#8899aa',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  liste: {
    maxHeight: 180,
  },
  entrée: {
    fontSize: 13,
    color: '#6b7280',
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: '#1a2a3a',
  },
  entréeRécente: {
    color: '#94a3b8',
    fontWeight: '500',
  },
  vide: {
    fontSize: 13,
    color: '#374151',
    fontStyle: 'italic',
  },
});
