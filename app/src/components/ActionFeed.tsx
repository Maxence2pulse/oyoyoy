// ActionFeed.tsx — Narration animée des CONSÉQUENCES, une à la fois, clic-pour-avancer.
//
// Présente les NOUVEAUX events de `view.log` un par un, au centre, sur un panneau
// parchemin (DA). Au lieu d'un simple « X utilise sa capacité », on rend la
// CONSÉQUENCE graphiquement :
//   - GOLD_CHANGED  → nom du joueur affecté + gros +N (or) / −N (cramoisi) + pièce
//   - PLAYER_DIED   → ☠️ « {nom} est éliminé »
//   - PLAYER_REVIVED→ ✨ « {nom} ressuscité (N or) »
//   - GOLD/PERSONA_SWAPPED → 🔄 « {A} ⇄ {B} »
//   - autres        → icône + texte FR de eventText
// Les no-ops purs (ABILITY_SKIPPED / PASSIVE_SKIPPED) sont dé-emphasés (petit,
// passe vite). Tap n'importe où = event suivant ; file vide → overlay masqué.
//
// NOTE (multijoueur) : séquencement purement LOCAL — il rythme l'affichage sur
// CE client, sans bloquer le serveur ni les autres joueurs.
//
// Robustesse : à la 1re vue, `shownCount` = longueur du log (on ne rejoue pas
// l'historique). Défensif contre démontage, logs vides, ids inconnus.

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { eventText } from '@oye/client-core';
import type { PlayerView, PublicEvent } from '@oye/server';
import { COLORS, FONTS, RADIUS } from '../theme';
import { COIN } from '../assets/cards';

interface ActionFeedProps {
  view: PlayerView;
}

/** Nom d'un joueur depuis son id (repli « ? » si inconnu). */
function nameOf(view: PlayerView, id: string | undefined | null): string {
  if (!id) return '?';
  return view.players.find((p) => p.id === id)?.name ?? '?';
}

/** Les no-ops purs sont rendus discrètement (petit / passent vite). */
function isNoop(event: PublicEvent): boolean {
  return event.type === 'ABILITY_SKIPPED' || event.type === 'PASSIVE_SKIPPED';
}

/** Emoji par type d'event (défaut ⚓). Couvre les types saillants. */
function iconFor(event: PublicEvent): string {
  switch (event.type) {
    case 'PLAYER_DIED':
      return '☠️';
    case 'PLAYER_REVIVED':
      return '✨';
    case 'GAME_OVER':
      return '🏆';
    case 'GAME_CREATED':
      return '🎲';
    case 'PHASE_ENTERED':
      return '🌙';
    case 'ISLAND_DRAWN':
    case 'ISLAND_CHOSEN':
    case 'ISLAND_REDRAWN':
    case 'ISLAND_EFFECT_APPLIED':
      return '🏝️';
    case 'FORCED_VOTE':
    case 'REVOTE':
      return '🗳️';
    case 'ORACLE_RESULT':
    case 'PERSONA_PEEKED':
    case 'FACTION_PEEKED':
      return '🔮';
    case 'PERSONA_SWAPPED':
    case 'GOLD_SWAPPED':
    case 'PERSONA_GIVEN':
    case 'PERSONA_TRADED':
    case 'PERSONAS_SHUFFLED':
      return '🔄';
    case 'CHARMED':
      return '💕';
    case 'BEWITCHED':
      return '🪄';
    case 'CHARACTER_SLEPT':
      return '😴';
    case 'PROTECTED':
    case 'PROTECTION_REVEALED':
      return '🛡️';
    case 'SACRIFICED':
      return '🩸';
    case 'CUISTOT_ROLLED':
      return '🎲';
    case 'HERITAGE_BEQUEATHED':
      return '⚰️';
    case 'PASSIVE_TRIGGERED':
      return '⚡';
    default:
      return '⚓';
  }
}

/**
 * Rendu graphique du CORPS d'un event (la « conséquence »). Pour les events
 * riches on compose un visuel dédié ; sinon on retombe sur le texte FR.
 */
function EventBody({ event, view }: { event: PublicEvent; view: PlayerView }): React.JSX.Element {
  switch (event.type) {
    case 'GOLD_CHANGED': {
      const positif = event.delta >= 0;
      const signe = positif ? '+' : '−';
      const montant = Math.abs(event.delta);
      return (
        <View style={styles.goldBody}>
          <Text style={styles.affectedName} numberOfLines={1}>
            {nameOf(view, event.playerId)}
          </Text>
          <View style={styles.goldDelta}>
            <Text style={[styles.deltaText, positif ? styles.deltaGain : styles.deltaLoss]}>
              {signe}
              {montant}
            </Text>
            <Image source={COIN} style={styles.coinBig} resizeMode="contain" />
          </View>
          <Text style={styles.goldTotal}>Trésor : {event.gold} or</Text>
        </View>
      );
    }

    case 'PLAYER_DIED':
      return (
        <Text style={styles.bodyText}>
          <Text style={styles.bodyName}>{nameOf(view, event.playerId)}</Text> est éliminé.
        </Text>
      );

    case 'PLAYER_REVIVED':
      return (
        <Text style={styles.bodyText}>
          <Text style={styles.bodyName}>{nameOf(view, event.playerId)}</Text> ressuscité ({event.gold} or).
        </Text>
      );

    case 'GOLD_SWAPPED':
    case 'PERSONA_SWAPPED':
      return (
        <View style={styles.swapBody}>
          <Text style={styles.bodyName} numberOfLines={1}>
            {nameOf(view, event.playerA)}
          </Text>
          <Text style={styles.swapArrow}>⇄</Text>
          <Text style={styles.bodyName} numberOfLines={1}>
            {nameOf(view, event.playerB)}
          </Text>
        </View>
      );

    default:
      return (
        <Text style={styles.bodyText} numberOfLines={4}>
          {eventText(event, view)}
        </Text>
      );
  }
}

