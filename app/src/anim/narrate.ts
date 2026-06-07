// narrate.ts — Pur : événement de jeu → descripteur de conséquence à animer.
//
// Chaque PublicEvent saillant devient une « étape de narration » : un visuel
// ancré sur une (ou deux) carte(s) + une icône MaterialCommunityIcons teintée +
// une légende FR (aucun emoji) + un drapeau auto (les événements mineurs passent
// tout seuls). toStep renvoie null pour ce qu'on ne narre pas (GAME_CREATED…).
//
// Module PUR (pas de React, pas d'I/O) → testable et réutilisable.

import { eventText, nameOf } from '@oye/client-core';
import type { PlayerView, PublicEvent } from '@oye/server';
import type { Phase } from '@oye/engine';
import { COLORS } from '../theme';
import type { IconName } from '../components/Icon';

/**
 * Conséquence visuelle à jouer. `byId` = l'AUTEUR de l'action (celui qui agit
 * sur la cible) quand il est connu → permet d'afficher « acteur → cible ».
 */
export type NarrationVisual =
  | { kind: 'gold'; playerId: string; delta: number; total: number; byId: string | null }
  | { kind: 'death'; playerId: string }
  | { kind: 'revive'; playerId: string; gold: number; byId: string | null }
  | { kind: 'swap'; aId: string; bId: string; mode: 'persona' | 'gold' }
  | { kind: 'sleep'; targetId: string; byId: string | null }
  | { kind: 'protect'; targetId: string; byId: string | null }
  | { kind: 'bewitch'; targetId: string; byId: string | null }
  | { kind: 'charm'; targetId: string; voteTargetId: string; byId: string | null }
  | { kind: 'phase'; phase: Phase; round: number }
  | { kind: 'island'; islandId: string; byId: string | null }
  | { kind: 'massGold'; changes: { playerId: string; delta: number }[] }
  | {
      kind: 'voteResult';
      tally: { targetId: string; votes: number }[];
      eliminatedId: string | null;
      tie: boolean;
    }
  | { kind: 'generic'; anchorId: string | null };

/** Données d'une étape (sans id — l'id est attribué par useNarration). */
export interface NarrationStepData {
  caption: string;
  visual: NarrationVisual;
  icon: IconName;
  tint: string;
  auto: boolean;
}

/** Étape de narration complète (file de useNarration). */
export interface NarrationStep extends NarrationStepData {
  id: number;
}

const VIOLET = '#a974d6';

/**
 * Convertit un événement en étape de narration, ou null si on ne le narre pas.
 * La légende vient de eventText (FR, sans emoji). Le visuel + l'icône rendent la
 * conséquence concrète.
 */
