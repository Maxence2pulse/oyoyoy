// MyCard.tsx — Ma grande Carte Personnage : art, ruban de faction, or, hérités.
//
// La vue n'est jamais redacted pour soi (myCharacter / myFaction non-null).
// Carte STATIQUE (plus de flottement) ; reste tappable pour le zoom. Or animé
// via GoldCounter. Titres en Cinzel (DA gravée).

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { characterName, factionName } from '@oye/client-core';
import type { PlayerView } from '@oye/server';
import { characterCard } from '../assets/cards';
import { COLORS, FACTION_COLORS, FONTS, RADIUS } from '../theme';
import { GameCard } from './GameCard';
import { GoldCounter } from './GoldCounter';

interface MyCardProps {
  view: PlayerView;
  width?: number;
  /** Tap sur la carte → vue zoomée (gérée par le parent). */
  onPress?: () => void;
}

export function MyCard({ view, width = 180, onPress }: MyCardProps): React.JSX.Element {
  const moi = view.players.find((p) => p.id === view.me);
  const or = moi?.gold ?? 0;
  const orMax = moi?.maxGold ?? 0;
  const hérités = view.myInheritedCharacters.map((id) => characterName(id));

  const factionColor = FACTION_COLORS[view.myFaction] ?? COLORS.gold;

  return (
    <View style={styles.wrap}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Ma carte">
        <GameCard source={characterCard(view.myCharacter)} width={width} highlighted />
        {/* Ruban de faction */}
        <View style={[styles.ribbon, { backgroundColor: factionColor }]}>
          <Text style={styles.ribbonText} numberOfLines={1}>
            {factionName(view.myFaction)}
          </Text>
        </View>
      </Pressable>

      <Text style={styles.charName}>{characterName(view.myCharacter)}</Text>

      <View style={styles.goldRow}>
        <GoldCounter value={or} max={orMax} size={20} />
      </View>

      {hérités.length > 0 && (
        <View style={styles.chips}>
          {hérités.map((nom, i) => (
            <View key={i} style={styles.chip}>
              <Text style={styles.chipText}>{nom}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 8,
  },
  ribbon: {
    position: 'absolute',
    bottom: 10,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: 'rgba(245,230,200,0.35)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
  },
  ribbonText: {
    color: COLORS.parchment,
    fontFamily: FONTS.title,
    fontSize: 13,
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  charName: {
    color: COLORS.goldBright,
    fontFamily: FONTS.display,
    fontSize: 18,
    letterSpacing: 0.5,
  },
  goldRow: {
    alignItems: 'center',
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
