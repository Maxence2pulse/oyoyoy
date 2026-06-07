// GameScreen.tsx — Plateau de jeu, ambiance selon la phase.
//
// Le fond (Backdrop) gère l'ambiance jour/nuit. Ici : en-tête minimal, rangée
// d'adversaires (grandes cartes, teinte de phase, halo sur le joueur actif), ma
// carte + actions en bas. En phase PLANCHE, on bascule sur l'écran dédié.
// Les conséquences sont narrées en plein écran (NarrationLayer) et chaque
// changement de phase est annoncé par une animation (PhaseTransition).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSharedValue } from 'react-native-reanimated';
import {
  characterName,
  factionName,
} from '@oye/client-core';
import type { ClientMessage } from '@oye/client-core';
import type { PlayerView, PublicPlayer } from '@oye/server';
import type { Phase } from '@oye/engine';
import type { Faction } from '@oye/content';
import { CARD_RATIO, COLORS, FONTS } from '../theme';
import { ambianceFor } from '../anim/ambiance';
import { SeatBand } from '../components/SeatBand';
import { SeatPager } from '../components/SeatPager';
import { MyCard } from '../components/MyCard';
import { ActionBar } from '../components/ActionBar';
import { GoldTrack } from '../components/GoldTrack';
import { DeadView } from '../components/DeadView';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { PhaseHeader } from '../components/PhaseHeader';
import { CardModal, type ZoomedCard } from '../components/CardModal';
import { IslandModal } from '../components/IslandModal';
import { TurnGuideModal } from '../components/TurnGuideModal';
import { NarrationLayer } from '../anim/NarrationLayer';
import { useNarration } from '../anim/useNarration';
import { HORIZON_FRAC } from '../anim/sea';
import { PlancheScreen } from './PlancheScreen';
import { ThinkingIndicator } from '../components/ThinkingIndicator';
import { useGameSfx } from '../audio/useGameSfx';

interface GameScreenProps {
  view: PlayerView;
  send: (msg: ClientMessage) => void;
  /** Avatars (selfies) keyés par id de joueur. */
  avatars?: Record<string, string>;
  /** Remonte la phase AFFICHÉE (narrée ou réelle) pour piloter le fond plein écran. */
  onDisplayPhase?: (phase: Phase) => void;
}