export function toStep(event: PublicEvent, view: PlayerView): NarrationStepData | null {
  const caption = eventText(event, view);

  switch (event.type) {
    // ----- non narrés -----
    case 'GAME_CREATED':
    case 'GAME_OVER': // la victoire est gérée par VictoryOverlay
      return null;

    // ----- annonce de phase (dans l'ordre, via la narration) -----
    case 'PHASE_ENTERED':
      return {
        caption,
        visual: { kind: 'phase', phase: event.phase, round: event.round },
        icon: phaseIcon(event.phase),
        tint: COLORS.gold,
        auto: true,
      };

    // ----- or -----
    case 'GOLD_CHANGED': {
      const gain = event.delta >= 0;
      return {
        caption,
        visual: {
          kind: 'gold',
          playerId: event.playerId,
          delta: event.delta,
          total: event.gold,
          byId: event.byPlayerId ?? null,
        },
        icon: gain ? 'plus-circle' : 'minus-circle',
        tint: gain ? COLORS.goldBright : COLORS.dangerBright,
        auto: false,
      };
    }

    // ----- vie / mort -----
    case 'PLAYER_DIED':
      return {
        caption,
        visual: { kind: 'death', playerId: event.playerId },
        icon: 'skull-crossbones',
        tint: COLORS.dangerBright,
        auto: false,
      };
    case 'PLAYER_REVIVED':
      return {
        caption,
        visual: { kind: 'revive', playerId: event.playerId, gold: event.gold, byId: event.byPlayerId ?? null },
        icon: 'star-four-points',
        tint: COLORS.goldBright,
        auto: false,
      };

    // ----- échanges -----
    case 'PERSONA_SWAPPED':
      return {
        caption,
        visual: { kind: 'swap', aId: event.playerA, bId: event.playerB, mode: 'persona' },
        icon: 'swap-horizontal',
        tint: COLORS.gold,
        auto: false,
      };
    case 'GOLD_SWAPPED':
      return {
        caption,
        visual: { kind: 'swap', aId: event.playerA, bId: event.playerB, mode: 'gold' },
        icon: 'swap-horizontal',
        tint: COLORS.gold,
        auto: false,
      };

    // ----- effets ciblés (nuit / jour) -----
    case 'CHARACTER_SLEPT':
      return {
        caption,
        visual: { kind: 'sleep', targetId: event.targetId, byId: event.byPlayerId ?? null },
        icon: 'sleep',
        tint: COLORS.bone,
        auto: false,
      };
    case 'BEWITCHED':
      return {
        caption,
        visual: { kind: 'bewitch', targetId: event.targetId, byId: event.byPlayerId ?? null },
        icon: 'auto-fix',
        tint: VIOLET,
        auto: false,
      };
    case 'CHARMED':
      return {
        caption,
        visual: {
          kind: 'charm',
          targetId: event.targetId,
          voteTargetId: event.voteTargetId,
          byId: event.byPlayerId ?? null,
        },
        icon: 'heart',
        tint: COLORS.dangerBright,
        auto: false,
      };
    case 'PROTECTED':
    case 'PROTECTION_REVEALED':
      return {
        caption,
        visual: { kind: 'protect', targetId: event.targetId, byId: event.byPlayerId ?? null },
        icon: 'shield',
        tint: '#5b8db8',
        auto: false,
      };

    // ----- génériques (bandeau + ancre éventuelle) -----
    // Révélation de l'île : affichée EN GRAND pour tous (attribuée au Capitaine).
    case 'ISLAND_DRAWN':
      return {
        caption,
        visual: { kind: 'island', islandId: event.islandId, byId: view.captainId },
        icon: 'palm-tree',
        tint: COLORS.gold,
        auto: false,
      };
    case 'ISLAND_CHOSEN':
    case 'ISLAND_REDRAWN':
      return {
        caption,
        visual: { kind: 'island', islandId: event.islandId, byId: event.byPlayerId },
        icon: 'palm-tree',
        tint: COLORS.gold,
        auto: false,
      };
    case 'ISLAND_EFFECT_APPLIED':
      return generic(caption, 'palm-tree', COLORS.gold, null, true);

    case 'FORCED_VOTE':
      return generic(caption, 'vote', COLORS.gold, event.voterId, true);
    case 'REVOTE':
      return generic(caption, 'vote', COLORS.gold, null, true);

    case 'VOTE_RESOLVED': {
      const cap =
        event.eliminatedId !== null
          ? `${nameOf(view, event.eliminatedId)} est jeté par-dessus bord !`
          : event.tie
            ? 'Égalité — le Gouverneur tranche.'
            : 'Personne n’est éliminé.';
      return {
        caption: cap,
        visual: {
          kind: 'voteResult',
          tally: event.tally,
          eliminatedId: event.eliminatedId,
          tie: event.tie,
        },
        icon: 'sword-cross',
        tint: COLORS.dangerBright,
        auto: false,
      };
    }

    case 'ORACLE_RESULT':
      return generic(caption, 'eye', COLORS.gold, event.aboutId, false);
    case 'PERSONA_PEEKED':
      return generic(caption, 'eye', COLORS.gold, event.aboutId, false);
    case 'FACTION_PEEKED':
      return generic(caption, 'eye', COLORS.gold, event.aboutId, false);

    case 'SACRIFICED':
      return generic(caption, 'water', COLORS.dangerBright, event.targetId, false);
    case 'CUISTOT_ROLLED':
      return generic(caption, 'dice-multiple', COLORS.gold, event.playerId, true);
    case 'MEDECIN_POTION':
      return generic(caption, 'flask-round-bottom', event.potion === 'POISON' ? COLORS.dangerBright : COLORS.gain, event.playerId, true);
    case 'HERITAGE_BEQUEATHED':
      return generic(caption, 'coffin', COLORS.gold, event.toId, false);

    case 'PERSONA_GIVEN':
      return generic(caption, 'swap-horizontal', COLORS.gold, event.toId, false);
    case 'PERSONA_TRADED':
      return generic(caption, 'swap-horizontal', COLORS.gold, event.targetId, false);
    case 'PERSONAS_SHUFFLED':
      return generic(caption, 'swap-horizontal', COLORS.gold, null, true);
    case 'FACTIONS_SHUFFLED':
      return generic(caption, 'shuffle-variant', COLORS.gold, null, true);
    case 'MEGALODON_REVEALED':
      return generic(caption, 'fish', COLORS.dangerBright, event.playerId, true);

    case 'PASSIVE_TRIGGERED':
      return generic(caption, 'flash', COLORS.goldBright, event.playerId, true);

    case 'ABILITY_SKIPPED':
    case 'PASSIVE_SKIPPED':
      return generic(caption, 'close-circle', COLORS.muted, event.playerId, true);
    case 'TRADE_REFUSED':
      return generic(caption, 'close-circle', COLORS.muted, event.targetId, true);

    case 'EQUIPAGE_ACTION':
      return generic(caption, 'ghost', VIOLET, event.playerId, true);

    default:
      // Filet : tout type non couvert → bandeau générique discret (jamais de crash).
      return generic(caption, 'anchor', COLORS.gold, null, true);
  }
}

