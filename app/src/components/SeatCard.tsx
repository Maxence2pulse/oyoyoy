// SeatCard.tsx — Un siège adverse, en TUILE « visage + carte côte à côte » :
// avatar (selfie) à gauche, Carte Personnage (publique) à droite ; sous la tuile,
// le nom, la faction connue le cas échéant, et l'or.
//
// Jeu en présentiel : le visage relie le siège/rôle à la personne réelle autour
// de la table. `isActive` → lift + halo (activeGlow). Mort = désaturé + crâne.

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicPlayer } from '@oye/server';
import type { Faction } from '@oye/content';
import { characterCard } from '../assets/cards';
import { CARD_RATIO, COLORS, FACTION_COLORS, FONTS, RADIUS } from '../theme';
import { GameCard } from './GameCard';
import { GoldTrack } from './GoldTrack';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { WoodPanel } from './WoodPanel';
import { botFaceFor } from '../assets/botFaces';

const FACTION_SHORT: Record<Faction, string> = {
  PIRATE: 'Pirates',
  NOBLE: 'Nobles',
  ECUME: 'Écume',
};

// Constantes de gabarit d'un siège — partagées par le rendu ET par seatPanelWidth
// pour que la largeur calculée soit EXACTE (centrage/magnétisme au pixel près).
const SEAT_PAD = 7; // padding du panneau (par côté)
const SEAT_BORDER = 2; // bordure du panneau (UNIFORME pour tous → largeur identique)
const TILE_GAP = 7; // écart visage ↔ carte
const AVATAR_FRAC = 0.66; // visage = 66 % de la largeur de carte (plus étroit que la carte)

function avatarWidth(cardW: number): number {
  return Math.round(cardW * AVATAR_FRAC);
}

/** Largeur extérieure EXACTE du panneau d'un siège (bordure + padding + contenu).
 *  Sans width explicite, bordure et padding s'ajoutent autour du contenu → on les
 *  compte tous ici pour rester synchronisé au pixel avec le rendu (cf. SeatBand). */
export function seatPanelWidth(width: number): number {
  return 2 * SEAT_BORDER + 2 * SEAT_PAD + avatarWidth(width) + TILE_GAP + width;
}

interface SeatCardProps {
  player: PublicPlayer;
  isActive: boolean;
  width: number;
  /** Vrai si c'est le siège du joueur local (marque « toi »). */
  isMe?: boolean;
  /** Avatar (selfie) du joueur, ou null → repli initiale. */
  avatar?: string | null;
  /** Tap → vue zoomée. STABLE (pour React.memo) ; reçoit le joueur en argument. */
  onZoom: (player: PublicPlayer) => void;
  /** Teinte rgba superposée sur la carte (ambiance de phase). */
  cardTint?: string;
  /** Couleur du halo quand le siège est actif. */
  activeGlow?: string;
  /** Faction CONNUE du joueur (révélée), affichée en permanence. null si inconnue. */
  faction?: Faction | null;
}

