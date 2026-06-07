// PlancheScreen.tsx — Écran dédié au vote (phase PLANCHE) : « marcher sur la planche ».
//
// Ambiance nocturne en mer : lune, vagues, et une vraie planche en bois sur
// laquelle se tiennent les condamnés. Le plus voté est au bout, penché, halo
// rouge (« par-dessus bord »). Le vote lui-même passe par la barre d'actions.

import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { votePanel } from '@oye/client-core';
import type { ClientMessage } from '@oye/client-core';
import type { PlayerView, PublicPlayer } from '@oye/server';
import { characterCard, COIN } from '../assets/cards';
import { COLORS, FONTS, RADIUS } from '../theme';
import { GameCard } from './../components/GameCard';
import { ActionBar } from '../components/ActionBar';
import { DeadView } from '../components/DeadView';
import { Avatar } from '../components/Avatar';
import { botFaceFor } from '../assets/botFaces';
import { Image } from 'expo-image';

interface PlancheScreenProps {
  view: PlayerView;
  send: (msg: ClientMessage) => void;
  /** Avatars (selfies) keyés par id de joueur. */
  avatars?: Record<string, string>;
}

export function PlancheScreen({ view, send, avatars = {} }: PlancheScreenProps): React.JSX.Element {
  const panel = votePanel(view);
  const cost = panel?.cost ?? 1;
  const votesByName = new Map((panel?.tally ?? []).map((t) => [t.name, t.votes]));
  const maxVotes = (panel?.tally ?? []).reduce((m, t) => Math.max(m, t.votes), 0);

  const me = view.players.find((p) => p.id === view.me);
  const dead = me !== undefined && !me.alive;
  const candidates = view.players.filter((p) => p.alive);

  return (
    <View style={styles.root}>
      {/* Fond nuit + mer */}
      <LinearGradient
        colors={['#0a1622', '#0b1a28', '#0c2030', '#08161f']}
        locations={[0, 0.4, 0.58, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={styles.moon} pointerEvents="none" />
      <Svg style={styles.waves} viewBox="0 0 500 80" preserveAspectRatio="none" pointerEvents="none">
        <Path d="M0 30 Q60 12 120 30 T240 30 T360 30 T480 30 T600 30 V80 H0Z" fill="#10394f" opacity={0.55} />
        <Path d="M0 40 Q70 22 140 40 T280 40 T420 40 T560 40 V80 H0Z" fill="#0c2c3f" opacity={0.8} />
        <Path d="M0 54 H600 V80 H0Z" fill="#071019" />
      </Svg>

      {/* En-tête */}
      <View style={styles.head}>
        <Text style={styles.title}>LA PLANCHE</Text>
        <View style={styles.rule} />
        <Text style={styles.sub}>Qui jette-t-on aux requins ?</Text>
        <View style={styles.costPill}>
          <Image source={COIN} style={styles.costCoin} contentFit="contain" />
          <Text style={styles.costText}>Voter coûte {cost} or</Text>
        </View>
      </View>

      {/* Condamnés sur la planche */}
      <View style={styles.plankZone}>
        <View style={styles.plank} pointerEvents="none" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.convicts}
        >
          {candidates.map((p) => (
            <Convict
              key={p.id}
              player={p}
              avatar={avatars[p.id] ?? null}
              votes={votesByName.get(p.name) ?? 0}
              leading={maxVotes > 0 && (votesByName.get(p.name) ?? 0) === maxVotes}
            />
          ))}
        </ScrollView>
      </View>

      {/* Vote (ou vue mort) + actions */}
      <View style={styles.bottom}>
        {dead && <DeadView view={view} />}
        <ActionBar view={view} send={send} avatars={avatars} />
      </View>
    </View>
  );
}

function Convict({
  player,
  avatar,
  votes,
  leading,
}: {
  player: PublicPlayer;
  avatar: string | null;
  votes: number;
  leading: boolean;
}): React.JSX.Element {
  const pips = Math.max(votes, 0);
  const botSrc = !avatar && player.isBot ? botFaceFor(player.id) : null;
  return (
    <View style={[styles.convict, leading && styles.convictLeading]}>
      {leading && (
        <View style={styles.outTag}>
          <Text style={styles.outTagText}>Par-dessus bord</Text>
        </View>
      )}
      <View style={styles.pips}>
        {Array.from({ length: Math.max(pips, 1) }).map((_, i) => (
          <View key={i} style={[styles.pip, i < pips && styles.pipOn]} />
        ))}
      </View>
      <View style={[styles.convictCardWrap, leading && styles.convictCardLeading]}>
        <GameCard source={characterCard(player.character)} width={78} highlighted={leading} faded={!player.alive} />
        {/* Visage épinglé : qui est ce condamné. */}
        <View style={styles.convictFace} pointerEvents="none">
          <Avatar uri={avatar} source={botSrc} size={34} name={player.name} ring={leading ? COLORS.dangerBright : COLORS.goldBright} ringWidth={2} />
        </View>
      </View>
      <Text style={[styles.convictName, leading && styles.convictNameLeading]} numberOfLines={1}>
        {player.name}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: 12,
  },
  moon: {
    position: 'absolute',
    top: 8,
    alignSelf: 'center',
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#e9e3d0',
    shadowColor: '#e9e3d0',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 34,
    elevation: 6,
  },
  waves: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 220,
  },
  head: {
    alignItems: 'center',
    marginTop: 78,
    gap: 8,
  },
  title: {
    fontFamily: FONTS.display,
    fontSize: 30,
    letterSpacing: 5,
    color: COLORS.cream,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 14,
  },
  rule: {
    width: 118,
    height: 1,
    backgroundColor: COLORS.danger,
    opacity: 0.8,
  },
  sub: {
    fontFamily: FONTS.body,
    fontSize: 12.5,
    color: COLORS.muted,
  },
  costPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    paddingHorizontal: 13,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(200,162,76,0.3)',
    backgroundColor: 'rgba(10,18,26,0.5)',
  },
  costCoin: { width: 14, height: 14 },
  costText: { fontFamily: FONTS.bodyBold, fontSize: 12, color: COLORS.goldBright },

  plankZone: {
    flex: 1,
    justifyContent: 'center',
  },
  plank: {
    position: 'absolute',
    left: -12,
    right: -12,
    height: 30,
    bottom: 44,
    backgroundColor: '#56381f',
    borderTopWidth: 2,
    borderTopColor: '#835f38',
    borderBottomWidth: 3,
    borderBottomColor: '#2f1f10',
    transform: [{ rotate: '-0.6deg' }],
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 18,
  },
  convicts: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 14,
    paddingHorizontal: 8,
    paddingBottom: 56,
  },
  convict: {
    alignItems: 'center',
    gap: 7,
  },
  convictLeading: {
    transform: [{ translateY: 6 }, { rotate: '6deg' }],
  },
  outTag: {
    backgroundColor: COLORS.danger,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
  },
  outTagText: {
    fontFamily: FONTS.label,
    fontSize: 9,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: '#fff',
  },
  pips: {
    flexDirection: 'row',
    gap: 4,
    minHeight: 9,
  },
  pip: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(231,205,134,0.22)',
  },
  pipOn: {
    backgroundColor: COLORS.goldBright,
  },
  convictCardWrap: {
    borderRadius: RADIUS.card,
  },
  convictFace: {
    position: 'absolute',
    top: -8,
    left: -8,
  },
  convictCardLeading: {
    shadowColor: COLORS.danger,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 18,
  },
  convictName: {
    fontFamily: FONTS.body,
    fontSize: 11.5,
    color: COLORS.cream,
  },
  convictNameLeading: {
    color: '#e8b4ab',
  },
  bottom: {
    gap: 10,
    paddingBottom: 6,
  },
});
