// useNarration.ts — File de narration des événements, clic-pour-avancer.
//
// Détecte les NOUVEAUX événements de view.log (logique de diff reprise de
// l'ancien ActionFeed via une ref shownCount), les convertit en étapes via
// narrate.toStep, et les présente une par une. Les étapes `auto` avancent seules
// après un court délai ; les autres attendent un tap (advance()).
//
// Séquencement purement LOCAL : rythme l'affichage sur CE client sans bloquer le
// serveur ni les autres joueurs.

import { useEffect, useRef, useState } from 'react';
import type { PlayerView } from '@oye/server';
import type { Phase } from '@oye/engine';
import { buildSteps, type NarrationStep } from './narrate';

export interface UseNarrationResult {
  /** Étape en tête de file, ou null si rien à narrer. */
  current: NarrationStep | null;
  /**
   * Mode d'affichage de l'étape courante :
   *  - 'thinking' : on est SUR LE PLATEAU, le joueur qui va agir est mis en
   *    avant (spotlightId), pendant ~3 s (« réflexion » du bot). Pas d'overlay.
   *  - 'show' : le résumé de l'action est affiché ; il attend un TAP pour fermer.
   * Les étapes mineures (phases, îles, passes) sont en 'show' bref (auto).
   */
  /** Joueur mis en avant sur le plateau pendant l'étape courante (sinon null). */
  spotlightId: string | null;
  /** Nombre d'étapes restantes après la courante (pour la pastille « +N »). */
  remaining: number;
  /** Consomme l'étape courante (auto). */
  advance: () => void;
  /**
   * Phase en cours de NARRATION (pour faire évoluer l'ambiance de l'écran au fil
   * du récit), ou null quand la narration est au repos.
   */
  phaseOverride: Phase | null;
}

const MINOR_MS = 2200; // durée d'affichage d'une étape mineure (phase/île/passe)
const SHOW_MS = 4500; // durée d'affichage d'une interaction (laisse le temps de lire/comprendre)

/** Joueur qui AGIT dans une étape (pour la surbrillance pendant la réflexion). */
function actorOf(step: NarrationStep): string | null {
  const v = step.visual;
  switch (v.kind) {
    case 'gold':
      return v.byId ?? v.playerId;
    case 'revive':
      return v.byId ?? v.playerId;
    case 'sleep':
    case 'protect':
    case 'bewitch':
    case 'charm':
      return v.byId ?? v.targetId;
    case 'swap':
      return v.aId;
    case 'death':
      return v.playerId;
    case 'generic':
      return v.anchorId;
    case 'island':
      return v.byId;
    case 'massGold':
    case 'voteResult':
    case 'phase':
      return null;
  }
}

export function useNarration(view: PlayerView): UseNarrationResult {
  const log = view.log;

  const shownCount = useRef<number | null>(null);
  const nextId = useRef(0);
  const [queue, setQueue] = useState<NarrationStep[]>([]);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Détecte les nouveaux événements et empile leurs étapes.
  useEffect(() => {
    if (shownCount.current === null) {
      // Multijoueur synchronisé : on NE rejoue PAS l'historique — on se cale sur
      // l'état courant. C'est le SERVEUR qui cadence la narration (3 s/étape) et
      // diffuse chaque étape à tous les téléphones en même temps.
      shownCount.current = log.length;
      return;
    }
    if (log.length > shownCount.current) {
      const fresh = log.slice(shownCount.current);
      shownCount.current = log.length;
      const steps = buildSteps(fresh, view).map((d) => ({ ...d, id: nextId.current++ }));
      if (steps.length > 0) {
        setQueue((q) => [...q, ...steps]);
      }
    } else if (log.length < shownCount.current) {
      // Log réinitialisé (nouvelle partie) : resync sans rejouer.
      shownCount.current = log.length;
      setQueue([]);
    }
    // view est volontairement hors deps : on ne réagit qu'au changement de log.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log]);

  const current = queue.length > 0 ? queue[0]! : null;

  const advance = (): void => {
    if (!mounted.current) return;
    setQueue((q) => q.slice(1));
  };

  // Auto-avance : chaque étape s'affiche un temps fixe puis passe TOUTE SEULE
  // (plus de clic). Le serveur cadence à ~3 s/étape ; on s'aligne dessus.
  useEffect(() => {
    if (current === null) return;
    const ms = current.auto ? MINOR_MS : SHOW_MS;
    const t = setTimeout(() => {
      if (mounted.current) setQueue((q) => (q.length > 0 && q[0]!.id === current.id ? q.slice(1) : q));
    }, ms);
    return () => clearTimeout(t);
  }, [current]);

  // Phase narrée : PERSISTE (ne retombe pas à null au repos) pour que l'ambiance
  // ne change qu'une fois la narration arrivée à la nouvelle phase.
  const [phaseOverride, setPhaseOverride] = useState<Phase | null>(null);
  useEffect(() => {
    if (current !== null && current.visual.kind === 'phase') {
      setPhaseOverride(current.visual.phase);
    }
  }, [current]);

  // Joueur mis en avant pendant l'étape courante (scroll + surbrillance).
  const spotlightId = current !== null ? actorOf(current) : null;

  return { current, spotlightId, remaining: Math.max(0, queue.length - 1), advance, phaseOverride };
}
