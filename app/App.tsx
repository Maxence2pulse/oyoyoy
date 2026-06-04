// App.tsx — Composant racine de l'application Oye, oye, oye !
//
// Pour un téléphone physique, remplacer DEFAULT_SERVER_URL par l'adresse IP LAN
// de la machine qui fait tourner le serveur Colyseus :
//   ex. 'ws://192.168.1.42:2567'
//
// En local (simulateur iOS/Android sur la même machine) : 'ws://localhost:2567'

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useGame } from './src/net/useGame';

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

/**
 * Squelette de navigation :
 *   - Pas de vue (lobby / en attente) → `LobbyScreen`  (Task 3)
 *   - Vue reçue (partie en cours)      → `GameScreen`   (Task 3)
 *
 * Pour cette Task 2, on affiche un écran de substitution minimaliste
 * afin que l'app compile et démarre de bout en bout.
 */
export default function App(): React.JSX.Element {
  const { state, send, connected } = useGame(DEFAULT_SERVER_URL, DEFAULT_NAME);

  const ecranActuel = state.view ? 'En partie' : 'Lobby';

  // Statut de connexion affiché.
  const statutConnexion = connected
    ? `Connecté · ${ecranActuel}`
    : state.lastError
      ? `Erreur : ${state.lastError}`
      : 'Connexion en cours…';

  return (
    <View style={styles.conteneur}>
      <StatusBar style="light" />

      {/* En-tête */}
      <Text style={styles.titre}>⚓ Oye, oye, oye !</Text>

      {/* Statut de connexion */}
      <View style={styles.carteStatut}>
        <Text style={styles.labelStatut}>Statut</Text>
        <Text style={[styles.valeurStatut, connected ? styles.connecte : styles.deconnecte]}>
          {statutConnexion}
        </Text>
      </View>

      {/* Écrans à venir (Task 3) */}
      <View style={styles.espaceur}>
        <Text style={styles.texteSecondaire}>
          {state.view
            ? '[ GameScreen — à implémenter en Task 3 ]'
            : '[ LobbyScreen — à implémenter en Task 3 ]'}
        </Text>

        {/* Bouton de test : envoyer un start (visible en lobby, utile pour tester la couche réseau) */}
        {!state.view && connected && (
          <Text
            style={styles.boutonTest}
            onPress={() => send({ type: 'start', fillTo: 6 })}
          >
            Démarrer une partie (test)
          </Text>
        )}
      </View>

      {/* Infos de debug (myId) */}
      {state.myId && (
        <Text style={styles.debug}>ID : {state.myId}</Text>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  conteneur: {
    flex: 1,
    backgroundColor: '#1a1a2e',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  titre: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#f4d03f',
    marginBottom: 32,
    textAlign: 'center',
  },
  carteStatut: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
    width: '100%',
    marginBottom: 24,
  },
  labelStatut: {
    fontSize: 12,
    color: '#8899aa',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 4,
  },
  valeurStatut: {
    fontSize: 16,
    fontWeight: '600',
  },
  connecte: {
    color: '#2ecc71',
  },
  deconnecte: {
    color: '#e74c3c',
  },
  espaceur: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  texteSecondaire: {
    fontSize: 14,
    color: '#556677',
    fontStyle: 'italic',
    textAlign: 'center',
  },
  boutonTest: {
    backgroundColor: '#0f3460',
    color: '#f4d03f',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    fontSize: 15,
    fontWeight: '600',
    overflow: 'hidden',
  },
  debug: {
    fontSize: 11,
    color: '#334455',
    marginTop: 12,
  },
});
