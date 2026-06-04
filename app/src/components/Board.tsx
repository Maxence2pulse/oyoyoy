// Board.tsx — Plateau public : les sièges de tous les joueurs.
//
// Affiche la liste des sièges via `seats(view)`. Le siège du joueur dont c'est
// le tour (view.awaiting?.playerId) est mis en évidence. Les infos
// personnage/faction sont affichées uniquement si non-null (déjà redacted par
// le serveur — on ne suppose jamais d'info cachée).

import React from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { seats, type SeatVM } from '@oye/client-core';
import type { PlayerView } from '@oye/server';

interface BoardProps {
  view: PlayerView;
}

interface SeatItemProps {
  seat: SeatVM;
  isCurrentTurn: boolean;
}

function SeatItem({ seat, isCurrentTurn }: SeatItemProps): React.JSX.Element {
  const containerStyle = [
    styles.siège,
    !seat.alive && styles.siègeMort,
    isCurrentTurn && styles.siègeTour,
    seat.isMe && styles.siègeMoi,
  ];

  return (
    <View style={containerStyle}>
      <View style={styles.siègeEnTête}>
        <Text style={[styles.siègeNom, !seat.alive && styles.texteMort]}>
          {seat.name}
          {seat.isMe ? ' (moi)' : ''}
          {seat.isBot ? ' (bot)' : ''}
          {!seat.alive ? ' ✝' : ''}
        </Text>
        {isCurrentTurn && (
          <Text style={styles.indicateurTour}>← tour</Text>
        )}
      </View>

      <View style={styles.siègeDétails}>
        <Text style={[styles.siègeOr, !seat.alive && styles.texteMort]}>
          Or : {seat.gold}/{seat.maxGold}
        </Text>
        <Text style={[styles.siègeCarte, !seat.alive && styles.texteMort]}>
          Perso : {seat.characterName ?? '?'} | Faction : {seat.factionName ?? '?'}
        </Text>
      </View>
    </View>
  );
}

export function Board({ view }: BoardProps): React.JSX.Element {
  const sièges = seats(view);
  const joueurDuTour = view.awaiting?.playerId ?? null;

  return (
    <View style={styles.conteneur}>
      <FlatList
        data={sièges}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <SeatItem
            seat={item}
            isCurrentTurn={item.id === joueurDuTour}
          />
        )}
        scrollEnabled={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: {
    width: '100%',
  },
  siège: {
    backgroundColor: '#16213e',
    borderRadius: 8,
    padding: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#2a3a5e',
  },
  siègeMort: {
    backgroundColor: '#111827',
    borderColor: '#374151',
    opacity: 0.7,
  },
  siègeTour: {
    borderColor: '#f4d03f',
    borderWidth: 2,
  },
  siègeMoi: {
    borderColor: '#3b82f6',
    borderWidth: 2,
  },
  siègeEnTête: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  siègeNom: {
    fontSize: 15,
    fontWeight: '600',
    color: '#e2e8f0',
  },
  siègeDétails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 4,
  },
  siègeOr: {
    fontSize: 13,
    color: '#f4d03f',
  },
  siègeCarte: {
    fontSize: 12,
    color: '#94a3b8',
    flexShrink: 1,
  },
  texteMort: {
    color: '#6b7280',
  },
  indicateurTour: {
    fontSize: 12,
    color: '#f4d03f',
    fontStyle: 'italic',
  },
});
