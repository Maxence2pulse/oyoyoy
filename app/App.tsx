// App.tsx — Composant racine de l'application Oye, oye, oye !
//
// Pour un téléphone physique, remplacer DEFAULT_SERVER_URL par l'adresse IP LAN
// de la machine qui fait tourner le serveur Colyseus :
//   ex. 'ws://192.168.1.42:2567'
//
// En local (simulateur iOS/Android sur la même machine) : 'ws://localhost:2567'

import React from 'react';
import { SafeAreaView, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useGame } from './src/net/useGame';
import { LobbyScreen } from './src/screens/LobbyScreen';
import { GameScreen } from './src/screens/GameScreen';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/**
 * URL WebSocket du serveur Colyseus.
 * Sur téléphone physique, utiliser l'IP LAN de la machine host :
 *   'ws://192.168.x.x:2567'
 */
const DEFAULT_SERVER_URL = 'ws://localhost:2567';

/** Pseudo par défaut (à terme saisie dans LobbyScreen). */
const DEFAULT_NAME = 'Joueur';

// ---------------------------------------------------------------------------
// Composant racine
// ---------------------------------------------------------------------------

export default function App(): React.JSX.Element {
  const { state, send, connected } = useGame(DEFAULT_SERVER_URL, DEFAULT_NAME);

  return (
    <SafeAreaView style={styles.conteneur}>
      <StatusBar style="light" />

      {state.view !== null ? (
        // Partie en cours → écran de jeu.
        <GameScreen view={state.view} send={send} />
      ) : (
        // Lobby / en attente de partie.
        <LobbyScreen
          view={null}
          lastError={state.lastError}
          connected={connected}
          send={send}
        />
      )}
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  conteneur: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
});
