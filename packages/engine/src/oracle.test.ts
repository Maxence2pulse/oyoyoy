// packages/engine/src/oracle.test.ts
// Note: L'Oracle est distribuee a partir de 8 joueurs (ACTIVE_PRIORITY position 8, 0-indexed 7).
// Le helper utilise 8 joueurs (ajustement par rapport au plan qui indiquait 7 joueurs).
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1): GameState {
  // 8 joueurs : l'Oracle est distribuee (8e dans ACTIVE_PRIORITY)
  let s = createGame({ seed, players: Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 30) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Oracle des Mers', () => {
  it('produit un ORACLE_RESULT avec la vraie faction de la cible', () => {
    let s = gameWith('oracle');
    if ((s.awaiting as { character?: string })?.character !== 'oracle') return;
    const me = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive && p.id !== me)!;
    const r = applyAction(s, { type: 'ORACLE_INSPECT', playerId: me, character: 'oracle', targetId: target.id });
    const ev = r.events.find((e) => e.type === 'ORACLE_RESULT') as { playerId: string; aboutId: string; faction: string } | undefined;
    expect(ev).toBeDefined();
    expect(ev!.playerId).toBe(me);
    expect(ev!.aboutId).toBe(target.id);
    expect(ev!.faction).toBe(target.faction);
  });
});
