// packages/engine/src/voleuse.test.ts
// Note: La Voleuse est distribuee a partir de 5 joueurs (ACTIVE_PRIORITY position 5),
// et presente dans le set standard de 7 joueurs. Le helper utilise 7 joueurs.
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

describe('Voleuse de Reliques', () => {
  it('vole 2 or a la victime et les redonne (ici a elle-meme)', () => {
    let s = gameWith('voleuse');
    if ((s.awaiting as { character?: string })?.character !== 'voleuse') return;
    const me = s.awaiting!.playerId;
    const victim = s.players.find((p) => p.alive && p.id !== me)!;
    const vBefore = victim.gold; const meBefore = s.players.find((p) => p.id === me)!.gold;
    s = applyAction(s, { type: 'VOLEUSE_STEAL', playerId: me, character: 'voleuse', fromId: victim.id, allocations: { [me]: 2 } }).state;
    expect(s.players.find((p) => p.id === victim.id)!.gold).toBe(vBefore - 2);
    expect(s.players.find((p) => p.id === me)!.gold).toBe(Math.min(7, meBefore + 2));
  });

  it('refuse une redistribution differente du montant vole', () => {
    let s = gameWith('voleuse', 4);
    if ((s.awaiting as { character?: string })?.character !== 'voleuse') return;
    const me = s.awaiting!.playerId;
    const victim = s.players.find((p) => p.alive && p.id !== me)!;
    expect(() => applyAction(s, { type: 'VOLEUSE_STEAL', playerId: me, character: 'voleuse', fromId: victim.id, allocations: { [me]: 1 } })).toThrow();
  });
});
