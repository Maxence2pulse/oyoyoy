// TargetPicker.tsx — Sélecteur de cible pour une action groupée par verbe.
//
// La plupart des actions ont UNE cible (Charmeur, Médecin…). Certaines en ont
// DEUX, comme la Sirène : « qui charmer » PUIS « contre qui le forcer à voter ».
// Pour celles-ci, le sélecteur fonctionne en DEUX étapes (cible principale →
// cible secondaire), en lisant la cible secondaire directement dans l'action.
//
// Feuille modale (dark + or + Cinzel). Animation native. Défensif.

import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { nameOf, type ActionGroup, type ActionOption } from '@oye/client-core';
import type { Action } from '@oye/engine';
import type { PlayerView } from '@oye/server';
import { characterCard, COIN } from '../assets/cards';
import { COLORS, FONTS, RADIUS } from '../theme';
import { Avatar } from './Avatar';
import { botFaceFor } from '../assets/botFaces';

interface TargetPickerProps {
  /** Groupe en cours de sélection, ou null pour fermer. */
  group: ActionGroup | null;
  view: PlayerView;
  /** Avatars (selfies) keyés par id de joueur. */
  avatars?: Record<string, string>;
  onSelect: (action: Action) => void;
  onClose: () => void;
}

/** Cible SECONDAIRE d'une action (ex. Sirène : contre qui voter), ou null. */
function secondaryOf(action: Action, view: PlayerView): { id: string; label: string } | null {
  if (action.type === 'SIRENE_CHARM') {
    return { id: action.voteTargetId, label: nameOf(view, action.voteTargetId) };
  }
  return null;
}

