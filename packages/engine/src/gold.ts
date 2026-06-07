// packages/engine/src/gold.ts
import type { PlayerState, GameEvent, GameState, IslandMods } from './types.js';
import { onDeath, enqueueNeighborGainOffer } from './passives.js';

export function defaultIslandMods(): IslandMods {
  return {
    goldGainBonus: 0, goldGainMultiplier: 1, noGoldGain: false, extraLossPerLoss: 0,
    voteCostOverride: null, skipNavigation: false, skipPlanche: false, doublePlanche: false,
    abilityGoldCost: 0, scorbutThreshold: null, medecinCap: null, sacrificedId: null,
    retaliateOnLoss: false, sireneTwice: false, singeCanSwapGold: false,
    cuistotDisabled: false, cuistotPoison: false, gouverneurAmiralDisabled: false, feminineVotesDouble: false,
  };
}

export type GoldKind = 'GAIN' | 'LOSS' | 'NEUTRAL';

/**
 * Ajuste l'or en tenant compte des modificateurs de la Carte Ile du tour.
 * - GAIN : bonus + multiplicateur ; annule si noGoldGain.
 * - LOSS : perte aggravee par extraLossPerLoss.
 * - NEUTRAL : transfert d'or (Voleuse, Moine, vote) — non modifie.
 * Delegue le clamp + la mort a applyGoldDelta.
 */
export function changeGold(s: GameState, player: PlayerState, rawDelta: number, events: GameEvent[], kind: GoldKind, byPlayerId?: string): void {
  const m = s.islandMods;
  let delta = rawDelta;
  if (m) {
    if (kind === 'GAIN' && rawDelta > 0) {
      delta = m.noGoldGain ? 0 : Math.floor(rawDelta * m.goldGainMultiplier) + m.goldGainBonus;
    } else if (kind === 'LOSS' && rawDelta < 0) {
      delta = rawDelta - m.extraLossPerLoss;
    }
  }
  const before = player.gold;
  applyGoldDelta(s, player, delta, events, byPlayerId);
  // Hook Banquier : un voisin a gagne de l'or (hors application d'effet d'Ile).
  if (kind === 'GAIN' && player.gold > before) {
    enqueueNeighborGainOffer(s, player.id);
  }
}

/**
 * Ajuste l'or d'un joueur en respectant [0, maxGold].
 * Pousse un GOLD_CHANGED si la valeur change reellement, et un PLAYER_DIED si l'or atteint 0.
 * No-op sur un joueur deja mort.
 */
export function applyGoldDelta(s: GameState, player: PlayerState, delta: number, events: GameEvent[], byPlayerId?: string): void {
  if (!player.alive) return;
  const before = player.gold;
  const after = Math.max(0, Math.min(player.maxGold, before + delta));
  const realDelta = after - before;
  if (realDelta === 0) return;
  player.gold = after;
  events.push(
    byPlayerId === undefined
      ? { type: 'GOLD_CHANGED', playerId: player.id, delta: realDelta, gold: after }
      : { type: 'GOLD_CHANGED', playerId: player.id, delta: realDelta, gold: after, byPlayerId },
  );
  if (after === 0) {
    player.alive = false;
    events.push({ type: 'PLAYER_DIED', playerId: player.id, cause: 'ZERO_GOLD' });
    onDeath(s, player.id, 'ZERO_GOLD', events);
  }
}
