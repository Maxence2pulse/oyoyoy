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
import { LinearGradient } from 'expo-linear-gradient';
import {
  useFonts,
  Cinzel_400Regular,
  Cinzel_700Bold,
  Cinzel_900Black,
} from '@expo-google-fonts/cinzel';
import { useGame } from './src/net/useGame';
import { LobbyScreen } from './src/screens/LobbyScreen';
import { GameScreen } from './src/screens/GameScreen';
import { COLORS } from './src/theme';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/**
 * URL WebSocket du serveur Colyseus.
 * Sur téléphone physique, utiliser l'IP LAN de la machine host :
 *   'ws://192.168.x.x:2567'
 */
const DEFAULT_SERVER_URL = 'ws://localhost:2567';

/** Pseudo par défaut (fixé pour l'instant). */
const DEFAULT_NAME = 'Joueur';

// ---------------------------------------------------------------------------
// Composant racine
// ---------------------------------------------------------------------------

export default function App(): React.JSX.Element {
  const { state, send, connected } = useGame(DEFAULT_SERVER_URL, DEFAULT_NAME);
  // On charge Cinzel mais on N'ATTEND PAS : l'app s'affiche tout de suite
  // (la police système sert de repli jusqu'au chargement). Évite l'écran blanc.
  useFonts({ Cinzel_400Regular, Cinzel_700Bold, Cinzel_900Black });

  return (
    <LinearGradient colors={[COLORS.bgTop, COLORS.bgBottom]} style={styles.gradient}>
      <SafeAreaView style={styles.safe}>
        <StatusBar style="light" />

        {state.view !== null ? (
          <GameScreen view={state.view} send={send} />
        ) : (
          <LobbyScreen
            view={null}
            lastError={state.lastError}
            connected={connected}
            send={send}
          />
        )}
      </SafeAreaView>
    </LinearGradient>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  safe: {
    flex: 1,
  },
});