export function TargetPicker({ group, view, avatars = {}, onSelect, onClose }: TargetPickerProps): React.JSX.Element {
  const anim = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = React.useState<ActionGroup | null>(group);
  // Cible principale choisie (pour les actions à deux cibles, ex. Sirène).
  const [primaryId, setPrimaryId] = React.useState<string | null>(null);

  useEffect(() => {
    if (group !== null) {
      setShown(group);
      setPrimaryId(null);
      anim.setValue(0);
      const a = Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 5 });
      a.start();
      return () => a.stop();
    }
    const a = Animated.timing(anim, { toValue: 0, duration: 160, useNativeDriver: true });
    a.start(({ finished }) => {
      if (finished) {
        setShown(null);
        setPrimaryId(null);
      }
    });
    return () => a.stop();
  }, [group, anim]);

  const visible = group !== null || shown !== null;
  if (!visible || shown === null) {
    return <Modal visible={false} transparent onRequestClose={onClose} />;
  }

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [40, 0] });

  // L'action a-t-elle une cible secondaire (Sirène) ?
  const twoLevel = shown.options.some((o) => secondaryOf(o.action, view) !== null);

  // Étape 1 : cibles principales (dédupliquées par targetId). Étape 2 : cibles
  // secondaires pour la principale choisie.
  let title = shown.verb;
  let subtitle: string | null = null;
  // `playerId` permet d'afficher la carte + l'or du joueur ciblé sur la ligne.
  let rows: { key: string; label: string; playerId: string | null; onPress: () => void }[];

  if (twoLevel && primaryId === null) {
    // Étape 1 — choisir QUI charmer (dédup).
    const seen = new Set<string | null>();
    const primaries: ActionOption[] = [];
    for (const o of shown.options) {
      if (!seen.has(o.targetId)) {
        seen.add(o.targetId);
        primaries.push(o);
      }
    }
    rows = primaries.map((o) => {
      const subs = shown.options.filter((x) => x.targetId === o.targetId);
      return {
        key: o.targetId ?? o.targetLabel ?? 'none',
        label: o.targetLabel ?? shown.verb,
        playerId: o.targetId,
        onPress: () => {
          if (subs.length === 1) onSelect(subs[0]!.action);
          else setPrimaryId(o.targetId);
        },
      };
    });
  } else if (twoLevel) {
    // Étape 2 — contre qui le charmé votera.
    const chosen = shown.options.find((o) => o.targetId === primaryId);
    title = chosen?.targetLabel ?? shown.verb;
    subtitle = 'Forcé à voter contre…';
    rows = shown.options
      .filter((o) => o.targetId === primaryId)
      .map((o, i) => {
        const sec = secondaryOf(o.action, view);
        return {
          key: `${sec?.id ?? 'x'}-${i}`,
          label: sec?.label ?? '?',
          playerId: sec?.id ?? null,
          onPress: () => onSelect(o.action),
        };
      });
  } else {
    // Cas standard : une cible.
    rows = shown.options.map((o, i) => ({
      key: `${o.targetId ?? 'none'}-${i}`,
      label: o.targetLabel ?? shown.verb,
      playerId: o.targetId,
      onPress: () => onSelect(o.action),
    }));
  }

  return (
    <Modal visible transparent statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button">
        <Animated.View style={[styles.backdropTint, { opacity: anim }]} />
        <Animated.View style={[styles.sheetWrap, { opacity: anim, transform: [{ translateY }] }]}>
          <Pressable onPress={() => undefined} style={styles.sheet} accessibilityRole="none">
            <LinearGradient
              colors={['rgba(224,176,74,0.12)', 'rgba(224,176,74,0.02)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <Text style={styles.title} numberOfLines={2}>
              {title}
            </Text>
            {subtitle !== null && <Text style={styles.subtitle}>{subtitle}</Text>}

            <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
              {rows.map((r) => {
                const p = r.playerId !== null ? view.players.find((x) => x.id === r.playerId) : undefined;
                return (
                  <Pressable
                    key={r.key}
                    onPress={r.onPress}
                    style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                    accessibilityRole="button"
                    accessibilityLabel={r.label}
                  >
                    {p !== undefined && (
                      <>
                        {/* Visage du joueur : on sait à qui on a affaire. */}
                        <Avatar
                          uri={avatars[p.id] ?? null}
                          source={!avatars[p.id] && p.isBot ? botFaceFor(p.id) : null}
                          size={40}
                          name={p.name}
                          ringWidth={1.5}
                        />
                        <Image
                          source={characterCard(p.character)}
                          style={styles.thumb}
                          contentFit="cover"
                        />
                      </>
                    )}
                    <Text style={styles.rowText} numberOfLines={1}>
                      {r.label}
                    </Text>
                    {p !== undefined && (
                      <View style={styles.goldMini}>
                        <Image source={COIN} style={styles.goldCoin} contentFit="contain" />
                        <Text style={styles.goldNum}>{p.gold}</Text>
                        <Text style={styles.goldMax}>/{p.maxGold}</Text>
                      </View>
                    )}
                    <Text style={styles.chevron}>›</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Pressable
              onPress={() => (twoLevel && primaryId !== null ? setPrimaryId(null) : onClose())}
              style={({ pressed }) => [styles.cancel, pressed && styles.cancelPressed]}
              accessibilityRole="button"
              accessibilityLabel={twoLevel && primaryId !== null ? 'Retour' : 'Annuler'}
            >
              <Text style={styles.cancelText}>
                {twoLevel && primaryId !== null ? 'Retour' : 'Annuler'}
              </Text>
            </Pressable>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  backdropTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4,8,14,0.82)',
  },
  sheetWrap: {
    width: '100%',
    paddingHorizontal: 14,
    paddingBottom: 28,
  },
  sheet: {
    borderRadius: RADIUS.panel,
    backgroundColor: 'rgba(13,27,42,0.98)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    overflow: 'hidden',
    paddingTop: 18,
    paddingBottom: 14,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 16,
  },
  title: {
    fontFamily: FONTS.title,
    fontSize: 18,
    color: COLORS.goldBright,
    textAlign: 'center',
    letterSpacing: 1,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: FONTS.body,
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
    marginBottom: 10,
  },
  list: {
    maxHeight: 320,
  },
  listContent: {
    gap: 8,
    paddingTop: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.panelRaised,
    borderWidth: 1,
    borderColor: COLORS.borderGold,
  },
  rowPressed: {
    backgroundColor: '#23375a',
    borderColor: COLORS.gold,
  },
  thumb: {
    width: 36,
    height: 50,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.goldDim,
  },
  rowText: {
    flex: 1,
    fontFamily: FONTS.title,
    fontSize: 15,
    color: COLORS.parchment,
  },
  goldMini: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginRight: 8,
  },
  goldCoin: {
    width: 15,
    height: 15,
  },
  goldNum: {
    fontFamily: FONTS.bodyBold,
    fontSize: 14,
    color: COLORS.goldBright,
  },
  goldMax: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: COLORS.faint,
  },
  chevron: {
    fontFamily: FONTS.title,
    fontSize: 20,
    color: COLORS.gold,
    marginLeft: 10,
  },
  cancel: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: RADIUS.card,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cancelPressed: {
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  cancelText: {
    fontFamily: FONTS.title,
    fontSize: 14,
    color: COLORS.muted,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
});
