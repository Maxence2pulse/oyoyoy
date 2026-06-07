// packages/engine/src/board.ts
import type { CharacterId } from '@oye/content';
import type { GameState } from './types.js';

/** Voisins immediats [gauche, droite] dans l'ordre de table circulaire (tous joueurs, vivants ou non). */
export function neighbors(s: GameState, playerId: string): [string, string] {
  const n = s.players.length;
  const i = s.players.findIndex((p) => p.id === playerId);
  if (i < 0) throw new Error(`Joueur inconnu: ${playerId}`);
  const left = s.players[(i - 1 + n) % n]!;
  const right = s.players[(i + 1) % n]!;
  return [left.id, right.id];
}

/**
 * Tous les trios de 3 sieges contigus (circulaires) composes de joueurs VIVANTS
 * et n'incluant pas `excludeId`. Utilise par la Canonniere.
 */
export function contiguousTriosExcluding(s: GameState, excludeId: string): string[][] {
  const n = s.players.length;
  const trios: string[][] = [];
  for (let start = 0; start < n; start++) {
    const trio = [s.players[start]!, s.players[(start + 1) % n]!, s.players[(start + 2) % n]!];
    if (trio.some((p) => p.id === excludeId)) continue;
    if (trio.some((p) => !p.alive)) continue;
    if (new Set(trio.map((p) => p.id)).size !== 3) continue; // tables < 3 vivants
    trios.push(trio.map((p) => p.id));
  }
  // Dedupliquer (petites tables)
  const seen = new Set<string>();
  return trios.filter((t) => {
    const key = t.join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Vrai si `actorId` est l'un des deux voisins immediats de `targetId`. */
export function areNeighbors(s: GameState, actorId: string, targetId: string): boolean {
  const [left, right] = neighbors(s, targetId);
  return actorId === left || actorId === right;
}

/**
 * Vrai si `targetId` est un Pêcheur vivant immunisé vis-à-vis de `actorId` (l'un de
 * ses deux voisins immédiats). Le Pêcheur est insensible aux capacités négatives ET
 * aux votes de ses voisins (livret).
 */
export function pecheurImmuneFrom(s: GameState, actorId: string, targetId: string): boolean {
  const target = s.players.find((p) => p.id === targetId);
  if (!target || target.character !== 'pecheur' || !target.alive) return false;
  return areNeighbors(s, actorId, targetId);
}

/**
 * Audience d'un événement de Nuit (secret) : les `involved` (acteur, cible…)
 * plus tous les Somnambules vivants (qui « gardent les yeux ouverts » la nuit).
 * Dédupliquée. Les non-listés ne verront pas l'événement.
 */
export function nightAudience(s: GameState, involved: string[]): string[] {
  const somnambules = s.players.filter((p) => p.alive && p.character === 'somnambule').map((p) => p.id);
  return [...new Set([...involved, ...somnambules])];
}

export function lastTargetOf(s: GameState, character: CharacterId): string | undefined {
  return s.lastTargets?.[character];
}

export function setLastTarget(s: GameState, character: CharacterId, targetId: string): void {
  s.lastTargets ??= {};
  s.lastTargets[character] = targetId;
}
