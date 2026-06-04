// GameScreen.tsx — Plateau de jeu (DA trésor pirate : parchemin + or + Cinzel).
//
// Plein écran, SANS scroll vertical : bandeau-parchemin compact (phase / tour /
// île), rangée d'adversaires en ScrollView HORIZONTAL avec de GRANDES cartes
// lisibles (zoomables), centre (vote / mort), et ma grande carte ancrée en bas
// avec la barre d'actions retravaillée.
//
// Le bandeau « À vous : … » a été retiré : le tour est signalé par le halo doré
// sur la carte active + l'apparition de la barre d'actions.
//
// Tap sur n'importe quelle carte → CardModal zoomé. Les events sont narrés un
// par un via ActionFeed (overlay clic-pour-avancer). Tout le texte vient de
// @oye/client-core ; les visuels de conséquence lisent les champs d'event.

import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  characterName,
  factionName,
  islandName,
  votePanel,
} from '@oye/client-core';
import type { ClientMessage } from '@oye/client-core';
import type { PlayerView, PublicPlayer } from '@oye/server';
import { COLORS, FONTS, RADIUS } from '../theme';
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

/** Grandes cartes adverses (lisibles), scroll horizontal si ça déborde. */
const SEAT_WIDTH = 138;

export function GameScreen({ view, send }: GameScreenProps): React.JSX.Element {
  // État de la carte zoomée (null = fermé). Déclaré avant tout return conditionnel.
  const [zoomed, setZoomed] = useState<ZoomedCard | null>(null);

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
      {/* Bandeau propre : navy translucide, fines bordures dorées, léger glacis or, Cinzel. */}
      <View style={styles.banner}>
        <LinearGradient
          colors={['rgba(224,176,74,0.10)', 'rgba(224,176,74,0.02)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={styles.bannerCol}>
          <Text style={styles.bannerLabel}>Phase</Text>
          <Text style={styles.bannerValue} numberOfLines={2}>
            {phaseLabel(view.phase)}
          </Text>
        </View>
        <View style={styles.bannerDivider} />
        <View style={styles.bannerColNarrow}>
          <Text style={styles.bannerLabel}>Tour</Text>
          <Text style={styles.bannerValue} numberOfLines={1}>{view.round}</Text>
        </View>
        {nomÎle !== null && (
          <>
            <View style={styles.bannerDivider} />
            <View style={[styles.bannerCol, styles.bannerColWide]}>
              <Text style={styles.bannerLabel}>Île</Text>
              <Text style={[styles.bannerValue, styles.islandValue]} numberOfLines={2}>
                {nomÎle}
              </Text>
            </View>
          </>
        )}
      </View>

      {/* Zone adversaires : grandes cartes en scroll HORIZONTAL. */}
      <View style={styles.seatArea}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.seatRow}
        >
          {adversaires.map((p) => (
            <SeatCard
              key={p.id}
              player={p}
              isActive={p.id === tourDe}
              width={SEAT_WIDTH}
              onPress={() => zoomPlayer(p)}
            />
          ))}
        </ScrollView>
      </View>

      {/* Centre : vote / vue mort (compact). Plus de bandeau de prompt. */}
      {(panneauVote !== null || jeSuisMort) && (
        <View style={styles.center}>
          {panneauVote !== null && <VotePanel view={view} />}
          {jeSuisMort && <DeadView view={view} />}
        </View>
      )}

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
  // Bandeau propre (navy translucide + bordures dorées)
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: RADIUS.panel,
    overflow: 'hidden',
    backgroundColor: 'rgba(10,19,31,0.92)',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.gold,
    minHeight: 58,
  },
  bannerCol: {
    alignItems: 'center',
    flex: 1,
    paddingHorizontal: 2,
  },
  bannerColNarrow: {
    alignItems: 'center',
    width: 44,
  },
  bannerColWide: {
    flex: 1.4,
  },
  bannerDivider: {
    width: 1,
    height: 34,
    backgroundColor: COLORS.gold,
    opacity: 0.35,
    marginHorizontal: 8,
  },
  bannerLabel: {
    fontFamily: FONTS.body,
    fontSize: 9,
    color: COLORS.gold,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: 2,
  },
  bannerValue: {
    fontFamily: FONTS.title,
    fontSize: 13,
    lineHeight: 16,
    color: COLORS.parchment,
    textAlign: 'center',
  },
  islandValue: {
    color: COLORS.goldBright,
  },
  // Zone adversaires : prend tout l'espace flexible restant.
  seatArea: {
    flex: 1,
    justifyContent: 'center',
  },
  seatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 4,
  },
  // Centre
  center: {
    gap: 8,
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
