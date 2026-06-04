// LobbyScreen.tsx — Écran de lobby : connexion, joueurs présents, démarrage.
//
// Affiché tant qu'aucune vue de partie n'est reçue (state.view === null).
// Permet de démarrer la partie avec un remplissage de bots (fillTo).

import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { ClientMessage } from '@oye/client-core';
import type { PlayerView } from '@oye/server';

interface LobbyScreenProps {
  view: PlayerView | null;
  lastError: string | null;
  connected: boolean;
  send: (msg: ClientMessage) => void;
}

export function LobbyScreen({ view, lastError, connected, send }: LobbyScreenProps): React.JSX.Element {
  const [fillTo, setFillTo] = useState('7');

  const fillToNombre = parseInt(fillTo, 10);
  const fillToValide = !isNaN(fillToNombre) && fillToNombre >= 2 && fillToNombre <= 10;

  function démarrerPartie(): void {
    send({ type: 'start', fillTo: fillToValide ? fillToNombre : 7 });
  }

  const joueurs = view?.players ?? [];

  return (
    <ScrollView
      style={styles.défilement}
      contentContainerStyle={styles.conteneur}
      keyboardShouldPersistTaps="handled"
    >
      {/* Titre */}
      <Text style={styles.titre}>⚓ Oye, oye, oye !</Text>
      <Text style={styles.sousTitre}>Jeu de société — Application MJ</Text>

      {/* Statut de connexion */}
      <View style={styles.carteStatut}>
        <Text style={styles.étiquetteStatut}>Connexion</Text>
        <Text style={[styles.valeurStatut, connected ? styles.connecté : styles.déconnecté]}>
          {connected ? 'Connecté au serveur' : 'Connexion en cours…'}
        </Text>
      </View>

      {/* Erreur */}
      {lastError !== null && (
        <View style={styles.carteErreur}>
          <Text style={styles.texteErreur}>Erreur : {lastError}</Text>
        </View>
      )}

      {/* Joueurs déjà présents */}
      {joueurs.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.titreSSection}>
            Joueurs présents ({joueurs.length})
          </Text>
          {joueurs.map((j) => (
            <View key={j.id} style={styles.ligneJoueur}>
              <Text style={styles.nomJoueur}>
                {j.name}
                {j.isBot ? ' (bot)' : ''}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Paramètres de démarrage */}
      {connected && (
        <View style={styles.section}>
          <Text style={styles.titreSSection}>Démarrer la partie</Text>

          <View style={styles.ligneParamètre}>
            <Text style={styles.étiquetteParamètre}>
              Remplir jusqu'à (2–10 joueurs) :
            </Text>
            <TextInput
              style={styles.champTexte}
              value={fillTo}
              onChangeText={setFillTo}
              keyboardType="number-pad"
              maxLength={2}
              placeholder="7"
              placeholderTextColor="#556677"
              accessibilityLabel="Nombre total de joueurs avec bots"
            />
          </View>

          {!fillToValide && (
            <Text style={styles.avertissement}>Entrez un nombre entre 2 et 10.</Text>
          )}

          <Pressable
            style={({ pressed }) => [
              styles.boutonDémarrer,
              (!connected || !fillToValide) && styles.boutonDésactivé,
              pressed && styles.boutonAppuyé,
            ]}
            onPress={démarrerPartie}
            disabled={!connected || !fillToValide}
            accessibilityRole="button"
            accessibilityLabel="Démarrer la partie"
          >
            <Text style={styles.texteBoutonDémarrer}>Démarrer la partie</Text>
          </Pressable>
        </View>
      )}

      {!connected && (
        <Text style={styles.attente}>
          En attente de la connexion au serveur…
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  défilement: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  conteneur: {
    padding: 24,
    alignItems: 'center',
    minHeight: '100%',
  },
  titre: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#f4d03f',
    marginBottom: 8,
    textAlign: 'center',
  },
  sousTitre: {
    fontSize: 14,
    color: '#556677',
    marginBottom: 32,
    textAlign: 'center',
  },
  carteStatut: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
    width: '100%',
    marginBottom: 16,
  },
  étiquetteStatut: {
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
  connecté: {
    color: '#2ecc71',
  },
  déconnecté: {
    color: '#e74c3c',
  },
  carteErreur: {
    backgroundColor: '#2d0a0a',
    borderRadius: 8,
    padding: 12,
    width: '100%',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#7f1d1d',
  },
  texteErreur: {
    color: '#ef4444',
    fontSize: 14,
  },
  section: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
    width: '100%',
    marginBottom: 16,
  },
  titreSSection: {
    fontSize: 14,
    fontWeight: '700',
    color: '#8899aa',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 12,
  },
  ligneJoueur: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#2a3a5e',
  },
  nomJoueur: {
    fontSize: 15,
    color: '#e2e8f0',
  },
  ligneParamètre: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  étiquetteParamètre: {
    fontSize: 14,
    color: '#94a3b8',
    flex: 1,
    marginRight: 12,
  },
  champTexte: {
    backgroundColor: '#0f3460',
    color: '#e2e8f0',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    width: 60,
    borderWidth: 1,
    borderColor: '#1a4a80',
  },
  avertissement: {
    fontSize: 12,
    color: '#f59e0b',
    marginBottom: 8,
  },
  boutonDémarrer: {
    backgroundColor: '#f4d03f',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  boutonAppuyé: {
    backgroundColor: '#d4b030',
  },
  boutonDésactivé: {
    backgroundColor: '#4a4a2e',
    opacity: 0.6,
  },
  texteBoutonDémarrer: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1a1a2e',
  },
  attente: {
    fontSize: 14,
    color: '#556677',
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 16,
  },
});
