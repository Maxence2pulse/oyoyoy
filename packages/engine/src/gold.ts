// packages/engine/src/gold.ts
import type { PlayerState, GameEvent } from './types.js';

/**
 * Ajuste l'or d'un joueur en respectant [0, maxGold].
 * Pousse un GOLD_CHANGED si la valeur change reellement, et un PLAYER_DIED si l'or atteint 0.
 * No-op sur un joueur deja mort.
 */
export function applyGoldDelta(player: PlayerState, delta: number, events: GameEvent[]): void {
  if (!player.alive) return;
  const before = player.gold;
  const after = Math.max(0, Math.min(player.maxGold, before + delta));
  const realDelta = after - before;
  if (realDelta === 0) return;
  player.gold = after;
  events.push({ type: 'GOLD_CHANGED', playerId: player.id, delta: realDelta, gold: after });
  if (after === 0) {
    player.alive = false;
    events.push({ type: 'PLAYER_DIED', playerId: player.id, cause: 'ZERO_GOLD' });
  }
}
