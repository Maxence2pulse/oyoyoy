// TurnGuideModal.tsx — Récapitulatif du déroulé d'un tour.
//
// Deux sections :
//  1) Les PHASES du tour, dans l'ordre — la phase courante se démarque (pilule
//     dorée, gras, point lumineux).
//  2) L'ORDRE D'APPEL des personnages (Jour puis Nuit) — le personnage appelé en
//     ce moment se démarque ; les personnages absents de la partie sont grisés ;
//     le mien porte un repère « toi ».
//
// Ouverture/fermeture animées (scale + fade) comme CardModal. Lecture seule.

import React, { useEffect, useRef } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MotiView } from 'moti';
import { characterName } from '@oye/client-core';
import { DAY_CALL_ORDER, NIGHT_CALL_ORDER, type CharacterId } from '@oye/content';
import type { PlayerView } from '@oye/server';
import type { Phase } from '@oye/engine';
import { COLORS, FONTS, RADIUS } from '../theme';
import { Icon, type IconName } from './Icon';

// Panneau = Pressable animé (bloque la fermeture au tap dedans, et sert de
// conteneur flex en colonne pour borner la hauteur du ScrollView).
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface TurnGuideModalProps {
  open: boolean;
  view: PlayerView;
  onClose: () => void;
}

// Phases jouées d'un tour, dans l'ordre (TERMINE est terminal → non listé).
const PHASES: { phase: Phase; label: string; sub: string; icon: IconName }[] = [
  { phase: 'DECOUVERTE', label: 'Découverte', sub: 'Le Capitaine aborde une île', icon: 'compass-outline' },
  { phase: 'NAVIGATION', label: 'Navigation', sub: 'Appel des personnages du jour', icon: 'white-balance-sunny' },
  { phase: 'NUIT', label: 'Nuit', sub: 'Appel des personnages de la nuit', icon: 'weather-night' },
  { phase: 'PLANCHE', label: 'La Planche', sub: 'Vote d’élimination', icon: 'sword-cross' },
];

/** Section repliable (accordéon) : en-tête tappable + corps animé. */
function Section({
  icon,
  title,
  open,
  onToggle,
  children,
}: {
  icon: IconName;
  title: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <View style={styles.section}>
      <Pressable style={styles.secHeader} onPress={onToggle} accessibilityRole="button">
        <Icon name={icon} size={18} color={COLORS.goldBright} />
        <Text style={styles.secTitle}>{title}</Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={22} color={COLORS.gold} />
      </Pressable>
      {open && (
        <MotiView
          from={{ opacity: 0, translateY: -6 }}
          animate={{ opacity: 1, translateY: 0 }}
          transition={{ type: 'timing', duration: 180 }}
          style={styles.secBody}
        >
          {children}
        </MotiView>
      )}
    </View>
  );
}

function CharRow({
  id,
  called,
  inPlay,
  mine,
}: {
  id: CharacterId;
  called: boolean;
  inPlay: boolean;
  mine: boolean;
}): React.JSX.Element {
  return (
    <View style={[styles.charRow, called && styles.charRowCalled]}>
      <Icon
        name={called ? 'chevron-right' : 'circle-small'}
        size={called ? 18 : 16}
        color={called ? COLORS.goldBright : inPlay ? COLORS.gold : COLORS.faint}
      />
      <Text
        style={[
          styles.charName,
          called && styles.charNameCalled,
          !inPlay && styles.charNameAbsent,
        ]}
        numberOfLines={1}
      >
        {characterName(id)}
      </Text>
      {mine && (
        <View style={styles.meTag}>
          <Text style={styles.meTagText}>toi</Text>
        </View>
      )}
      {!inPlay && <Text style={styles.absentTag}>absent</Text>}
    </View>
  );
}