export function GameScreen({ view, send, avatars = {}, onDisplayPhase }: GameScreenProps): React.JSX.Element {
  const [zoomed, setZoomed] = useState<ZoomedCard | null>(null);
  const [islandOpen, setIslandOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const pagerPos = useSharedValue(0); // position du board centré (curseur temps réel)
  const { width: screenW, height: screenH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const narration = useNarration(view);
  // SFX sur chaque temps fort narré + fanfare de victoire.
  useGameSfx(narration.current, view.winner !== null);

  const BOARD_PAD = 12;
  // ZONE HAUT = de la safe-area jusqu'à l'HORIZON du fond (séparation des 2 zones).
  const topZoneH = Math.max(180, Math.round(screenH * HORIZON_FRAC - insets.top - BOARD_PAD));
  const boardContentH = Math.max(260, screenH - insets.top - insets.bottom - 2 * BOARD_PAD);
  const bottomZoneH = Math.max(150, boardContentH - topZoneH);

  // Carrousel : cartes dimensionnées pour REMPLIR la zone haute (sous l'en-tête +
  // boussole) → pas de grand vide ; s'adapte à la hauteur du téléphone.
  const HEADER_GROUP_H = 100; // en-tête + boussole + marges
  const coverAvail = Math.max(150, topZoneH - HEADER_GROUP_H);
  const seatCardH = Math.max(96, coverAvail - 116); // 116 ≈ chrome (nom/or/paddings) + réflexion
  const seatCardW = Math.max(86, Math.min(196, Math.round(seatCardH * CARD_RATIO)));
  const seatPanelH = Math.round(seatCardW / CARD_RATIO) + 72;
  const seatAreaH = Math.min(seatPanelH + 44, coverAvail + 16);

  // Ma carte : remplit la zone basse (seules les pièces sont dessous ; les actions
  // sont à côté). Bornée par la largeur (carte à gauche, actions à droite).
  const myCardW = Math.max(
    104,
    Math.min(186, Math.round((bottomZoneH - 86) * CARD_RATIO), Math.round(screenW * 0.42)),
  );
  // Mon siège (pour centrer mon perso dans la boussole) + siège du Gouverneur
  // (son point devient une couronne).
  const meIndex = view.players.findIndex((p) => p.id === view.me);
  const governorIndex = view.players.findIndex((p) => p.character === 'gouverneur');

  // Phase « effective » : celle en cours de narration si la narration tourne,
  // sinon la phase réelle de la vue. Fait évoluer tout l'écran au fil du récit.
  const effectivePhase = narration.phaseOverride ?? view.phase;
  const ambiance = ambianceFor(effectivePhase);

  // Qui agit en ce moment (public) : pour MON tour, `awaiting` est non-null ;
  // pour un tour de bot/adversaire, seul `activeId` le renseigne (awaiting reste
  // null côté autres clients). On s'appuie donc sur le champ public `activeId`,
  // qui permet d'afficher « X réfléchit… » pendant le temps de réflexion du bot.
  const tourDe = view.activeId;

  // Factions CONNUES (à conserver à l'écran) : celles déjà révélées par le
  // serveur (morts), + celles apprises via Oracle/Murmure (événements privés du
  // log). On les affiche en permanence sur la carte du joueur.
  // useMemo : ne recalcule que quand players/log changent (PAS au clic/zoom) →
  // évite de re-rendre tout le carrousel à chaque ouverture de modale.
  const knownFactions = useMemo(() => {
    const m = new Map<string, Faction>();
    for (const p of view.players) {
      if (p.faction !== null) m.set(p.id, p.faction);
    }
    for (const e of view.log) {
      if (e.type === 'ORACLE_RESULT' || e.type === 'FACTION_PEEKED') {
        m.set(e.aboutId, e.faction);
      }
    }
    return m;
  }, [view.players, view.log]);
  // Pendant la narration : on reste sur le plateau, le joueur qui va agir est mis
  // en avant (réflexion), et la barre d'actions est masquée jusqu'à la fin du récit.
  const narrating = narration.current !== null;
  const activeId = narrating ? narration.spotlightId : tourDe;
  // Quand ce n'est pas mon tour et qu'aucune narration ne joue : on attend X.
  const waitingFor =
    !narrating && tourDe !== null && tourDe !== view.me
      ? view.players.find((p) => p.id === tourDe)?.name ?? null
      : null;

  useEffect(() => {
    onDisplayPhase?.(effectivePhase);
  }, [effectivePhase, onDisplayPhase]);

  // Handlers STABLES (useCallback) → ne re-créent pas leurs props ⇒ SeatBand/MyCard
  // mémoïsés ne re-rendent PAS au clic (la modale s'ouvre sans reconcilier le plateau).
  const zoomPlayer = useCallback((p: PublicPlayer): void => {
    setZoomed({
      character: p.character,
      faction: p.faction,
      name: p.character !== null ? characterName(p.character) : null,
      factionLabel: p.faction !== null ? factionName(p.faction) : null,
    });
  }, []);
  const zoomMe = useCallback((): void => {
    setZoomed({
      character: view.myCharacter,
      faction: view.myFaction,
      name: characterName(view.myCharacter),
      factionLabel: factionName(view.myFaction),
    });
  }, [view.myCharacter, view.myFaction]);

  if (view.winner !== null) {
    return <VictoryOverlay winner={view.winner} />;
  }

  const me = view.players.find((p) => p.id === view.me);
  const dead = me !== undefined && !me.alive;

  const board =
    effectivePhase === 'PLANCHE' ? (
      <PlancheScreen view={view} send={send} avatars={avatars} />
    ) : (
      <View style={styles.board}>
        {/* ZONE HAUT (jusqu'à l'HORIZON du fond) : en-tête + boussole groupés en
            haut, carrousel poussé vers l'horizon. space-between → s'adapte à la
            hauteur de chaque téléphone. */}
        <View style={[styles.topZone, { height: topZoneH }]}>
          <View style={styles.headerGroup}>
            <PhaseHeader
              phase={effectivePhase}
              round={view.round}
              islandId={view.currentIsland}
              ambiance={ambiance}
              onIslandPress={() => setIslandOpen(true)}
            />
            <View style={styles.pagerWrap}>
              <SeatPager
                count={view.players.length}
                pos={pagerPos}
                meIndex={meIndex}
                governorIndex={governorIndex}
              />
              {/* « ? » récap du tour : au BOUT de la boussole (médaillon laiton). */}
              <Pressable
                onPress={() => setGuideOpen(true)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Déroulé du tour"
                style={styles.helpFloat}
              >
                <Text style={styles.helpQ}>?</Text>
              </Pressable>
            </View>
          </View>

          <View style={[styles.seatArea, { height: seatAreaH, marginHorizontal: -BOARD_PAD }]}>
            <SeatBand
              players={view.players}
              meId={view.me}
              activeId={activeId}
              narrating={narrating}
              avatars={avatars}
              cardWidth={seatCardW}
              cardTint={ambiance.cardTint}
              activeGlow={ambiance.activeGlow}
              knownFactions={knownFactions}
              onZoom={zoomPlayer}
              centeredPos={pagerPos}
            />
            {narrating && !dead && (
              <Text style={[styles.hint, { color: ambiance.metaColor }]} numberOfLines={1}>
                {ambiance.hint}
              </Text>
            )}
          </View>
        </View>

        {/* ZONE BAS (sous l'horizon) : « mon perso ». space-between → carte+actions
            en haut de la zone, pièces tout en bas. */}
        <View style={styles.bottomZone}>
          {dead && <DeadView view={view} />}

          {/* Carte à GAUCHE, actions empilées à DROITE. */}
          <View style={styles.bottomRow}>
            <MyCard view={view} width={myCardW} onPress={zoomMe} />
            <View style={styles.actionsRight}>
              {view.awaiting !== null && !narrating ? (
                <ActionBar view={view} send={send} avatars={avatars} layout="column" />
              ) : waitingFor !== null ? (
                // Pas d'actions quand un AUTRE joue → on affiche « X réfléchit » ici.
                <ThinkingIndicator
                  name={waitingFor}
                  accent={ambiance.activeGlow}
                  onPress={() => send({ type: 'skipThink' })}
                />
              ) : null}
            </View>
          </View>

          {/* Pièces d'or : plus GROSSES, dimensionnées pour REMPLIR la largeur du
              téléphone selon le nombre (7 → grosses ; Gouverneur 9 → adaptées). */}
          <GoldTrack
            value={me?.gold ?? 0}
            max={me?.maxGold ?? 0}
            width={screenW - 16}
            maxCoin={64}
          />
        </View>
      </View>
    );

  return (
    <View style={styles.root}>
      {board}
      <NarrationLayer view={view} current={narration.current} avatars={avatars} />
      <CardModal card={zoomed} onClose={() => setZoomed(null)} />
      <IslandModal islandId={islandOpen ? view.currentIsland : null} onClose={() => setIslandOpen(false)} />
      <TurnGuideModal open={guideOpen} view={view} onClose={() => setGuideOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  board: {
    flex: 1,
    padding: 12,
    paddingBottom: 4, // pièces d'or un peu plus bas dans la zone perso
  },
  // ZONE HAUT : en-tête + boussole + carrousel empilés EN HAUT (le slack tombe
  // SOUS le carrousel, vers l'horizon → pas de vide entre boussole et carrousel).
  topZone: {
    justifyContent: 'flex-start',
  },
  headerGroup: {
    gap: 6,
  },
  // Air entre l'en-tête (Navigation / tour / île) et la boussole.
  pagerWrap: {
    marginTop: 12,
  },
  seatArea: {
    justifyContent: 'flex-start',
  },
  hint: {
    fontFamily: FONTS.body,
    fontSize: 12,
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 8,
  },
  // ZONE BAS (sous l'horizon) : « mon perso ». space-between → carte+actions en
  // haut, pièces tout en bas ; s'adapte à la hauteur restante.
  bottomZone: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'stretch',
    position: 'relative',
    paddingTop: 20, // air entre l'horizon et ma carte
    paddingBottom: 0,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  actionsRight: {
    flex: 1,
    justifyContent: 'center',
  },
  // « ? » : médaillon de laiton, posé au BOUT de la boussole (centré verticalement).
  helpFloat: {
    position: 'absolute',
    top: -3,
    right: 6,
    zIndex: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(7,16,23,0.85)',
    borderWidth: 1.5,
    borderColor: COLORS.gold,
  },
  helpQ: {
    color: COLORS.goldBright,
    fontFamily: FONTS.display,
    fontSize: 14,
    lineHeight: 17,
  },
});
