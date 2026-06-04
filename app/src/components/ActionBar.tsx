// ActionBar.tsx — Boutons d'action légaux (uniquement si c'est mon tour).
//
// Utilise `actionButtons(view)` de @oye/client-core pour obtenir la liste des
// actions avec leurs libellés FR. Chaque bouton envoie l'action correspondante.
// Un ScrollView horizontal permet de gérer les grandes listes d'actions.

import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { actionButtons, isMyTurn } from '@oye/client-core';
import type { ClientMessage } from '@oye/client-core';
import type { PlayerView } from '@oye/server';

interface ActionBarProps {
  view: PlayerView;
  send: (msg: ClientMessage) => void;
}

export function ActionBar({ view, send }: ActionBarProps): React.JSX.Element | null {
  if (!isMyTurn(view)) {
    return null;
  }

  const boutons = actionButtons(view);

  if (boutons.length === 0) {
    return null;
  }

  return (
    <View style={styles.conteneur}>
      <Text style={styles.titre}>Vos actions</Text>
      <ScrollView
        style={styles.défilement}
        contentContainerStyle={styles.contenuDéfilement}
        showsVerticalScrollIndicator={true}
      >
        {boutons.map((btn, index) => (
          <Pressable
            key={index}
            style={({ pressed }) => [styles.bouton, pressed && styles.boutonAppuyé]}
            onPress={() => send({ type: 'action', action: btn.action })}
            accessibilityRole="button"
            accessibilityLabel={btn.label}
          >
            <Text style={styles.texteBouton}>{btn.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: {
    backgroundColor: '#0f3460',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#f4d03f',
  },
  titre: {
    fontSize: 13,
    fontWeight: '700',
    color: '#f4d03f',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  défilement: {
    maxHeight: 220,
  },
  contenuDéfilement: {
    gap: 6,
  },
  bouton: {
    backgroundColor: '#1a4a80',
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#2a5a90',
  },
  boutonAppuyé: {
    backgroundColor: '#2a6aaa',
  },
  texteBouton: {
    fontSize: 14,
    color: '#e2e8f0',
    fontWeight: '500',
  },
});