function generic(
  caption: string,
  icon: IconName,
  tint: string,
  anchorId: string | null,
  auto: boolean,
): NarrationStepData {
  return { caption, visual: { kind: 'generic', anchorId }, icon, tint, auto };
}

function phaseIcon(phase: Phase): IconName {
  switch (phase) {
    case 'DECOUVERTE':
      return 'compass-rose';
    case 'NAVIGATION':
      return 'weather-sunny';
    case 'NUIT':
      return 'weather-night';
    case 'PLANCHE':
      return 'sword-cross';
    default:
      return 'flag-checkered';
  }
}

/**
 * Convertit une liste d'événements en étapes, en COALESCANT les changements d'or
 * consécutifs SANS auteur (effets d'île de groupe : « tous −1 or ») en UNE seule
 * étape « massGold » — sinon on se taperait un message par joueur.
 */
export function buildSteps(events: PublicEvent[], view: PlayerView): NarrationStepData[] {
  const out: NarrationStepData[] = [];
  let i = 0;
  while (i < events.length) {
    const e = events[i]!;
    const actorless = e.type === 'GOLD_CHANGED' && (e.byPlayerId === undefined || e.byPlayerId === null);
    if (actorless && e.type === 'GOLD_CHANGED') {
      const run: { playerId: string; delta: number }[] = [{ playerId: e.playerId, delta: e.delta }];
      let j = i + 1;
      while (j < events.length) {
        const n = events[j]!;
        if (n.type === 'GOLD_CHANGED' && (n.byPlayerId === undefined || n.byPlayerId === null)) {
          run.push({ playerId: n.playerId, delta: n.delta });
          j++;
        } else {
          break;
        }
      }
      if (run.length >= 2) {
        out.push(massGoldStep(run));
      } else {
        const s = toStep(e, view);
        if (s !== null) out.push(s);
      }
      i = j;
      continue;
    }
    const s = toStep(e, view);
    if (s !== null) out.push(s);
    i++;
  }
  return out;
}

function massGoldStep(changes: { playerId: string; delta: number }[]): NarrationStepData {
  const allNeg = changes.every((c) => c.delta < 0);
  const allPos = changes.every((c) => c.delta > 0);
  const tint = allNeg ? COLORS.dangerBright : allPos ? COLORS.goldBright : COLORS.gold;
  const first = changes[0]!.delta;
  const uniform = changes.every((c) => c.delta === first);
  const sign = first >= 0 ? '+' : '−';
  const caption = uniform
    ? `${changes.length} joueurs : ${sign}${Math.abs(first)} or`
    : `Effet de groupe (${changes.length} joueurs)`;
  return { caption, visual: { kind: 'massGold', changes }, icon: 'account-group', tint, auto: false };
}
