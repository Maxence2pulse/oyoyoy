// VotePanel.tsx — Panneau de la Planche : coût + décompte des voix (barres animées).
//
// Visible seulement quand votePanel(view) est non-null. Les actions de vote
// passent par ActionBar. Barres animées en Moti (largeur proportionnelle aux
// voix). Aucun emoji : icône ancre via le wrapper Icon.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MotiView } from 'moti';
import { votePanel } from '@oye/client-core';
import type { PlayerView } from '@oye/server';
import { COLORS, FONTS, RADIUS } from '../theme';
import { Icon } from './Icon';

interface VotePanelProps {
  view: PlayerView;
}

export function VotePanel({ view }: VotePanelProps): React.JSX.Element | null {
  const panneau = votePanel(view);
  if (panneau === null) return null;

  const maxVotes = panneau.tally.reduce((m, t) => Math.max(m, t.votes), 0) || 1;

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Icon name="sword-cross" size={17} color={COLORS.dangerBright} />
          <Text style={styles.title}>La Planche</Text>
        </View>
        <Text style={styles.cost}>Vote : {panneau.cost} or</Text>
      </View>

      {panneau.tally.length === 0 ? (
        <Text style={styles.empty}>Aucun vote déclaré pour l'instant.</Text>
      ) : (
        <View style={styles.tally}>
          {panneau.tally.map((ligne, i) => (
            <View key={i} style={styles.line}>
              <Text style={styles.target} numberOfLines={1}>
                {ligne.name}
              </Text>
              <View style={styles.barTrack}>
                <MotiView
                  animate={{ width: `${(ligne.votes / maxVotes) * 100}%` }}
                  transition={{ type: 'timing', duration: 420 }}
                  style={styles.barFill}
                />
              </View>
              <Text style={styles.votes}>{ligne.votes}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: '#2a1014',
    borderRadius: RADIUS.panel,
    padding: 14,
    borderWidth: 1.5,
    borderColor: COLORS.danger,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 16,
    fontFamily: FONTS.title,
    color: COLORS.dangerBright,
    letterSpacing: 0.5,
  },
  cost: {
    fontSize: 13,
    color: COLORS.gold,
    fontFamily: FONTS.title,
  },
  empty: {
    fontSize: 13,
    color: COLORS.muted,
    fontStyle: 'italic',
  },
  tally: {
    gap: 8,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  target: {
    width: 90,
    fontSize: 13,
    color: COLORS.parchment,
    fontFamily: FONTS.body,
  },
  barTrack: {
    flex: 1,
    height: 10,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(0,0,0,0.4)',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.dangerBright,
  },
  votes: {
    width: 22,
    textAlign: 'right',
    fontSize: 14,
    color: COLORS.goldBright,
    fontFamily: FONTS.title,
  },
});
