// ActionFeed.tsx — Narration animée des événements, un à la fois, clic-pour-avancer.
//
// Présente les NOUVEAUX events de `view.log` un par un, au centre, avec une
// icône (emoji) + le texte FR de `eventText`. Tap n'importe où sur l'overlay =
// event suivant ; quand la file est vide, l'overlay disparaît.
//
// NOTE (multijoueur) : ce séquencement est purement LOCAL — il rythme l'affichage
// sur CE client uniquement, il ne bloque PAS le serveur ni les autres joueurs.
// Acceptable pour l'instant.
//
// Robustesse : à la première vue reçue, on initialise `shownCount` à la longueur
// du log (on ne rejoue pas tout l'historique au join). On garde contre le
// démontage et les logs vides.

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { eventText } from '@oye/client-core';
import type { PlayerView, PublicEvent } from '@oye/server';
import { COLORS, RADIUS } from '../theme';

interface ActionFeedProps {
  view: PlayerView;
}

/** Emoji par type d'event (défaut ⚓). Couvre les types saillants. */
function iconFor(event: PublicEvent): string {
  switch (event.type) {
    case 'GOLD_CHANGED':
      // Gain vs perte selon le delta.
      return event.delta >= 0 ? '💰' : '💸';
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
      return '🌀';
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

  return (
    <Pressable
      style={styles.overlay}
      onPress={advance}
      accessibilityRole="button"
      accessibilityLabel="Événement suivant"
    >
      <View style={styles.dim} pointerEvents="none" />
      <Animated.View
        style={[styles.banner, { opacity: anim, transform: [{ translateY }, { scale }] }]}
      >
        <Text style={styles.icon}>{iconFor(front)}</Text>
        <Text style={styles.text} numberOfLines={4}>
          {eventText(front, view)}
        </Text>
        <View style={styles.footer}>
          <Text style={styles.next}>Suivant ›</Text>
          {remaining > 0 && <Text style={styles.count}>+{remaining}</Text>}
        </View>
      </Animated.View>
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
  banner: {
    backgroundColor: COLORS.panelRaised,
    borderRadius: RADIUS.panel,
    paddingHorizontal: 24,
    paddingVertical: 22,
    marginHorizontal: 28,
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderColor: COLORS.borderGold,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.6,
    shadowRadius: 14,
    elevation: 14,
    maxWidth: 360,
  },
  icon: {
    fontSize: 52,
    textAlign: 'center',
  },
  text: {
    fontSize: 16,
    color: COLORS.parchment,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 22,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  next: {
    fontSize: 13,
    color: COLORS.gold,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  count: {
    fontSize: 12,
    color: COLORS.muted,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.35)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
});
