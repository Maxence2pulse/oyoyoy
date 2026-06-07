// MyCard.tsx — Ma grande Carte Personnage (art, halo de faction), tappable (zoom).
//
// Jamais redacted pour soi. Réduite à la carte elle-même : la faction, la piste
// d'or et le « ? » sont gérés par l'écran (mise en page du bas). Les éventuels
// personnages hérités (Héritage Maudit) sont rappelés en petites pastilles.

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { characterName } from '@oye/client-core';
import type { PlayerView } from '@oye/server';
import { characterCard } from '../assets/cards';
import { COLORS, FACTION_COLORS, FONTS, RADIUS } from '../theme';
import { GameCard } from './GameCard';

interface MyCardProps {
  view: PlayerView;
  width: number;
  /** Tap sur la carte → vue zoomée (gérée par le parent). */
  onPress: () => void;
}

function MyCardImpl({ view, width, onPress }: MyCardProps): React.JSX.Element {
  const me = view.players.find((p) => p.id === view.me);
  const dead = me !== undefined && !me.alive;
  const inherited = view.myInheritedCharacters.map((id) => characterName(id));
  const factionColor = FACTION_COLORS[view.myFaction] ?? COLORS.gold;

  return (
    <View style={styles.wrap}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Ma carte">
        <View style={[styles.glow, { shadowColor: factionColor }]}>
          <GameCard source={characterCard(view.myCharacter)} width={width} highlighted faded={dead} />
        </View>
      </Pressable>

      {inherited.length > 0 && (
        <View style={styles.chips}>
          {inherited.map((nom, i) => (
            <View key={i} style={styles.chip}>
              <Text style={styles.chipText}>{nom}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export const MyCard = React.memo(MyCardImpl);

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 6,
  },
  glow: {
    borderRadius: RADIUS.card,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 18,
    elevation: 12,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  chip: {
    backgroundColor: COLORS.panelRaised,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: COLORS.borderGold,
  },
  chipText: {
    color: COLORS.bone,
    fontFamily: FONTS.body,
    fontSize: 11,
  },
});
