// GameScreen.tsx — Plateau de jeu (thème trésor pirate, animé).
//
// Bandeau phase/tour/île, adversaires en haut (SeatCard, halo si actif), ma
// grande carte en bas, barre d'actions, vote, vue mort, toasts d'events, et
// overlay de victoire. Tout le texte/données vient de @oye/client-core.

import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  isMyTurn,
  islandName,
  promptText,
  votePanel,
} from '@oye/client-core';
import type { ClientMessage } from '@oye/client-core';
import type { PlayerView } from '@oye/server';
import { COLORS, RADIUS } from '../theme';
import { SeatCard } from '../components/SeatCard';
import { MyCard } from '../components/MyCard';
import { ActionBar } from '../components/ActionBar';
import { VotePanel } from '../components/VotePanel';
import { DeadView } from '../components/DeadView';
import { EventLog } from '../components/EventLog';
import { VictoryOverlay } from '../components/VictoryOverlay';

interface GameScreenProps {
  view: PlayerView;
  send: (msg: ClientMessage) => void;
}

/** Nom FR de la phase (table locale ; aligné sur le moteur). */
function phaseLabel(phase: PlayerView['phase']): string {
  switch (phase) {
    case 'DECOUVERTE':
      return 'Découverte';
    case 'NAVIGATION':
      return 'Navigation';
    case 'NUIT':
      return 'Silence des Flots';
    case 'PLANCHE':
      return 'La Planche';
    case 'TERMINE':
      return 'Terminée';
    default:
      return phase;
  }
}

export function GameScreen({ view, send }: GameScreenProps): React.JSX.Element {
  if (view.winner !== null) {
    return <VictoryOverlay winner={view.winner} />;
  }

  const moi = view.players.find((p) => p.id === view.me);
  const jeSuisMort = moi !== undefined && !moi.alive;
  const panneauVote = votePanel(view);
  const tourDe = view.awaiting?.playerId ?? null;
  const nomÎle = view.currentIsland !== null ? islandName(view.currentIsland) : null;

  // Adversaires = tous sauf moi (ordre de la table).
  const adversaires = view.players.filter((p) => p.id !== view.me);

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Bandeau phase / tour / île */}
        <View style={styles.banner}>
          <View style={styles.bannerCol}>
            <Text style={styles.bannerLabel}>Phase</Text>
            <Text style={styles.bannerValue}>{phaseLabel(view.phase)}</Text>
          </View>
          <View style={styles.bannerDivider} />
          <View style={styles.bannerCol}>
            <Text style={styles.bannerLabel}>Tour</Text>
            <Text style={styles.bannerValue}>{view.round}</Text>
          </View>
          {nomÎle !== null && (
            <>
              <View style={styles.bannerDivider} />
              <View style={[styles.bannerCol, styles.bannerColWide]}>
                <Text style={styles.bannerLabel}>Île</Text>
                <Text style={[styles.bannerValue, styles.islandValue]} numberOfLines={1}>
                  {nomÎle}
                </Text>
              </View>
            </>
          )}
        </View>

        {/* Adversaires */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.seats}
        >
          {adversaires.map((p) => (
            <SeatCard key={p.id} player={p} isActive={p.id === tourDe} />
          ))}
        </ScrollView>

        {/* Toasts d'événements */}
        <EventLog view={view} />

        {/* Prompt si c'est mon tour */}
        {isMyTurn(view) && (
          <View style={styles.prompt}>
            <Text style={styles.promptText}>{promptText(view)}</Text>
          </View>
        )}

        {/* Ma grande carte */}
        <View style={styles.myCardZone}>
          <MyCard view={view} />
        </View>

        {/* Vue mort */}
        {jeSuisMort && <DeadView view={view} />}

        {/* Vote */}
        {panneauVote !== null && <VotePanel view={view} />}

        {/* Actions */}
        <View style={styles.actionZone}>
          <ActionBar view={view} send={send} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  // Bandeau
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.panel,
    borderRadius: RADIUS.panel,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: COLORS.borderGold,
  },
  bannerCol: {
    alignItems: 'center',
    flex: 1,
  },
  bannerColWide: {
    flex: 1.4,
  },
  bannerDivider: {
    width: 1,
    height: 28,
    backgroundColor: COLORS.border,
    marginHorizontal: 8,
  },
  bannerLabel: {
    fontSize: 10,
    color: COLORS.muted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 3,
  },
  bannerValue: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.parchment,
  },
  islandValue: {
    color: COLORS.goldBright,
  },
  // Sièges
  seats: {
    gap: 12,
    paddingHorizontal: 2,
    paddingBottom: 4,
  },
  // Prompt
  prompt: {
    backgroundColor: COLORS.panelRaised,
    borderRadius: RADIUS.panel,
    padding: 12,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.goldBright,
  },
  promptText: {
    fontSize: 14,
    color: COLORS.parchment,
    fontStyle: 'italic',
  },
  myCardZone: {
    alignItems: 'center',
    marginTop: 4,
  },
  actionZone: {
    marginTop: 4,
  },
});
