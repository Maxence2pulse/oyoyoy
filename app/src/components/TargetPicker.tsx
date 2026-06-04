// TargetPicker.tsx — Sélecteur de cible pour une action groupée par verbe.
//
// Un groupe d'actions partage un même VERBE (ex. « Charmer ») mais propose
// plusieurs CIBLES (Bob, Carol…). Ce composant ouvre une feuille modale propre
// (dark + or + Cinzel, AUCUNE texture parchemin) titrée par le verbe, listant
// les options par leur `targetLabel` (nom de joueur / d'île / paire). Choisir
// une ligne renvoie l'`ActionOption.action` via `onSelect` ; « Annuler » ferme.
//
// Animation native (fade + glissé/scale du panneau). Défensif : ne crash jamais
// sur une liste vide ou un label manquant.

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
import type { ActionGroup } from '@oye/client-core';
import type { Action } from '@oye/engine';
import { COLORS, FONTS, RADIUS } from '../theme';

interface TargetPickerProps {
  /** Groupe en cours de sélection, ou null pour fermer. */
  group: ActionGroup | null;
  onSelect: (action: Action) => void;
  onClose: () => void;
}

export function TargetPicker({ group, onSelect, onClose }: TargetPickerProps): React.JSX.Element {
  const anim = useRef(new Animated.Value(0)).current;
  // Groupe « retenu » pendant l'animation de fermeture.
  const [shown, setShown] = React.useState<ActionGroup | null>(group);

  useEffect(() => {
    if (group !== null) {
      setShown(group);
      anim.setValue(0);
      const a = Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 5 });
      a.start();
      return () => a.stop();
    }
    const a = Animated.timing(anim, { toValue: 0, duration: 160, useNativeDriver: true });
    a.start(({ finished }) => {
      if (finished) setShown(null);
    });
    return () => a.stop();
  }, [group, anim]);

  const visible = group !== null || shown !== null;
  if (!visible || shown === null) {
    return <Modal visible={false} transparent onRequestClose={onClose} />;
  }

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [40, 0] });

  return (
    <Modal visible transparent statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button">
        <Animated.View style={[styles.backdropTint, { opacity: anim }]} />
        {/* Panneau : on stoppe la propagation du tap pour ne pas fermer en cliquant dedans. */}
        <Animated.View style={[styles.sheetWrap, { opacity: anim, transform: [{ translateY }] }]}>
          <Pressable onPress={() => undefined} style={styles.sheet} accessibilityRole="none">
            {/* Glacis doré subtil par-dessus le panneau sombre. */}
            <LinearGradient
              colors={['rgba(224,176,74,0.12)', 'rgba(224,176,74,0.02)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <Text style={styles.title} numberOfLines={2}>
              {shown.verb}
            </Text>

            <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
              {shown.options.map((opt, i) => (
                <Pressable
                  key={`${opt.targetId ?? 'none'}-${i}`}
                  onPress={() => onSelect(opt.action)}
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                  accessibilityRole="button"
                  accessibilityLabel={opt.targetLabel ?? shown.verb}
                >
                  <Text style={styles.rowText} numberOfLines={2}>
                    {opt.targetLabel ?? shown.verb}
                  </Text>
                  <Text style={styles.chevron}>›</Text>
                </Pressable>
              ))}
            </ScrollView>

            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.cancel, pressed && styles.cancelPressed]}
              accessibilityRole="button"
              accessibilityLabel="Annuler"
            >
              <Text style={styles.cancelText}>Annuler</Text>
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
    marginBottom: 12,
  },
  list: {
    maxHeight: 320,
  },
  listContent: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  rowText: {
    flex: 1,
    fontFamily: FONTS.title,
    fontSize: 15,
    color: COLORS.parchment,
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