function SeatCardImpl({
  player,
  isActive,
  width,
  isMe = false,
  avatar = null,
  onZoom,
  cardTint = 'transparent',
  activeGlow = COLORS.goldBright,
  faction = null,
}: SeatCardProps): React.JSX.Element {
  const dead = !player.alive;
  const lit = isActive && !dead;
  const isGovernor = player.character === 'gouverneur'; // ornement spécial (repère de loin)
  const cardH = width / CARD_RATIO;
  const avatarW = avatarWidth(width); // portrait, même hauteur que la carte
  // Pas de selfie humain → visage de bot déterministe (par id) ; sinon initiale.
  const botSrc = !avatar && player.isBot ? botFaceFor(player.id) : null;

  return (
    <Pressable onPress={() => onZoom(player)} accessibilityRole="button" accessibilityLabel={player.name}>
      {/* Lift de la carte active en transform STATIQUE (plus de nœud animé par
          carte → perf carrousel). */}
      <View
        style={[
          styles.panel,
          { transform: [{ translateY: lit ? -6 : 0 }] },
          {
            borderColor: lit
              ? activeGlow
              : isMe || isGovernor
                ? COLORS.goldBright
                : COLORS.borderGold,
          },
          isMe && styles.panelMe,
          lit && [styles.panelLit, { shadowColor: activeGlow }],
        ]}
      >
        {/* Fond planche de bois pirate (GPU, sans SVG → fluide même en coverflow). */}
        <View style={[StyleSheet.absoluteFill, styles.woodClip]} pointerEvents="none">
          <WoodPanel lit={lit} me={isMe} />
        </View>
        <View style={styles.tileRow}>
          {/* Visage à gauche : portrait encadré, aligné sur la hauteur de la carte. */}
          <Avatar
            uri={avatar}
            source={botSrc}
            width={avatarW}
            height={cardH}
            radius={RADIUS.card - 2}
            name={player.name}
            ring={lit ? activeGlow : COLORS.borderGold}
            ringWidth={lit ? 2.5 : 1.5}
            faded={dead}
          />
          {/* Carte (rôle public) à droite. */}
          <View style={{ width, height: cardH }}>
            <GameCard source={characterCard(player.character)} width={width} highlighted={lit} faded={dead} />
            <View style={[styles.tint, { backgroundColor: cardTint }]} pointerEvents="none" />
            {dead && (
              <View style={styles.deathBadge} pointerEvents="none">
                <Icon name="skull-crossbones" size={Math.round(width * 0.32)} color={COLORS.dangerBright} />
              </View>
            )}
          </View>

        </View>

        {/* Nom + faction SOUS les cartes (ne se superposent pas sur la carte). */}
        <View style={[styles.metaRow, { maxWidth: avatarW + TILE_GAP + width }]}>
          <Text style={[styles.name, isMe && styles.nameMe, dead && styles.nameDead]} numberOfLines={1}>
            {player.name}
            {isMe ? ' (moi)' : player.isBot ? ' •' : ''}
          </Text>
          {faction !== null && (
            <View style={[styles.facChip, { backgroundColor: FACTION_COLORS[faction] }]}>
              <Text style={styles.facText} numberOfLines={1}>
                {FACTION_SHORT[faction]}
              </Text>
            </View>
          )}
        </View>

        {/* Piste d'or sur toute la largeur de la tuile (STATIQUE → perf). */}
        <GoldTrack value={player.gold} max={player.maxGold} width={avatarW + TILE_GAP + width} animated={false} />
      </View>

      {/* Gouverneur : couronne de laiton qui déborde en haut → repère de loin. */}
      {isGovernor && (
        <View style={styles.crownWrap} pointerEvents="none">
          <View style={styles.crownBadge}>
            <Icon name="crown" size={15} color={COLORS.goldBright} />
          </View>
        </View>
      )}
    </Pressable>
  );
}

// Mémoïsé : une carte ne re-rend que si SES données changent (pas tout le
// carrousel au moindre re-render du parent). onZoom est stable (useCallback amont).
export const SeatCard = React.memo(SeatCardImpl);

const styles = StyleSheet.create({
  // Panneau-conteneur : regroupe visuellement le visage + la carte d'UN joueur
  // (lève l'ambiguïté « à qui est cette carte ? » autour de la table).
  panel: {
    alignItems: 'center',
    gap: 5,
    padding: SEAT_PAD,
    // Un peu d'air en bas pour dégager les clous de laiton du bois, sans trop
    // allonger (nom + faction sont superposés → board paysage, plus large que haut).
    paddingBottom: SEAT_PAD + 6,
    borderRadius: RADIUS.panel,
    borderWidth: SEAT_BORDER,
    backgroundColor: '#2b1a0c', // repli bois sombre avant la mesure
    overflow: 'hidden',
  },
  // Couronne du Gouverneur : médaillon de laiton qui déborde au-dessus du plateau.
  crownWrap: {
    position: 'absolute',
    top: -10,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 6,
  },
  crownBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2b1a0c',
    borderWidth: 1.5,
    borderColor: COLORS.goldBright,
  },
  // Conteneur du SVG bois : on rogne aux coins arrondis du panneau.
  woodClip: {
    borderRadius: RADIUS.panel,
    overflow: 'hidden',
  },
  // Ma planche : cadre laiton doré + léger halo permanent (largeur de bordure
  // IDENTIQUE aux autres → ne change pas le gabarit du siège, cf. seatPanelWidth).
  panelMe: {
    shadowColor: COLORS.goldBright,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
  },
  panelLit: {
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 16,
    elevation: 14,
  },
  tileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TILE_GAP,
  },
  tint: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: RADIUS.card,
  },
  deathBadge: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  name: {
    fontFamily: FONTS.body,
    fontSize: 12.5,
    color: COLORS.cream,
    textAlign: 'center',
  },
  nameMe: {
    color: COLORS.goldBright,
    fontFamily: FONTS.bodyBold,
  },
  nameDead: {
    color: COLORS.faint,
  },
  facChip: {
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  facText: {
    fontFamily: FONTS.label,
    fontSize: 9,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: '#fff',
  },
});