export function TurnGuideModal({ open, view, onClose }: TurnGuideModalProps): React.JSX.Element {
  const anim = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = React.useState(open);
  // Accordéon : une seule section ouverte à la fois (ou aucune).
  const [section, setSection] = React.useState<'phases' | 'order' | null>('phases');
  const toggle = (key: 'phases' | 'order'): void => setSection((s) => (s === key ? null : key));

  useEffect(() => {
    if (open) {
      setMounted(true);
      anim.setValue(0);
      const a = Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 6 });
      a.start();
      return () => a.stop();
    }
    const a = Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: true });
    a.start(({ finished }) => {
      if (finished) setMounted(false);
    });
    return () => a.stop();
  }, [open, anim]);

  if (!mounted) return <Modal visible={false} transparent onRequestClose={onClose} />;

  const inPlay = new Set(view.players.map((p) => p.character));
  const activePlayer = view.players.find((p) => p.id === view.activeId);
  // Personnage appelé EN CE MOMENT (uniquement pendant les phases d'appel).
  const calledChar =
    view.phase === 'NAVIGATION' || view.phase === 'NUIT' ? activePlayer?.character ?? null : null;
  const myChar = view.myCharacter;

  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });

  const renderOrder = (ids: CharacterId[]): React.JSX.Element[] =>
    ids.map((id) => (
      <CharRow key={id} id={id} called={id === calledChar} inPlay={inPlay.has(id)} mine={id === myChar} />
    ));

  return (
    <Modal visible transparent statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button">
        <Animated.View style={[styles.backdropTint, { opacity: anim }]} />
        <AnimatedPressable
          onPress={() => {}}
          style={[styles.panel, { opacity: anim, transform: [{ scale }] }]}
        >
          <View style={styles.header}>
            <Icon name="compass-outline" size={20} color={COLORS.goldBright} />
            <Text style={styles.title}>Récapitulatif</Text>
            <Text style={styles.round}>Tour {view.round}</Text>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Accordéon 1 — Déroulé du tour (phases) */}
            <Section
              icon="map-marker-path"
              title="Déroulé du tour"
              open={section === 'phases'}
              onToggle={() => toggle('phases')}
            >
              {PHASES.map((p, i) => {
                const cur = p.phase === view.phase;
                return (
                  <View key={p.phase}>
                    <View style={[styles.phaseRow, cur && styles.phaseRowCur]}>
                      <Icon name={p.icon} size={18} color={cur ? COLORS.goldBright : COLORS.gold} />
                      <View style={styles.phaseTexts}>
                        <Text style={[styles.phaseLabel, cur && styles.phaseLabelCur]} numberOfLines={1}>
                          {p.label}
                        </Text>
                        <Text style={styles.phaseSub} numberOfLines={1}>
                          {p.sub}
                        </Text>
                      </View>
                      {cur && <View style={styles.curDot} />}
                    </View>
                    {i < PHASES.length - 1 && <View style={styles.connector} />}
                  </View>
                );
              })}
            </Section>

            {/* Accordéon 2 — Ordre d'appel des personnages */}
            <Section
              icon="account-group-outline"
              title="Ordre d’appel"
              open={section === 'order'}
              onToggle={() => toggle('order')}
            >
              <Text style={styles.sub}>Jour — Navigation</Text>
              {renderOrder(DAY_CALL_ORDER)}
              <Text style={[styles.sub, styles.subGap]}>Nuit</Text>
              {renderOrder(NIGHT_CALL_ORDER)}
            </Section>
          </ScrollView>

          <Pressable onPress={onClose} style={styles.closeBtn} accessibilityRole="button">
            <Text style={styles.closeText}>Fermer</Text>
          </Pressable>
        </AnimatedPressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  backdropTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4,8,14,0.86)',
  },
  panel: {
    width: '100%',
    maxWidth: 380,
    maxHeight: '82%',
    backgroundColor: '#150e07',
    borderRadius: RADIUS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.borderGold,
    paddingHorizontal: 16,
    paddingVertical: 14,
    overflow: 'hidden', // clippe le contenu aux coins arrondis du panneau
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.borderGold,
  },
  title: {
    flex: 1,
    color: COLORS.goldBright,
    fontFamily: FONTS.display,
    fontSize: 18,
    letterSpacing: 1,
  },
  round: {
    color: COLORS.bone,
    fontFamily: FONTS.bodyBold,
    fontSize: 12,
  },
  scroll: {
    flexShrink: 1, // borne la hauteur dans le panneau (maxHeight) → défile
    marginTop: 8,
  },
  scrollContent: {
    paddingBottom: 4,
  },
  section: {
    borderWidth: 1,
    borderColor: COLORS.borderGold,
    borderRadius: RADIUS.card,
    backgroundColor: 'rgba(255,255,255,0.02)',
    marginBottom: 10,
    overflow: 'hidden',
  },
  secHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  secTitle: {
    flex: 1,
    color: COLORS.goldBright,
    fontFamily: FONTS.title,
    fontSize: 13,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  secBody: {
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  sub: {
    color: COLORS.gold,
    fontFamily: FONTS.bodyBold,
    fontSize: 11,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 4,
    opacity: 0.85,
  },
  subGap: {
    marginTop: 12,
  },
  // Phases
  phaseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: RADIUS.card,
  },
  phaseRowCur: {
    backgroundColor: 'rgba(200,162,76,0.16)',
    borderWidth: 1,
    borderColor: COLORS.gold,
  },
  phaseTexts: {
    flex: 1,
  },
  phaseLabel: {
    color: COLORS.bone,
    fontFamily: FONTS.bodyBold,
    fontSize: 14,
  },
  phaseLabelCur: {
    color: COLORS.goldBright,
    fontFamily: FONTS.display,
    letterSpacing: 0.5,
  },
  phaseSub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 11,
    marginTop: 1,
  },
  curDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.goldBright,
  },
  connector: {
    width: 2,
    height: 8,
    marginLeft: 19,
    backgroundColor: COLORS.borderGold,
    opacity: 0.6,
  },
  // Personnages
  charRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: RADIUS.pill,
  },
  charRowCalled: {
    backgroundColor: 'rgba(231,205,134,0.18)',
    borderWidth: 1,
    borderColor: COLORS.goldBright,
  },
  charName: {
    flex: 1,
    color: COLORS.cream,
    fontFamily: FONTS.body,
    fontSize: 13.5,
  },
  charNameCalled: {
    color: COLORS.goldBright,
    fontFamily: FONTS.bodyBold,
  },
  charNameAbsent: {
    color: COLORS.faint,
    textDecorationLine: 'line-through',
  },
  meTag: {
    backgroundColor: COLORS.gold,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  meTagText: {
    color: '#1c1206',
    fontFamily: FONTS.label,
    fontSize: 9,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  absentTag: {
    color: COLORS.faint,
    fontFamily: FONTS.body,
    fontSize: 10,
    fontStyle: 'italic',
  },
  closeBtn: {
    marginTop: 12,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderGold,
  },
  closeText: {
    color: COLORS.goldBright,
    fontFamily: FONTS.title,
    fontSize: 13,
    letterSpacing: 1,
  },
});
