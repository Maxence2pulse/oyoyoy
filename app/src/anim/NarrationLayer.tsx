// NarrationLayer.tsx — Narration PLEIN ÉCRAN, cinématique (une étape à la fois).
//
// Le plateau s'estompe ; la carte concernée vient au centre avec un halo radial,
// un badge d'effet bien lisible (+N or, crâne, étincelle, échange), et une
// légende. Tap n'importe où → étape suivante. PAS de Modal (overlay absolu, pour
// éviter le gel d'interaction), donc aucun calcul de position sur le plateau.

import React from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { PlayerView, PublicPlayer } from '@oye/server';
import type { Phase } from '@oye/engine';
import { characterCard, islandCard, COIN } from '../assets/cards';
import { CARD_RATIO, COLORS, FONTS, RADIUS } from '../theme';
import { Icon } from '../components/Icon';
import { GameCard } from '../components/GameCard';
import { Avatar } from '../components/Avatar';
import { botFaceFor } from '../assets/botFaces';
import type { NarrationStep, NarrationVisual } from './narrate';

interface NarrationLayerProps {
  view: PlayerView;
  current: NarrationStep | null;
  /** Avatars (selfies) keyés par id de joueur. */
  avatars?: Record<string, string>;
}

// Narration SANS animation : MotiView est neutralisé en simple View statique
// (on ignore from/animate/transition) → les infos s'affichent directement, sans
// transition ni effet. (Évite d'éditer chaque usage un par un.)
type StaticMotiProps = React.ComponentProps<typeof View> & {
  from?: unknown;
  animate?: unknown;
  transition?: unknown;
};
function MotiView(props: StaticMotiProps): React.JSX.Element {
  const { from: _from, animate: _animate, transition: _transition, ...rest } = props;
  void _from;
  void _animate;
  void _transition;
  return <View {...rest} />;
}

/** Avatars partagés dans la sous-arborescence de narration (évite de threader). */
const AvatarsContext = React.createContext<Record<string, string>>({});

function playerOf(view: PlayerView, id: string | null): PublicPlayer | undefined {
  if (id === null) return undefined;
  return view.players.find((p) => p.id === id);
}

/** Visage du joueur épinglé sur le coin d'une carte (selfie ou visage de bot). */
function CardFace({ player, size }: { player: PublicPlayer | undefined; size: number }): React.JSX.Element | null {
  const avatars = React.useContext(AvatarsContext);
  if (!player) return null;
  const uri = avatars[player.id] ?? null;
  const botSrc = !uri && player.isBot ? botFaceFor(player.id) : null;
  return (
    <View style={styles.cardFace} pointerEvents="none">
      <Avatar uri={uri} source={botSrc} size={size} name={player.name} ring={COLORS.goldBright} ringWidth={2} />
    </View>
  );
}

/** Halo radial diffus (SVG) derrière la scène. */
function Burst({ color, size = 300 }: { color: string; size?: number }): React.JSX.Element {
  const id = `burst-${React.useId().replace(/:/g, '')}`;
  return (
    <MotiView
      pointerEvents="none"
      from={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'timing', duration: 420 }}
      style={[styles.burst, { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }]}
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx={size / 2} cy={size / 2} r={size / 2} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={color} stopOpacity={0.42} />
            <Stop offset="0.55" stopColor={color} stopOpacity={0.12} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </MotiView>
  );
}

/** Une carte de personnage par id (repli dos de carte). */
function NarCard({
  view,
  id,
  width,
  dead = false,
}: {
  view: PlayerView;
  id: string | null;
  width: number;
  dead?: boolean;
}): React.JSX.Element {
  const p = playerOf(view, id);
  return (
    <MotiView
      from={{ opacity: 0, scale: 0.78, translateY: 12 }}
      animate={{ opacity: 1, scale: 1, translateY: 0 }}
      transition={{ type: 'spring', damping: 15, stiffness: 170 }}
    >
      <GameCard source={characterCard(p?.character ?? null)} width={width} highlighted faded={dead} />
      {/* Visage épinglé : on sait qui est ce personnage. */}
      <CardFace player={p} size={Math.round(width * 0.42)} />
    </MotiView>
  );
}

