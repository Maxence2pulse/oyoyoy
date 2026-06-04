// SeatCard.tsx — Un siège adverse : carte (verso ou perso révélé), nom, or.
//
// Reçoit un `PublicPlayer` (l'info perso/faction est déjà redacted = null si
// cachée). Carte face cachée tant que non révélée ; révélation animée (flip)
// via GameCard. Mort = désaturé + croix. `isActive` → halo doré pulsant.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PublicPlayer } from '@oye/server';
import { characterCard } from '../assets/cards';
import { COLORS } from '../theme';
import { GameCard } from './GameCard';
import { Glow } from './Glow';
import { GoldCounter } from './GoldCounter';

interface SeatCardProps {
  player: PublicPlayer;
  isActive: boolean;
  width?: number;
}

export function SeatCard({ player, isActive, width = 92 }: SeatCardProps): React.JSX.Element {
  const dead = !player.alive;

  return (
    <View style={styles.wrap}>
      <Glow active={isActive && !dead}>
        <GameCard
          source={characterCard(player.character)}
          width={width}
          highlighted={isActive && !dead}
          faded={dead}
        />
        {dead && (
          <View style={styles.deathBadge} pointerEvents="none">
            <Text style={styles.skull}>✝</Text>
          </View>
        )}
      </Glow>

      <Text style={[styles.name, dead && styles.nameDead]} numberOfLines={1}>
        {player.name}
        {player.isBot ? ' •' : ''}
      </Text>

      <GoldCounter value={player.gold} max={player.maxGold} size={13} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 5,
    paddingTop: 8,
  },
  deathBadge: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skull: {
    fontSize: 34,
    color: COLORS.dangerBright,
    textShadowColor: '#000',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  name: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.bone,
    maxWidth: 100,
    textAlign: 'center',
  },
  nameDead: {
    color: COLORS.faint,
  },
});