export function ActionFeed({ view }: ActionFeedProps): React.JSX.Element | null {
  const log = view.log;

  // Nombre d'events déjà « présentés » (consommés). Initialisé à la 1re vue.
  const shownCount = useRef<number | null>(null);
  // File des events en attente de narration.
  const [queue, setQueue] = useState<PublicEvent[]>([]);
  // Anim d'entrée de l'event courant.
  const anim = useRef(new Animated.Value(0)).current;
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Détecte les nouveaux events et les empile.
  useEffect(() => {
    if (shownCount.current === null) {
      // Première vue : on n'affiche pas l'historique déjà présent.
      shownCount.current = log.length;
      return;
    }
    if (log.length > shownCount.current) {
      const fresh = log.slice(shownCount.current);
      shownCount.current = log.length;
      if (fresh.length > 0) {
        setQueue((q) => [...q, ...fresh]);
      }
    } else if (log.length < shownCount.current) {
      // Log réinitialisé (nouvelle partie) : on resynchronise sans rejouer.
      shownCount.current = log.length;
      setQueue([]);
    }
  }, [log]);

  // Anime l'entrée à chaque changement d'event en tête de file.
  const front = queue.length > 0 ? queue[0] : null;
  useEffect(() => {
    if (front === null) return;
    anim.setValue(0);
    const a = Animated.spring(anim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 12,
      bounciness: 8,
    });
    a.start();
    return () => a.stop();
  }, [front, anim]);

  if (front === null) return null;

  const advance = (): void => {
    if (!mounted.current) return;
    setQueue((q) => q.slice(1));
  };

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });
  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  const remaining = queue.length - 1;
  const noop = isNoop(front);

  return (
    <Pressable
      style={styles.overlay}
      onPress={advance}
      accessibilityRole="button"
      accessibilityLabel="Événement suivant"
    >
      <View style={[styles.dim, noop && styles.dimLight]} pointerEvents="none" />

      {noop ? (
        // No-op : mention discrète, sans grand panneau.
        <Animated.View style={[styles.noopChip, { opacity: anim, transform: [{ scale }] }]}>
          <Text style={styles.noopText} numberOfLines={2}>
            {eventText(front, view)}
          </Text>
          <Text style={styles.noopNext}>toucher pour continuer</Text>
        </Animated.View>
      ) : (
        <Animated.View style={[styles.bannerWrap, { opacity: anim, transform: [{ translateY }, { scale }] }]}>
          <View style={styles.banner}>
            <LinearGradient
              colors={['rgba(224,176,74,0.14)', 'rgba(224,176,74,0.03)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <Text style={styles.icon}>{iconFor(front)}</Text>
            <EventBody event={front} view={view} />
            <View style={styles.footer}>
              <Text style={styles.next}>Suivant ›</Text>
              {remaining > 0 && <Text style={styles.count}>+{remaining}</Text>}
            </View>
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
    elevation: 50,
  },
  dim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4,8,14,0.72)',
  },
  dimLight: {
    backgroundColor: 'rgba(4,8,14,0.35)',
  },
  // Panneau sombre premium (events riches)
  bannerWrap: {
    marginHorizontal: 28,
    maxWidth: 380,
    borderRadius: RADIUS.panel,
    borderWidth: 1,
    borderColor: COLORS.gold,
    overflow: 'hidden',
    backgroundColor: 'rgba(13,27,42,0.98)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.6,
    shadowRadius: 14,
    elevation: 14,
  },
  banner: {
    paddingHorizontal: 28,
    paddingVertical: 24,
    alignItems: 'center',
    gap: 12,
    minWidth: 240,
  },
  icon: {
    fontSize: 50,
    textAlign: 'center',
  },
  bodyText: {
    fontFamily: FONTS.body,
    fontSize: 16,
    color: COLORS.parchment,
    textAlign: 'center',
    lineHeight: 23,
  },
  bodyName: {
    fontFamily: FONTS.title,
    color: COLORS.goldBright,
  },
  // GOLD_CHANGED
  goldBody: {
    alignItems: 'center',
    gap: 4,
  },
  affectedName: {
    fontFamily: FONTS.title,
    fontSize: 17,
    color: COLORS.parchment,
    maxWidth: 280,
  },
  goldDelta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  deltaText: {
    fontFamily: FONTS.display,
    fontSize: 44,
    letterSpacing: 1,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },
  deltaGain: {
    color: COLORS.goldBright,
  },
  deltaLoss: {
    color: COLORS.dangerBright,
  },
  coinBig: {
    width: 38,
    height: 38,
  },
  goldTotal: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: COLORS.bone,
  },
  // SWAPPED
  swapBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  swapArrow: {
    fontFamily: FONTS.display,
    fontSize: 26,
    color: COLORS.gold,
  },
  // Pied
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  next: {
    fontFamily: FONTS.title,
    fontSize: 12,
    color: COLORS.gold,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  count: {
    fontFamily: FONTS.title,
    fontSize: 12,
    color: COLORS.bgTop,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  // No-op discret
  noopChip: {
    backgroundColor: 'rgba(20,35,58,0.92)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginHorizontal: 40,
    alignItems: 'center',
    gap: 2,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  noopText: {
    fontFamily: FONTS.body,
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
  },
  noopNext: {
    fontFamily: FONTS.body,
    fontSize: 10,
    color: COLORS.faint,
    fontStyle: 'italic',
  },
});