/** Médaillon d'icône qui « pop ». */
function IconPop({ icon, tint, size = 70 }: { icon: NarrationStep['icon']; tint: string; size?: number }): React.JSX.Element {
  return (
    <MotiView
      pointerEvents="none"
      from={{ opacity: 0, scale: 0.3 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', damping: 11, stiffness: 150 }}
      style={[styles.iconPop, { borderColor: tint }]}
    >
      <Icon name={icon} size={size} color={tint} />
    </MotiView>
  );
}

function nameOf(view: PlayerView, id: string): string {
  return view.players.find((p) => p.id === id)?.name ?? '?';
}

/** Carte + nom dessous, avec un calque d'effet optionnel posé sur la carte. */
function LabeledCard({
  view,
  id,
  width,
  dead = false,
  overlay = null,
}: {
  view: PlayerView;
  id: string;
  width: number;
  dead?: boolean;
  overlay?: React.ReactNode;
}): React.JSX.Element {
  return (
    <View style={styles.labeled}>
      <View>
        <NarCard view={view} id={id} width={width} dead={dead} />
        {overlay}
      </View>
      <Text style={styles.cardName} numberOfLines={1}>
        {nameOf(view, id)}
      </Text>
    </View>
  );
}

/** Scène « acteur → cible » : deux cartes nommées + flèche, effet posé sur la cible. */
function Interaction({
  view,
  actorId,
  targetId,
  tint,
  middle = null,
  targetDead = false,
}: {
  view: PlayerView;
  actorId: string;
  targetId: string;
  tint: string;
  /** Effet (picto) affiché AU MILIEU, entre l'acteur (haut) et la cible (bas). */
  middle?: React.ReactNode;
  targetDead?: boolean;
}): React.JSX.Element {
  // Cartes dimensionnées à la HAUTEUR de l'écran → aussi grandes que possible
  // (deux cartes + effet + noms + légende doivent tenir).
  const { height: h } = useWindowDimensions();
  const cardW = Math.max(126, Math.min(178, Math.round(((h * 0.8 - 240) / 2) * CARD_RATIO)));

  return (
    <View style={styles.stage}>
      <Burst color={tint} size={360} />
      {/* Vertical, STATIQUE : acteur (haut) → effet (milieu) → cible (bas). */}
      <View style={styles.interCol}>
        <LabeledCard view={view} id={actorId} width={cardW} />
        <View style={styles.interMiddle}>{middle}</View>
        <LabeledCard view={view} id={targetId} width={cardW} dead={targetDead} />
      </View>
    </View>
  );
}

/** Badge ±N or posé en haut à droite d'une carte. */
function GoldBadge({ delta }: { delta: number }): React.JSX.Element {
  const gain = delta >= 0;
  const color = gain ? COLORS.gain : COLORS.loss;
  return (
    <MotiView
      pointerEvents="none"
      from={{ opacity: 0, scale: 0.5, translateY: 8 }}
      animate={{ opacity: 1, scale: 1, translateY: 0 }}
      transition={{ type: 'spring', damping: 12, stiffness: 180 }}
      style={[styles.goldBadge, { borderColor: color }]}
    >
      <Text style={[styles.goldBadgeNum, { color }]}>
        {gain ? '+' : '−'}
        {Math.abs(delta)}
      </Text>
      <Image source={COIN} style={styles.goldBadgeCoin} contentFit="contain" />
    </MotiView>
  );
}

function Stage({ view, step }: { view: PlayerView; step: NarrationStep }): React.JSX.Element {
  const v: NarrationVisual = step.visual;
  const avatars = React.useContext(AvatarsContext);
  const avatarFor = (p: PublicPlayer): string | null => avatars[p.id] ?? null;

  switch (v.kind) {
    case 'gold': {
      const gain = v.delta >= 0;
      const color = gain ? COLORS.gain : COLORS.loss;
      const badge = (
        <View style={styles.cornerOverlay} pointerEvents="none">
          <GoldBadge delta={v.delta} />
        </View>
      );
      // Auteur connu (≠ cible) → scène acteur → cible (verticale, effet au milieu).
      if (v.byId !== null && v.byId !== v.playerId) {
        return (
          <Interaction
            view={view}
            actorId={v.byId}
            targetId={v.playerId}
            tint={color}
            middle={<GoldBadge delta={v.delta} />}
          />
        );
      }
      // Sinon (gain sur soi, effet d'île…) → carte seule + badge.
      return (
        <View style={styles.stage}>
          <Burst color={color} />
          <View>
            <NarCard view={view} id={v.playerId} width={150} />
            {badge}
          </View>
        </View>
      );
    }
    case 'death':
      return (
        <View style={styles.stage}>
          <Burst color={COLORS.loss} />
          <View>
            <NarCard view={view} id={v.playerId} width={150} dead />
            <View style={styles.centerOverlay} pointerEvents="none">
              <IconPop icon="skull-crossbones" tint={COLORS.loss} size={78} />
            </View>
          </View>
        </View>
      );
    case 'revive': {
      const star = (
        <View style={styles.centerOverlay} pointerEvents="none">
          <IconPop icon="star-four-points" tint={COLORS.goldBright} size={52} />
        </View>
      );
      if (v.byId !== null && v.byId !== v.playerId) {
        return (
          <Interaction
            view={view}
            actorId={v.byId}
            targetId={v.playerId}
            tint={COLORS.goldBright}
            middle={<IconPop icon="star-four-points" tint={COLORS.goldBright} size={52} />}
          />
        );
      }
      return (
        <View style={styles.stage}>
          <Burst color={COLORS.gain} />
          <View>
            <NarCard view={view} id={v.playerId} width={150} />
            <View style={styles.centerOverlay} pointerEvents="none">
              <IconPop icon="star-four-points" tint={COLORS.goldBright} size={70} />
            </View>
          </View>
        </View>
      );
    }
    case 'swap':
      return (
        <View style={styles.stage}>
          <Burst color={COLORS.goldBright} size={340} />
          <View style={styles.swapRow}>
            <NarCard view={view} id={v.aId} width={116} />
            <MotiView
              from={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', damping: 12, stiffness: 150 }}
              style={styles.swapIcons}
            >
              <Icon name="arrow-right-thin" size={32} color={COLORS.goldBright} />
              <Icon name="arrow-left-thin" size={32} color={COLORS.goldBright} />
            </MotiView>
            <NarCard view={view} id={v.bId} width={116} />
          </View>
        </View>
      );
    case 'sleep':
    case 'protect':
    case 'bewitch':
    case 'charm': {
      const fx = (
        <View style={styles.centerOverlay} pointerEvents="none">
          <IconPop icon={step.icon} tint={step.tint} size={52} />
        </View>
      );
      if (v.byId !== null && v.byId !== v.targetId) {
        return (
          <Interaction
            view={view}
            actorId={v.byId}
            targetId={v.targetId}
            tint={step.tint}
            middle={<IconPop icon={step.icon} tint={step.tint} size={52} />}
          />
        );
      }
      return (
        <View style={styles.stage}>
          <Burst color={step.tint} />
          <View>
            <NarCard view={view} id={v.targetId} width={150} />
            <View style={styles.centerOverlay} pointerEvents="none">
              <IconPop icon={step.icon} tint={step.tint} />
            </View>
          </View>
        </View>
      );
    }
    case 'massGold': {
      const rows = v.changes.slice(0, 8);
      return (
        <View style={styles.stage}>
          <Burst color={step.tint} size={360} />
          <View style={styles.panel}>
            {rows.map((c, i) => (
              <View key={i} style={styles.panelRow}>
                <Text style={styles.panelName} numberOfLines={1}>
                  {nameOf(view, c.playerId)}
                </Text>
                <Text style={[styles.panelDelta, { color: c.delta >= 0 ? COLORS.gain : COLORS.loss }]}>
                  {c.delta >= 0 ? '+' : '−'}
                  {Math.abs(c.delta)}
                </Text>
                <Image source={COIN} style={styles.panelCoin} contentFit="contain" />
              </View>
            ))}
            {v.changes.length > rows.length && (
              <Text style={styles.panelMore}>+{v.changes.length - rows.length} autres</Text>
            )}
          </View>
        </View>
      );
    }
    case 'voteResult': {
      const max = v.tally.length > 0 ? v.tally[0]!.votes || 1 : 1;
      return (
        <View style={styles.stage}>
          <Burst color={COLORS.dangerBright} size={380} />
          <View style={styles.panel}>
            <View style={styles.voteHead}>
              <Icon name="sword-cross" size={16} color={COLORS.dangerBright} />
              <Text style={styles.voteHeadText}>Décompte des voix</Text>
            </View>
            {v.tally.length === 0 ? (
              <Text style={styles.panelMore}>Aucun vote.</Text>
            ) : (
              v.tally.map((t, i) => {
                const elim = t.targetId === v.eliminatedId;
                return (
                  <View key={i} style={styles.voteRow}>
                    <Text style={[styles.voteName, elim && styles.voteNameElim]} numberOfLines={1}>
                      {nameOf(view, t.targetId)}
                    </Text>
                    <View style={styles.voteTrack}>
                      <View
                        style={[
                          styles.voteFill,
                          { width: `${(t.votes / max) * 100}%`, backgroundColor: elim ? COLORS.dangerBright : COLORS.gold },
                        ]}
                      />
                    </View>
                    <Text style={styles.voteCount}>{t.votes}</Text>
                  </View>
                );
              })
            )}
          </View>
        </View>
      );
    }
    case 'generic':
      if (v.anchorId !== null) {
        return (
          <View style={styles.stage}>
            <Burst color={step.tint} />
            <View>
              <NarCard view={view} id={v.anchorId} width={150} />
              <View style={styles.centerOverlay} pointerEvents="none">
                <IconPop icon={step.icon} tint={step.tint} />
              </View>
            </View>
          </View>
        );
      }
      return (
        <View style={styles.stage}>
          <Burst color={step.tint} />
          <IconPop icon={step.icon} tint={step.tint} size={64} />
        </View>
      );
    case 'island': {
      const art = islandCard(v.islandId);
      const cap = v.byId !== null ? playerOf(view, v.byId) : undefined;
      return (
        <View style={styles.stage}>
          <Burst color={COLORS.gold} size={440} />
          {cap !== undefined && (
            <View style={styles.islandCaptain}>
              <Avatar
                uri={avatarFor(cap)}
                source={!avatarFor(cap) && cap.isBot ? botFaceFor(cap.id) : null}
                size={32}
                name={cap.name}
                ring={COLORS.goldBright}
                ringWidth={2}
              />
              <Text style={styles.islandBy} numberOfLines={1}>
                {cap.name} aborde une île…
              </Text>
            </View>
          )}
          <MotiView
            from={{ opacity: 0, scale: 0.7, rotate: '-4deg' }}
            animate={{ opacity: 1, scale: 1, rotate: '0deg' }}
            transition={{ type: 'spring', damping: 13, stiffness: 150 }}
          >
            {art ? (
              <Image source={art} style={styles.islandArt} contentFit="contain" />
            ) : (
              <IconPop icon="palm-tree" tint={COLORS.gold} size={70} />
            )}
          </MotiView>
        </View>
      );
    }
    case 'phase':
      return (
        <View style={styles.stage}>
          <Burst color={step.tint} size={360} />
          <MotiView
            from={{ opacity: 0, scale: 0.8, translateY: 10 }}
            animate={{ opacity: 1, scale: 1, translateY: 0 }}
            transition={{ type: 'spring', damping: 14, stiffness: 150 }}
            style={styles.phaseCard}
          >
            <Icon name={step.icon} size={38} color={step.tint} />
            <Text style={styles.phaseTitle}>{phaseLabel(v.phase)}</Text>
            <Text style={styles.phaseRound}>Tour {v.round}</Text>
          </MotiView>
        </View>
      );
    default:
      return (
        <View style={styles.stage}>
          <Burst color={step.tint} />
          <IconPop icon={step.icon} tint={step.tint} size={64} />
        </View>
      );
  }
}

function phaseLabel(phase: Phase): string {
  switch (phase) {
    case 'DECOUVERTE':
      return 'Découverte';
    case 'NAVIGATION':
      return 'Navigation';
    case 'NUIT':
      return 'Nuit';
    case 'PLANCHE':
      return 'La Planche';
    case 'TERMINE':
      return 'Terminée';
    default:
      return String(phase);
  }
}

export function NarrationLayer({ view, current, avatars = {} }: NarrationLayerProps): React.JSX.Element | null {
  if (current === null) return null;

  return (
    // Overlay PLEIN ÉCRAN (déborde au-delà de la zone sûre), bloque le plateau.
    // Auto : pas de clic (la cadence vient du serveur, commune à tous).
    <AvatarsContext.Provider value={avatars}>
    <View style={styles.overlay}>
      <View style={styles.dim} pointerEvents="none" />
      {/* Contenu recalé dans la zone sûre (compense le débordement de l'overlay). */}
      <View style={styles.content} pointerEvents="none">
        <View style={styles.scene}>
          <Stage view={view} step={current} />
          {current.visual.kind !== 'phase' && (
            <MotiView
              key={current.id}
              from={{ opacity: 0, translateY: 14 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={{ type: 'timing', duration: 300, delay: 120 }}
            >
              <Text style={styles.caption} numberOfLines={3}>
                {current.caption}
              </Text>
            </MotiView>
          )}
        </View>
      </View>
    </View>
    </AvatarsContext.Provider>
  );
}

const styles = StyleSheet.create({
  // L'overlay DÉBORDE (négatif) pour couvrir l'encoche et le bas, hors zone sûre.
  overlay: {
    position: 'absolute',
    top: -160,
    left: -80,
    right: -80,
    bottom: -160,
    zIndex: 60,
    elevation: 60,
  },
  dim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(3,6,10,0.94)',
  },
  // Recale le contenu dans la zone sûre (compense le débordement de l'overlay).
  content: {
    position: 'absolute',
    top: 160,
    left: 80,
    right: 80,
    bottom: 160,
  },
  scene: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
    gap: 30,
  },
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  burst: {
    position: 'absolute',
    left: '50%',
    top: '50%',
  },
  centerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Visage épinglé sur le coin haut-gauche de la carte.
  cardFace: {
    position: 'absolute',
    top: -10,
    left: -10,
  },
  iconPop: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    backgroundColor: 'rgba(8,14,22,0.82)',
  },
  fx: {
    position: 'absolute',
    top: -20,
    right: -28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    backgroundColor: 'rgba(10,18,26,0.94)',
  },
  fxNum: {
    fontFamily: FONTS.display,
    fontSize: 38,
    lineHeight: 42,
  },
  fxCoin: {
    width: 32,
    height: 32,
  },
  swapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  phaseCard: {
    alignItems: 'center',
    gap: 10,
  },
  islandArt: {
    width: 210,
    height: 210 / (790 / 1186), // ratio natif des cartes Île
    borderRadius: RADIUS.card,
  },
  islandCaptain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  islandBy: {
    fontFamily: FONTS.title,
    fontSize: 14,
    color: COLORS.bone,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  phaseTitle: {
    fontFamily: FONTS.display,
    fontSize: 30,
    letterSpacing: 4,
    textTransform: 'uppercase',
    color: COLORS.cream,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 16,
  },
  phaseRound: {
    fontFamily: FONTS.label,
    fontSize: 12,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: COLORS.muted,
  },
  swapIcons: {
    alignItems: 'center',
  },
  labeled: {
    alignItems: 'center',
    gap: 6,
  },
  cardName: {
    fontFamily: FONTS.bodyBold,
    fontSize: 13,
    color: COLORS.cream,
    maxWidth: 174,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  // Scène d'interaction VERTICALE : acteur (haut) → effet (milieu) → cible (bas).
  interCol: {
    alignItems: 'center',
    gap: 4,
  },
  interMiddle: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14, // air clair entre les cartes et l'effet central
  },
  goldBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    backgroundColor: 'rgba(10,18,26,0.94)',
  },
  goldBadgeNum: {
    fontFamily: FONTS.display,
    fontSize: 26,
    lineHeight: 28,
  },
  goldBadgeCoin: {
    width: 22,
    height: 22,
  },
  cornerOverlay: {
    position: 'absolute',
    top: -12,
    right: -16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: {
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: RADIUS.panel,
    borderWidth: 1,
    borderColor: COLORS.gold,
    backgroundColor: 'rgba(13,27,42,0.96)',
    minWidth: 260,
    maxWidth: 330,
  },
  panelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  panelName: {
    flex: 1,
    fontFamily: FONTS.body,
    fontSize: 14,
    color: COLORS.cream,
  },
  panelDelta: {
    fontFamily: FONTS.bodyBold,
    fontSize: 18,
    minWidth: 34,
    textAlign: 'right',
  },
  panelCoin: {
    width: 18,
    height: 18,
  },
  panelMore: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: COLORS.muted,
    textAlign: 'center',
  },
  voteHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    justifyContent: 'center',
    marginBottom: 4,
  },
  voteHeadText: {
    fontFamily: FONTS.label,
    fontSize: 12,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: COLORS.dangerBright,
  },
  voteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  voteName: {
    width: 84,
    fontFamily: FONTS.body,
    fontSize: 13,
    color: COLORS.cream,
  },
  voteNameElim: {
    color: COLORS.dangerBright,
    fontFamily: FONTS.bodyBold,
  },
  voteTrack: {
    flex: 1,
    height: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.4)',
    overflow: 'hidden',
  },
  voteFill: {
    height: '100%',
    borderRadius: 999,
  },
  voteCount: {
    width: 20,
    textAlign: 'right',
    fontFamily: FONTS.bodyBold,
    fontSize: 14,
    color: COLORS.goldBright,
  },
  caption: {
    fontFamily: FONTS.title,
    fontSize: 21,
    lineHeight: 28,
    color: COLORS.cream,
    textAlign: 'center',
    maxWidth: 300,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  hint: {
    position: 'absolute',
    bottom: 44,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 10,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(231,205,134,0.3)',
  },
  dotOn: {
    backgroundColor: COLORS.goldBright,
  },
  more: {
    fontFamily: FONTS.label,
    fontSize: 11,
    color: COLORS.goldBright,
  },
  tap: {
    fontFamily: FONTS.label,
    fontSize: 11,
    letterSpacing: 2.5,
    textTransform: 'uppercase',
    color: COLORS.muted,
  },
});
