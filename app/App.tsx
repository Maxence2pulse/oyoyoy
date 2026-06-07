// App.tsx — Composant racine de l'application Oye, oye, oye !
//
// Pour un téléphone physique, remplacer DEFAULT_SERVER_URL par l'adresse IP LAN
// de la machine qui fait tourner le serveur Colyseus :
//   ex. 'ws://192.168.1.42:2567'
//
// En local (simulateur iOS/Android sur la même machine) : 'ws://localhost:2567'

// Reanimated doit être importé en tout premier (initialise les worklets).
import 'react-native-reanimated';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Cinzel_700Bold, Cinzel_900Black } from '@expo-google-fonts/cinzel';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import type { Phase } from '@oye/engine';
import { useGame } from './src/net/useGame';
import { HomeScreen } from './src/screens/HomeScreen';
import { LobbyScreen } from './src/screens/LobbyScreen';
import { GameScreen } from './src/screens/GameScreen';
import { Backdrop } from './src/components/Backdrop';
import { MuteButton } from './src/components/MuteButton';
import { useAmbiance } from './src/hooks/useAmbiance';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/**
 * URL WebSocket du serveur Colyseus.
 * Sur téléphone physique, utiliser l'IP LAN de la machine host :
 *   'ws://192.168.x.x:2567'
 */
const DEFAULT_SERVER_URL = 'wss://27ee-2a01-e0a-df8-24f0-00-6aac-6d45.ngrok-free.app';

// ---------------------------------------------------------------------------
// Composant racine
// ---------------------------------------------------------------------------

export default function App(): React.JSX.Element {
  const { state, lobby, avatars, myId, isHost, connecting, createRoom, joinRoom, startGame, leaveRoom, send } =
    useGame(DEFAULT_SERVER_URL);
  // Phase AFFICHÉE (remontée par GameScreen : narrée pendant le récit, réelle
  // sinon) → pilote l'ambiance du fond plein écran (jour/nuit qui évolue).
  const [displayPhase, setDisplayPhase] = React.useState<Phase | null>(null);
  const backdropPhase = state.view !== null ? displayPhase ?? state.view.phase : null;
  // Ambiance sonore selon la phase affichée (boucle ; muette hors partie).
  useAmbiance(backdropPhase);
  // On charge Cinzel mais on N'ATTEND PAS : l'app s'affiche tout de suite
  // (la police système sert de repli jusqu'au chargement). Évite l'écran blanc.
  useFonts({
    Cinzel_700Bold,
    Cinzel_900Black,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        {/* Fond plein écran (passe SOUS les barres système : caméra / navigation). */}
        <Backdrop phase={backdropPhase} />
        {/* Contenu inséré dans la zone sûre (gère iOS ET Android). */}
        <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
          <StatusBar style="light" translucent />

          {state.view !== null ? (
            <GameScreen view={state.view} send={send} avatars={avatars} onDisplayPhase={setDisplayPhase} />
          ) : lobby !== null ? (
            <LobbyScreen lobby={lobby} avatars={avatars} myId={myId} isHost={isHost} onStart={startGame} onLeave={leaveRoom} />
          ) : (
            <HomeScreen connecting={connecting} lastError={state.lastError} onCreate={createRoom} onJoin={joinRoom} />
          )}
        </SafeAreaView>

        {/* Bouton mute : overlay toujours accessible (se place lui-même sous la
            barre de statut, au-dessus de tous les écrans). */}
        <MuteButton />
      </View>
    </SafeAreaProvider>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safe: {
    flex: 1,
  },
});
