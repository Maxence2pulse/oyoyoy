// SeatCard.tsx — Un siège adverse : carte (verso ou perso révélé), nom, or.
//
// Reçoit un `PublicPlayer` (l'info perso/faction est déjà redacted = null si
// cachée). Carte face cachée tant que non révélée ; révélation animée (flip)
// via GameCard. Mort = désaturé + croix. `isActive` → halo doré pulsant.

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicPlayer } from '@oye/server';
import { characterCard } from '../assets/cards';
import { COLORS, FONTS } from '../theme';
import { GameCard } from './GameCard';
import { Glow } from './Glow';
import { GoldCounter } from './GoldCounter';

interface SeatCardProps {
  player: PublicPlayer;
  isActive: boolean;
  width?: number;
  /** Tap sur la carte → vue zoomée (gérée par le parent). */
  onPress?: () => void;
}

export function SeatCard({
  player,
  isActive,
  width = 116,
  onPress,
}: SeatCardProps): React.JSX.Element {
  const dead = !player.alive;
  // Taille du nom/or proportionnelle à la carte (carte plus grande → libellés lisibles).
  const nameSize = width >= 100 ? 13 : 11;
  const goldSize = width >= 100 ? 14 : 12;

  return (
    <View style={styles.wrap}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={player.name}>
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
      </Pressable>

      <Text
        style={[styles.name, { fontSize: nameSize, maxWidth: width + 8 }, dead && styles.nameDead]}
        numberOfLines={1}
      >
        {player.name}
        {player.isBot ? ' •' : ''}
      </Text>

      <GoldCounter value={player.gold} max={player.maxGold} size={goldSize} />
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
    fontFamily: FONTS.title,
    color: COLORS.bone,
    textAlign: 'center',
  },
  nameDead: {
    color: COLORS.faint,
  },
});
