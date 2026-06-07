// SeatBand.tsx — La « table » : tous les sièges en ORDRE, carrousel infini.
// La carte centrale est grande et pleine ; les voisines rétrécissent et
// s'estompent (agrandissement + opacité, SANS effet 3D). La boucle est sans fin
// (3 copies recadrées sur la copie centrale) ; l'ordre des voisins est
// significatif (capacités de voisinage). Le joueur local est inclus (« toi »).
//
// La position de scroll brute est écrite EN TEMPS RÉEL (thread UI) dans `scrollX`
// (pour les transforms coverflow) et dans `centeredPos` (index fractionnaire du
// board centré → curseur SeatPager). Recentrage doux sur le joueur actif, hors
// narration.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import type { PublicPlayer } from '@oye/server';
import type { Faction } from '@oye/content';
import { SeatCard, seatPanelWidth } from './SeatCard';

const GAP = 20;
const COPIES = 3; // assez pour boucler ; on recadre sur la copie centrale
const PAD = 4; // paddingHorizontal du contenu (cf. contentContainerStyle)
const SETTLE_MS = 300; // délai après la fin de la narration avant de recentrer
const WINDOW = 4; // fenêtrage : on ne MONTE que les sièges à ±WINDOW (circulaire) du centre

/** Un siège en coverflow : transform 3D selon sa distance au centre de l'écran. */
function CoverItem({
  k,
  scrollX,
  stride,
  panelW,
  vw,
  children,
}: {
  k: number; // index GLOBAL (sur les 3 copies)
  scrollX: SharedValue<number>;
  stride: number;
  panelW: number;
  vw: number;
  children: React.ReactNode;
}): React.JSX.Element {
  const style = useAnimatedStyle(() => {
    if (vw === 0 || stride === 0) return {};
    // Distance signée au centre de l'écran, en unités de « siège ».
    const itemCenter = PAD + k * stride + panelW / 2;
    const d = (itemCenter - (scrollX.value + vw / 2)) / stride;
    const ad = Math.min(Math.abs(d), 2.5);
    // PAS d'effet 3D : agrandissement (centre) + opacité…
    const scale = interpolate(ad, [0, 1, 2.5], [1, 0.82, 0.64], Extrapolation.CLAMP);
    const opacity = interpolate(ad, [0, 1, 2.2], [1, 0.82, 0.45], Extrapolation.CLAMP);
    // …+ léger rapprochement des voisines (sans les coller à la carte centrale).
    const tx = interpolate(
      d,
      [-2, -1, 0, 1, 2],
      [panelW * 0.22, panelW * 0.11, 0, -panelW * 0.11, -panelW * 0.22],
      Extrapolation.CLAMP,
    );
    return { opacity, zIndex: Math.round(50 - ad * 10), transform: [{ translateX: tx }, { scale }] };
  }, [k, stride, panelW, vw]);

  return <Animated.View style={[{ width: panelW, marginRight: GAP }, style]}>{children}</Animated.View>;
}

interface SeatBandProps {
  /** Tous les joueurs en ORDRE de sièges (view.players). */
  players: PublicPlayer[];
  meId: string;
  activeId: string | null;
  /** Vrai pendant la narration plein écran → on NE recentre PAS (récit en cours). */
  narrating?: boolean;
  avatars: Record<string, string>;
  /** Largeur d'une carte (déjà ajustée). */
  cardWidth: number;
  cardTint: string;
  activeGlow: string;
  knownFactions: Map<string, Faction>;
  onZoom: (p: PublicPlayer) => void;
  /** Position fractionnaire (0..n) du board centré, écrite en continu (curseur). */
  centeredPos?: SharedValue<number>;
}

