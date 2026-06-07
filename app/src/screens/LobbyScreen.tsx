// LobbyScreen.tsx — Salle d'attente : code partageable, joueurs connectés,
// l'hôte complète avec des bots et lance la partie.

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Avatar } from '../components/Avatar';
import { PrimaryButton } from '../components/PrimaryButton';
import { COLORS, FONTS, RADIUS } from '../theme';
import type { LobbyInfo } from '../net/useGame';

const MIN_PLAYERS = 7;
const MAX_PLAYERS = 20;

interface LobbyScreenProps {
  lobby: LobbyInfo;
  avatars?: Record<string, string>;
  myId: string | null;
  isHost: boolean;
  onStart: (fillTo: number) => void;
  onLeave: () => void;
}

export function LobbyScreen({ lobby, avatars = {}, myId, isHost, onStart, onLeave }: LobbyScreenProps): React.JSX.Element {
  const humans = lobby.players.length;
  const floor = Math.max(MIN_PLAYERS, humans);
  const [target, setTarget] = useState(floor);
  // Le plancher peut monter si d'autres rejoignent : on s'y recale.
  const effTarget = Math.min(MAX_PLAYERS, Math.max(target, floor));
  const bots = Math.max(0, effTarget - humans);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.kicker}>Code de la partie</Text>
        <Text style={styles.code}>{lobby.code}</Text>
        <Text style={styles.hint}>Partage ce code pour que les autres rejoignent.</Text>
      </View>

      <View style={styles.playersBox}>
        <Text style={styles.playersTitle}>
          {humans} joueur{humans > 1 ? 's' : ''} connecté{humans > 1 ? 's' : ''}
        </Text>
        <ScrollView contentContainerStyle={styles.playersList} style={{ flexGrow: 0 }}>
          {lobby.players.map((p) => (
            <View key={p.id} style={styles.playerRow}>
              <Avatar uri={avatars[p.id] ?? p.avatar ?? null} size={36} name={p.name} ringWidth={1.5} />
              <Text style={styles.playerName} numberOfLines={1}>
                {p.name}
                {p.id === myId ? ' (toi)' : ''}
              </Text>
              {p.id === lobby.hostId && <Icon name="crown" size={18} color={COLORS.goldBright} />}
            </View>
          ))}
        </ScrollView>
      </View>

      <View style={styles.actions}>
        {isHost ? (
          <>
            <View style={styles.botRow}>
              <Text style={styles.botLabel}>Compléter à</Text>
              <Pressable onPress={() => setTarget((t) => Math.max(floor, Math.max(MIN_PLAYERS, t - 1)))} style={styles.stepBtn} accessibilityRole="button">
                <Icon name="minus" size={20} color={COLORS.goldBright} />
              </Pressable>
              <Text style={styles.botCount}>{effTarget}</Text>
              <Pressable onPress={() => setTarget((t) => Math.min(MAX_PLAYERS, Math.max(t, floor) + 1))} style={styles.stepBtn} accessibilityRole="button">
                <Icon name="plus" size={20} color={COLORS.goldBright} />
              </Pressable>
              <Text style={styles.botLabel}>joueurs{bots > 0 ? ` (${bots} bot${bots > 1 ? 's' : ''})` : ''}</Text>
            </View>
            <PrimaryButton label="Commencer la partie" onPress={() => onStart(effTarget)} />
          </>
        ) : (
          <View style={styles.waiting}>
            <Icon name="timer-sand" size={20} color={COLORS.gold} />
            <Text style={styles.waitingText}>En attente de l'hôte…</Text>
          </View>
        )}

        <Pressable onPress={onLeave} accessibilityRole="button" style={styles.leave}>
          <Text style={styles.leaveText}>Quitter</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingTop: 24 },
  header: { alignItems: 'center', paddingHorizontal: 24 },
  kicker: { fontFamily: FONTS.label, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', color: COLORS.muted },
  code: {
    fontFamily: FONTS.display, fontSize: 56, letterSpacing: 10, color: COLORS.goldBright, marginTop: 6,
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 14,
  },
  hint: { fontFamily: FONTS.body, fontSize: 12.5, color: COLORS.muted, marginTop: 8, textAlign: 'center' },
  playersBox: { flex: 1, marginTop: 24, paddingHorizontal: 24 },
  playersTitle: { fontFamily: FONTS.title, fontSize: 15, color: COLORS.cream, marginBottom: 10 },
  playersList: { gap: 8, paddingBottom: 10 },
  playerRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderWidth: 1, borderColor: COLORS.border, borderRadius: 10,
    paddingVertical: 10, paddingHorizontal: 12, backgroundColor: 'rgba(12,25,34,0.5)',
  },
  playerName: { fontFamily: FONTS.body, fontSize: 15, color: COLORS.bone, flex: 1 },
  actions: { paddingHorizontal: 24, paddingBottom: 30, gap: 12 },
  botRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  botLabel: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.cream },
  stepBtn: {
    width: 38, height: 38, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: COLORS.gold,
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(200,162,76,0.12)',
  },
  botCount: { fontFamily: FONTS.title, fontSize: 22, color: COLORS.goldBright, minWidth: 30, textAlign: 'center' },
  waiting: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 },
  waitingText: { fontFamily: FONTS.title, fontSize: 15, color: COLORS.gold },
  leave: { alignItems: 'center', paddingVertical: 10 },
  leaveText: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.muted, textDecorationLine: 'underline' },
});
