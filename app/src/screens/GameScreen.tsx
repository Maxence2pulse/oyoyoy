// GameScreen.tsx — Écran principal de jeu.
//
// Assemblage : bandeau phase/tour/île, plateau, ma carte, actions, vote,
// vue mort, journal. Gère l'état de victoire (view.winner).

import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  isMyTurn,
  islandName,
  factionName,
  promptText,
  votePanel,
  seats,
} from '@oye/client-core';
import type { ClientMessage } from '@oye/client-core';
import type { PlayerView } from '@oye/server';
import { Board } from '../components/Board';
import { MyCard } from '../components/MyCard';
import { ActionBar } from '../components/ActionBar';
import { VotePanel } from '../components/VotePanel';
import { DeadView } from '../components/DeadView';
import { EventLog } from '../components/EventLog';

interface GameScreenProps {
  view: PlayerView;
  send: (msg: ClientMessage) => void;
}

export function GameScreen({ view, send }: GameScreenProps): React.JSX.Element {
  // Bandeau de victoire.
  if (view.winner !== null) {
    return (
      <View style={styles.conteneurVictoire}>
        <Text style={styles.titreVictoire}>Victoire !</Text>
        <Text style={styles.texteVictoire}>
          Les {factionName(view.winner)} ont gagné la partie !
        </Text>
        <EventLog view={view} />
      </View>
    );
  }

  const monSiège = seats(view).find((s) => s.isMe);
  const jeSuisMort = monSiège !== undefined && !monSiège.alive;
  const panneauVote = votePanel(view);

  const nomÎle = view.currentIsland !== null ? islandName(view.currentIsland) : null;

  return (
    <ScrollView
      style={styles.défilement}
      contentContainerStyle={styles.conteneur}
      keyboardShouldPersistTaps="handled"
    >
      {/* Bandeau phase/tour/île */}
      <View style={styles.bandeau}>
        <View style={styles.bandeauColonne}>
          <Text style={styles.étiquetteBandeau}>Phase</Text>
          <Text style={styles.valeurBandeau}>{view.phase}</Text>
        </View>
        <View style={styles.bandeauColonne}>
          <Text style={styles.étiquetteBandeau}>Tour</Text>
          <Text style={styles.valeurBandeau}>{view.round}</Text>
        </View>
        {nomÎle !== null && (
          <View style={styles.bandeauColonne}>
            <Text style={styles.étiquetteBandeau}>Île</Text>
            <Text style={[styles.valeurBandeau, styles.nomÎle]}>{nomÎle}</Text>
          </View>
        )}
      </View>

      {/* Prompt (si c'est mon tour) */}
      {isMyTurn(view) && (
        <View style={styles.prompt}>
          <Text style={styles.textePrompt}>{promptText(view)}</Text>
        </View>
      )}

      {/* Plateau */}
      <Text style={styles.sectionTitre}>Plateau</Text>
      <Board view={view} />

      {/* Ma Carte */}
      <Text style={styles.sectionTitre}>Ma Carte</Text>
      <MyCard view={view} />

      {/* Vue Équipage Maudit (si mort) */}
      {jeSuisMort && <DeadView view={view} />}

      {/* Panneau de vote */}
      {panneauVote !== null && <VotePanel view={view} />}

      {/* Boutons d'action */}
      <ActionBar view={view} send={send} />

      {/* Journal */}
      <EventLog view={view} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  défilement: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  conteneur: {
    padding: 16,
  },
  // --- Victoire ---
  conteneurVictoire: {
    flex: 1,
    backgroundColor: '#1a1a2e',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  titreVictoire: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#f4d03f',
    marginBottom: 12,
  },
  texteVictoire: {
    fontSize: 20,
    color: '#e2e8f0',
    textAlign: 'center',
    marginBottom: 32,
  },
  // --- Bandeau ---
  bandeau: {
    flexDirection: 'row',
    backgroundColor: '#0f3460',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    gap: 12,
  },
  bandeauColonne: {
    flex: 1,
    alignItems: 'center',
  },
  étiquetteBandeau: {
    fontSize: 11,
    color: '#8899aa',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  valeurBandeau: {
    fontSize: 14,
    fontWeight: '700',
    color: '#e2e8f0',
  },
  nomÎle: {
    color: '#60a5fa',
  },
  // --- Prompt ---
  prompt: {
    backgroundColor: '#1e3a5f',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#f4d03f',
  },
  textePrompt: {
    fontSize: 14,
    color: '#fef3c7',
    fontStyle: 'italic',
  },
  // --- Titres de section ---
  sectionTitre: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4a5568',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 6,
    marginTop: 4,
  },
});