function SeatBandImpl({
  players,
  meId,
  activeId,
  narrating = false,
  avatars,
  cardWidth,
  cardTint,
  activeGlow,
  knownFactions,
  onZoom,
  centeredPos,
}: SeatBandProps): React.JSX.Element {
  const aref = useAnimatedRef<Animated.ScrollView>();
  const scrollX = useSharedValue(0); // offset brut (pour les transforms coverflow)
  const lastG = useSharedValue(-99999); // dernier index global signalé (anti-spam)
  const viewportW = useRef(0); // largeur RÉELLE du ScrollView (≠ fenêtre : marges)
  const centeredId = useRef<string | null>(null); // dernier joueur EFFECTIVEMENT centré
  const [vw, setVw] = useState(0); // viewport en state (aimantation + coverflow)

  const n = players.length;
  const panelW = seatPanelWidth(cardWidth);
  const stride = panelW + GAP; // largeur d'un siège + écart
  const copyW = n * stride; // largeur d'une copie complète de la table

  // Fenêtrage : SIÈGE (0..n-1) au centre. On ne monte que les sièges à ±WINDOW
  // (distance CIRCULAIRE) — dans les 3 copies. Invariant au recadrage des copies
  // (pas de bascule de fenêtre au bouclage → plus de clipping).
  const [centerSeat, setCenterSeat] = useState(() => {
    const idx = activeId !== null ? players.findIndex((p) => p.id === activeId) : -1;
    return idx >= 0 ? idx : Math.floor(n / 2);
  });

  // Magnétisme : offset qui CENTRE chaque siège (sur les 3 copies). Au relâcher,
  // le scroll se cale sur l'un d'eux → une planche est toujours bien centrée.
  const snapOffsets = useMemo(() => {
    if (vw === 0 || stride === 0) return undefined;
    const half = Math.max(0, (vw - panelW) / 2);
    return Array.from({ length: COPIES * n }, (_, k) => Math.max(0, PAD + k * stride - half));
  }, [vw, stride, panelW, n]);

  // Scrolle (JS) pour centrer le joueur `id`. Renvoie true si applicable (viewport
  // mesuré). On garde la cible dans la bande centrale [copyW, 2·copyW[ pour ne pas
  // déclencher le recadrage sans couture en plein vol.
  const scrollToId = useCallback(
    (id: string | null, animated: boolean): boolean => {
      if (copyW === 0 || viewportW.current === 0) return false;
      const idx = id !== null ? players.findIndex((p) => p.id === id) : -1;
      let x = idx >= 0 ? PAD + copyW + idx * stride - Math.max(0, (viewportW.current - panelW) / 2) : copyW;
      if (x < copyW) x += copyW;
      else if (x >= 2 * copyW) x -= copyW;
      aref.current?.scrollTo({ x, animated });
      return true;
    },
    [copyW, players, stride, panelW, aref],
  );

  // Handler de scroll SUR LE THREAD UI : (1) offset brut pour le coverflow,
  // (2) index fractionnaire pour le curseur, (3) recadrage de boucle sans couture.
  const half = Math.max(0, (vw - panelW) / 2);
  const onScroll = useAnimatedScrollHandler(
    {
      onScroll: (e) => {
        const x = e.contentOffset.x;
        scrollX.value = x;
        if (centeredPos && stride > 0 && n > 0) {
          let p = (x - PAD + half) / stride;
          p = ((p % n) + n) % n;
          centeredPos.value = p;
        }
        // Fenêtrage : siège au centre (mod n) → met à jour l'état (anti-spam).
        if (stride > 0 && n > 0) {
          const g = Math.round((x - PAD + half) / stride);
          const s = ((g % n) + n) % n;
          if (s !== lastG.value) {
            lastG.value = s;
            runOnJS(setCenterSeat)(s);
          }
        }
        if (copyW > 0) {
          if (x < copyW) scrollTo(aref, x + copyW, 0, false);
          else if (x >= 2 * copyW) scrollTo(aref, x - copyW, 0, false);
        }
      },
    },
    [stride, half, n, copyW, centeredPos],
  );

  // Mémorise la largeur du viewport ; à la PREMIÈRE mesure, positionne (sans anim)
  // sur le joueur actif → centrage fiable une fois la largeur connue.
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const w = e.nativeEvent.layout.width;
      viewportW.current = w;
      setVw(w);
      if (!narrating && scrollToId(activeId, false)) centeredId.current = activeId;
    },
    [activeId, narrating, scrollToId],
  );

  // Si la largeur de contenu change (cartes redimensionnées…), recadre sur la cible.
  const onContentSize = useCallback(() => {
    if (!narrating) scrollToId(centeredId.current ?? activeId, false);
  }, [narrating, activeId, scrollToId]);

  // Recentre EN DOUCEUR quand le tour change — mais PAS pendant la narration, et
  // avec un court délai pour que le plateau soit bien revenu à l'écran (sinon le
  // scroll serait masqué par le récit, et donc invisible).
  useEffect(() => {
    if (narrating || activeId === null || activeId === centeredId.current) return;
    const t = setTimeout(() => {
      if (scrollToId(activeId, true)) centeredId.current = activeId;
    }, SETTLE_MS);
    return () => clearTimeout(t);
  }, [activeId, narrating, scrollToId]);

  // 3 copies de la liste (clés stables par copie + id), chacune en coverflow.
  // FENÊTRAGE : on ne MONTE la SeatCard (lourde) que si la carte est à ±WINDOW du
  // centre ; sinon l'item reste un simple placeholder dimensionné (layout/scroll
  // préservés). → ~7 cartes montées au lieu de 3×N.
  const loop = [];
  for (let c = 0; c < COPIES; c++) {
    for (let i = 0; i < n; i++) {
      const p = players[i]!;
      const k = c * n + i;
      // Distance CIRCULAIRE du siège i au siège central (gère le bouclage).
      const dist = Math.abs(i - centerSeat);
      const full = Math.min(dist, n - dist) <= WINDOW;
      loop.push(
        <CoverItem key={`${c}:${p.id}`} k={k} scrollX={scrollX} stride={stride} panelW={panelW} vw={vw}>
          {full ? (
            <SeatCard
              player={p}
              isActive={p.id === activeId}
              isMe={p.id === meId}
              width={cardWidth}
              avatar={avatars[p.id] ?? null}
              onZoom={onZoom}
              cardTint={cardTint}
              activeGlow={activeGlow}
              faction={knownFactions.get(p.id) ?? null}
            />
          ) : null}
        </CoverItem>,
      );
    }
  }

  return (
    <Animated.ScrollView
      ref={aref}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={onLayout}
      onContentSizeChange={onContentSize}
      onScroll={onScroll}
      scrollEventThrottle={16}
      snapToOffsets={snapOffsets}
      snapToStart={false}
      snapToEnd={false}
      decelerationRate="fast"
      contentContainerStyle={{ alignItems: 'center', paddingHorizontal: PAD }}
    >
      {loop}
    </Animated.ScrollView>
  );
}

// Mémoïsé : ne re-rend QUE si ses props changent (pas au clic/zoom du parent),
// d'où l'ouverture instantanée des modales sans reconcilier le carrousel.
export const SeatBand = React.memo(SeatBandImpl);
