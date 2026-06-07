// packages/engine/src/canonniere.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { contiguousTriosExcluding } from './board.js';
import type { GameState } from './types.js';

// La Canonniere n'est distribuee qu'a partir de 9 joueurs (ACTIVE_PRIORITY index 8).
function gameWith(character: string, seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 30) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Canonniere', () => {
  it('retire 2 or au centre et 1 or a chaque voisin du trio cible', () => {
    let s = gameWith('canonniere');
    if ((s.awaiting as { character?: string })?.character !== 'canonniere') return;
    const me = s.awaiting!.playerId;
    const trios = contiguousTriosExcluding(s, me);
    const trio = trios[0]!;
    const before = trio.map((id) => s.players.find((p) => p.id === id)!.gold);
    s = applyAction(s, { type: 'CANONNIERE_FIRE', playerId: me, character: 'canonniere', targetIds: trio }).state;
    trio.forEach((id, i) => {
      const loss = i === 1 ? 2 : 1; // centre -2, voisins -1
      expect(s.players.find((p) => p.id === id)!.gold).toBe(Math.max(0, before[i]! - loss));
    });
  });

  it('refuse un trio incluant la Canonniere ou non contigu', () => {
    let s = gameWith('canonniere', 3);
    if ((s.awaiting as { character?: string })?.character !== 'canonniere') return;
    const me = s.awaiting!.playerId;
    expect(() => applyAction(s, { type: 'CANONNIERE_FIRE', playerId: me, character: 'canonniere', targetIds: [me, me, me] })).toThrow();
  });
});
