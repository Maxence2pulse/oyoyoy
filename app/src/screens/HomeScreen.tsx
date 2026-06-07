// HomeScreen.tsx — Accueil (1re vue) : identité de marque + pseudo, puis créer
// une partie ou en rejoindre une (code). Hero soigné (médaillon d'ancre, titre
// gravé, punchline pirate rotative) ; formulaire dans un panneau-carte.

import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Icon } from '../components/Icon';
import { Logo } from '../components/Logo';
import { Avatar } from '../components/Avatar';
import { PrimaryButton } from '../components/PrimaryButton';
import { PirateTagline } from '../components/PirateTagline';
import { captureSelfie, pickSelfie } from '../media/selfie';
import { COLORS, FONTS, RADIUS } from '../theme';

interface HomeScreenProps {
  connecting: boolean;
  lastError: string | null;
  onCreate: (name: string, avatar?: string) => void;
  onJoin: (code: string, name: string, avatar?: string) => void;
}

export function HomeScreen({ connecting, lastError, onCreate, onJoin }: HomeScreenProps): React.JSX.Element {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);

  const trimmedName = name.trim();
  const canCreate = trimmedName.length > 0 && !connecting;
  const canJoin = trimmedName.length > 0 && code.trim().length >= 4 && !connecting;

  const takeSelfie = async (): Promise<void> => {
    const uri = await captureSelfie();
    if (uri) setAvatar(uri);
  };
  const chooseFromLibrary = async (): Promise<void> => {
    const uri = await pickSelfie();
    if (uri) setAvatar(uri);
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <View style={styles.hero}>
          <Logo size={118} />

          <Text style={styles.title}>Hoy, hoy, hoy !</Text>

          <View style={styles.titleRule}>
            <View style={styles.ruleSeg} />
            <Icon name="skull" size={13} color={COLORS.gold} />
            <View style={styles.ruleSeg} />
          </View>

          <PirateTagline />
        </View>

        {/* Formulaire (panneau-carte) */}
        <View style={styles.panel}>
          <View style={styles.panelTopLine} />

          <Text style={styles.label}>Ton équipage</Text>
          <View style={styles.identityRow}>
            <Pressable
              onPress={takeSelfie}
              onLongPress={chooseFromLibrary}
              accessibilityRole="button"
              accessibilityLabel="Prendre un selfie"
              style={styles.avatarBtn}
            >
              <Avatar uri={avatar} size={58} name={trimmedName} ringWidth={2} />
              <View style={styles.camBadge}>
                <Icon name={avatar ? 'camera-retake' : 'camera-plus'} size={12} color={COLORS.bgTop} />
              </View>
            </Pressable>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Matelot sans nom"
              placeholderTextColor={COLORS.faint}
              maxLength={16}
              style={[styles.input, styles.nameInput]}
              autoCapitalize="words"
              returnKeyType="done"
            />
          </View>
          <Text style={styles.hintSmall}>
            {avatar ? 'Touche la photo pour la refaire (appui long : galerie).' : 'Touche le cadre pour ton selfie (appui long : galerie).'}
          </Text>

          <PrimaryButton
            label={connecting ? 'Largage des amarres…' : 'Créer une partie'}
            disabled={!canCreate}
            onPress={() => onCreate(trimmedName, avatar ?? undefined)}
          />

          <View style={styles.sep}>
            <View style={styles.sepLine} />
            <Text style={styles.sepText}>ou embarquer sur</Text>
            <View style={styles.sepLine} />
          </View>

          <View style={styles.joinRow}>
            <TextInput
              value={code}
              onChangeText={(t) => setCode(t.toUpperCase())}
              placeholder="CODE"
              placeholderTextColor={COLORS.faint}
              maxLength={4}
              autoCapitalize="characters"
              autoCorrect={false}
              style={[styles.input, styles.codeInput]}
            />
            <Pressable
              onPress={() => onJoin(code, trimmedName, avatar ?? undefined)}
              disabled={!canJoin}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.joinBtn,
                !canJoin && styles.joinBtnDisabled,
                pressed && canJoin && styles.joinBtnPressed,
              ]}
            >
              <Text style={styles.joinText}>Rejoindre</Text>
            </Pressable>
          </View>

          {lastError ? <Text style={styles.error}>{lastError}</Text> : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'space-between' },

  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingTop: 40 },
  title: {
    fontSize: 36,
    fontFamily: FONTS.display,
    color: COLORS.goldBright,
    textAlign: 'center',
    letterSpacing: 1,
    lineHeight: 40,
    marginTop: 22,
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 18,
  },
  titleRule: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  ruleSeg: { width: 46, height: 1, backgroundColor: COLORS.borderGold, opacity: 0.8 },

  panel: {
    marginHorizontal: 18,
    marginBottom: 26,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 20,
    gap: 12,
    borderRadius: RADIUS.panel,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: 'rgba(9,19,27,0.72)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 14,
  },
  // Liseré laiton en haut du panneau (accent gravé).
  panelTopLine: {
    position: 'absolute',
    top: 0,
    left: 28,
    right: 28,
    height: 2,
    backgroundColor: COLORS.gold,
    opacity: 0.55,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  label: { fontFamily: FONTS.label, fontSize: 11.5, color: COLORS.bone, letterSpacing: 1.4, textTransform: 'uppercase' },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarBtn: { width: 58, height: 58 },
  camBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.goldBright,
    borderWidth: 1.5,
    borderColor: COLORS.bgTop,
  },
  nameInput: { flex: 1 },
  hintSmall: { fontFamily: FONTS.body, fontSize: 11, color: COLORS.muted, marginTop: -4 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: 'rgba(5,12,18,0.7)',
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    color: COLORS.cream,
    fontFamily: FONTS.body,
    fontSize: 16,
  },
  sep: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
  sepLine: { flex: 1, height: 1, backgroundColor: COLORS.border },
  sepText: { fontFamily: FONTS.label, fontSize: 10.5, color: COLORS.muted, letterSpacing: 1.2, textTransform: 'uppercase' },
  joinRow: { flexDirection: 'row', gap: 10 },
  codeInput: {
    flex: 1,
    textAlign: 'center',
    letterSpacing: 8,
    fontSize: 22,
    fontFamily: FONTS.title,
    color: COLORS.goldBright,
  },
  joinBtn: {
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(200,162,76,0.12)',
  },
  joinBtnDisabled: { opacity: 0.4 },
  joinBtnPressed: { backgroundColor: 'rgba(200,162,76,0.26)' },
  joinText: { color: COLORS.goldBright, fontFamily: FONTS.title, fontSize: 14 },
  error: { color: COLORS.dangerBright, fontFamily: FONTS.body, fontSize: 13, textAlign: 'center', marginTop: 2 },
});
