// LobbyScreen.tsx — Lobby : titre héroïque, statut, joueurs présents, démarrage.
//
// Affiché tant qu'aucune vue de partie n'existe (state.view === null). Démarre
// avec remplissage de bots (fillTo=7). Le pseudo est fixé en amont (App.tsx).

import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { ClientMessage } from '@oye/client-core';
import type { PlayerView } from '@oye/server';
import { CARD_BACK } from '../assets/cards';
import { GameCard } from '../components/GameCard';
import { COLORS, FONTS, RADIUS } from '../theme';

interface LobbyScreenProps {
  view: PlayerView | null;
  lastError: string | null;
  connected: boolean;
  send: (msg: ClientMessage) => void;
}

type StatusKind = 'on' | 'connecting' | 'error';

function StatusPill({ connected, error }: { connected: boolean; error: boolean }): React.JSX.Element {
  const kind: StatusKind = error ? 'error' : connected ? 'on' : 'connecting';
  const label = kind === 'on' ? 'Connecté' : kind === 'error' ? 'Erreur' : 'Connexion…';
  const dotColor =
    kind === 'on' ? COLORS.success : kind === 'error' ? COLORS.dangerBright : COLORS.gold;

  // Pulsation du point quand on se connecte.
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (kind !== 'connecting') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [kind, pulse]);
  const dotOpacity = kind === 'connecting' ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) : 1;

  return (
    <View style={styles.pill}>
      <Animated.View style={[styles.dot, { backgroundColor: dotColor, opacity: dotOpacity }]} />
      <Text style={styles.pillText}>{label}</Text>
    </View>
  );
}

function StartButton({ disabled, onPress }: { disabled: boolean; onPress: () => void }): React.JSX.Element {
  const scale = useRef(new Animated.Value(1)).current;
  const press = (to: number): void => {
    Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 50, bounciness: 6 }).start();
  };
  return (
    <Animated.View style={[styles.startWrap, { transform: [{ scale }] }, disabled && styles.startDisabled]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => !disabled && press(0.96)}
        onPressOut={() => press(1)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel="Démarrer la partie"
      >
        <LinearGradient
          colors={['#f4d03f', '#e0b04a', '#b88a2e']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.start}
        >
          <Text style={styles.startText}>Démarrer la partie</Text>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

export function LobbyScreen({ view, lastError, connected, send }: LobbyScreenProps): React.JSX.Element {
  const joueurs = view?.players ?? [];

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <Text style={styles.title}>⚓ Oye, oye, oye !</Text>
      <Text style={styles.subtitle}>Jeu de société — l'application est le Maître du Jeu</Text>

      <StatusPill connected={connected} error={lastError !== null && !connected} />

      {lastError !== null && (
        <View style={styles.errorToast}>
          <Text style={styles.errorText}>{lastError}</Text>
        </View>
      )}

      {joueurs.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>À bord ({joueurs.length})</Text>
          <View style={styles.miniRow}>
            {joueurs.map((j) => (
              <View key={j.id} style={styles.mini}>
                <GameCard source={CARD_BACK} width={52} />
                <Text style={styles.miniName} numberOfLines={1}>
                  {j.name}
                  {j.isBot ? ' •' : ''}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      <StartButton
        disabled={!connected}
        onPress={() => send({ type: 'start', fillTo: 7 })}
      />

      {!connected && lastError === null && (
        <Text style={styles.waiting}>En attente de la connexion au serveur…</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    padding: 24,
    alignItems: 'center',
    gap: 18,
    minHeight: '100%',
    justifyContent: 'center',
  },
  title: {
    fontSize: 34,
    fontFamily: FONTS.display,
    color: COLORS.goldBright,
    textAlign: 'center',
    letterSpacing: 1,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.bone,
    textAlign: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.panel,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 999,
  },
  pillText: {
    color: COLORS.parchment,
    fontSize: 13,
    fontWeight: '700',
  },
  errorToast: {
    backgroundColor: '#2a1014',
    borderRadius: RADIUS.panel,
    padding: 12,
    width: '100%',
    borderWidth: 1,
    borderColor: COLORS.danger,
  },
  errorText: {
    color: COLORS.dangerBright,
    fontSize: 14,
    textAlign: 'center',
  },
  section: {
    backgroundColor: COLORS.panel,
    borderRadius: RADIUS.panel,
    padding: 16,
    width: '100%',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.muted,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  miniRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'center',
  },
  mini: {
    alignItems: 'center',
    gap: 4,
    width: 56,
  },
  miniName: {
    fontSize: 10,
    color: COLORS.bone,
    textAlign: 'center',
  },
  startWrap: {
    width: '100%',
    borderRadius: RADIUS.panel,
    shadowColor: COLORS.goldBright,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
  startDisabled: {
    opacity: 0.5,
  },
  start: {
    borderRadius: RADIUS.panel,
    paddingVertical: 16,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#f8e3a0',
  },
  startText: {
    fontSize: 17,
    fontFamily: FONTS.title,
    color: '#2a1d05',
    letterSpacing: 0.5,
  },
  waiting: {
    fontSize: 13,
    color: COLORS.faint,
    fontStyle: 'italic',
    textAlign: 'center',
  },
});
