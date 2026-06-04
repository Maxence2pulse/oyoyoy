// GameScreen.tsx — Plateau de jeu (thème trésor pirate, animé).
//
// Plein écran, SANS scroll : layout flex en zones — bandeau compact
// (phase/tour/île), zone adversaires flexible (grille dimensionnée d'après le
// nombre et l'espace dispo via onLayout), centre (prompt/vote/mort), et ma
// grande carte ancrée en bas avec la barre d'actions.
//
// Tap sur n'importe quelle carte → CardModal zoomé. Les nouveaux events sont
// narrés un par un via ActionFeed (overlay clic-pour-avancer).
// Tout le texte/données vient de @oye/client-core.

import React, { useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import {
  characterName,
  factionName,
  isMyTurn,
  islandName,
  promptText,
  votePanel,
} from '@oye/client-core';
import type { ClientMessage } from '@oye/client-core';
import type { PlayerView, PublicPlayer } from '@oye/server';
import { COLORS, CARD_RATIO, RADIUS } from '../theme';
import { SeatCard } from '../components/SeatCard';
import { MyCard } from '../components/MyCard';
import { ActionBar } from '../components/ActionBar';
import { VotePanel } from '../components/VotePanel';
import { DeadView } from '../components/DeadView';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { ActionFeed } from '../components/ActionFeed';
import { CardModal, type ZoomedCard } from '../components/CardModal';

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

/** Espacements de la grille d'adversaires (doivent matcher les styles). */
const GRID_GAP = 10;
const SEAT_LABELS_H = 42; // place réservée sous chaque carte (nom + or)

/**
 * Calcule la largeur de carte adverse qui maximise la taille tout en faisant
 * tenir `count` cartes dans `width`×`height` sans scroll. On essaie un nombre
 * croissant de colonnes ; pour chaque essai on borne par la largeur ET la
 * hauteur disponibles (lignes = ceil(count/cols)), et on garde la plus grande.
 */
function computeSeatWidth(count: number, width: number, height: number): number {
  if (count <= 0 || width <= 0 || height <= 0) return 110;
  let best = 0;
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    // Largeur de carte limitée par la place horizontale.
    const wByWidth = (width - GRID_GAP * (cols - 1)) / cols;
    // Hauteur de carte limitée par la place verticale (carte + libellés).
    const cardHByHeight = (height - GRID_GAP * (rows - 1)) / rows - SEAT_LABELS_H;
    const wByHeight = cardHByHeight * CARD_RATIO;
    const w = Math.min(wByWidth, wByHeight);
    if (w > best) best = w;
  }
  // Bornes raisonnables : assez grand pour être lisible, pas démesuré.
  return Math.max(48, Math.min(best, 150));
}

export function GameScreen({ view, send }: GameScreenProps): React.JSX.Element {
  // État de la carte zoomée (null = fermé). Déclaré avant tout return conditionnel.
  const [zoomed, setZoomed] = useState<ZoomedCard | null>(null);
  // Dimensions mesurées de la zone adversaires.
  const [seatArea, setSeatArea] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const onSeatAreaLayout = (e: LayoutChangeEvent): void => {
    const { width, height } = e.nativeEvent.layout;
    setSeatArea((prev) =>
      prev.w === width && prev.h === height ? prev : { w: width, h: height },
    );
  };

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
  const seatWidth = computeSeatWidth(adversaires.length, seatArea.w, seatArea.h);

  // Construit la carte zoomée depuis un joueur public (faction null si cachée).
  const zoomPlayer = (p: PublicPlayer): void => {
    setZoomed({
      character: p.character,
      faction: p.faction,
      name: p.character !== null ? characterName(p.character) : null,
      factionLabel: p.faction !== null ? factionName(p.faction) : null,
    });
  };

  // Zoom de MA carte (faction & perso toujours connus pour soi).
  const zoomMe = (): void => {
    setZoomed({
      character: view.myCharacter,
      faction: view.myFaction,
      name: characterName(view.myCharacter),
      factionLabel: factionName(view.myFaction),
    });
  };

  return (
    <View style={styles.root}>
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

      {/* Zone adversaires : grille dimensionnée d'après l'espace mesuré. */}
      <View style={styles.seatArea} onLayout={onSeatAreaLayout}>
        <View style={styles.seatGrid}>
          {adversaires.map((p) => (
            <SeatCard
              key={p.id}
              player={p}
              isActive={p.id === tourDe}
              width={seatWidth}
              onPress={() => zoomPlayer(p)}
            />
          ))}
        </View>
      </View>

      {/* Centre : prompt / vote / vue mort (compact). */}
      <View style={styles.center}>
        {isMyTurn(view) && (
          <View style={styles.prompt}>
            <Text style={styles.promptText} numberOfLines={2}>
              {promptText(view)}
            </Text>
          </View>
        )}
        {panneauVote !== null && <VotePanel view={view} />}
        {jeSuisMort && <DeadView view={view} />}
      </View>

      {/* Bas : ma grande carte + actions, ancrées. */}
      <View style={styles.bottom}>
        <MyCard view={view} width={150} onPress={zoomMe} />
        <View style={styles.actionZone}>
          <ActionBar view={view} send={send} />
        </View>
      </View>

      {/* Overlay de narration des events (un à la fois, clic-pour-avancer). */}
      <ActionFeed view={view} />

      {/* Vue zoomée d'une carte. */}
      <CardModal card={zoomed} onClose={() => setZoomed(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    padding: 12,
    gap: 10,
  },
  // Bandeau
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.panel,
    borderRadius: RADIUS.panel,
    paddingVertical: 10,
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
  // Zone adversaires : prend tout l'espace flexible restant.
  seatArea: {
    flex: 1,
    justifyContent: 'center',
  },
  seatGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'flex-start',
    gap: GRID_GAP,
  },
  // Centre
  center: {
    gap: 8,
  },
  prompt: {
    backgroundColor: COLORS.panelRaised,
    borderRadius: RADIUS.panel,
    padding: 10,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.goldBright,
  },
  promptText: {
    fontSize: 13,
    color: COLORS.parchment,
    fontStyle: 'italic',
  },
  // Bas
  bottom: {
    alignItems: 'center',
    gap: 8,
  },
  actionZone: {
    width: '100%',
  },
});
