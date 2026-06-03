// packages/engine/src/cache_sang.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

/** Avance jusqu'a la requete ABILITY du personnage voulu, en skippant les autres. 12 joueurs pour inclure cache_sang. */
function gameWith(character: string, seed = 1, n = 12): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 60) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Cache-Sang', () => {
  it('pose une protection sur une cible (protectedBy + event PROTECTED)', () => {
    let s = gameWith('cache_sang');
    if ((s.awaiting as { character?: string })?.character !== 'cache_sang') throw new Error('cache_sang non appele');
    const me = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive && p.id !== me)!;
    const r = applyAction(s, { type: 'CACHE_SANG_PROTECT', playerId: me, character: 'cache_sang', targetId: target.id });
    s = r.state;
    expect(s.players.find((p) => p.id === target.id)!.protectedBy).toBe(me);
    expect(r.events.some((e) => e.type === 'PROTECTED' && e.targetId === target.id)).toBe(true);
  });
});
