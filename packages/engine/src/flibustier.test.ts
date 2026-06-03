// packages/engine/src/flibustier.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 30) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Flibustier', () => {
  it('retire 3 or a la cible', () => {
    let s = gameWith('flibustier');
    if ((s.awaiting as { character?: string })?.character !== 'flibustier') return;
    const me = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive && p.id !== me)!;
    const before = target.gold;
    s = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: me, character: 'flibustier', targetId: target.id }).state;
    expect(s.players.find((p) => p.id === target.id)!.gold).toBe(Math.max(0, before - 3));
  });
});
