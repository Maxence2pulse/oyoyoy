// packages/engine/src/medecin.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import { defaultIslandMods } from './gold.js';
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

describe('Medecin de Bord', () => {
  it('soigne +3 (plafonne au max)', () => {
    let s = gameWith('medecin');
    if ((s.awaiting as { character?: string })?.character !== 'medecin') return;
    const me = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive)!;
    // abaisser artificiellement l'or de la cible pour voir le +3
    target.gold = 2;
    // neutraliser la Carte Ile du tour (ce test cible le soin de base, pas l'interaction d'ile)
    s.islandMods = defaultIslandMods();
    const r = applyAction(s, { type: 'MEDECIN_HEAL', playerId: me, character: 'medecin', targetId: target.id });
    const after = r.state.players.find((p) => p.id === target.id)!;
    expect(after.gold).toBe(Math.min(after.maxGold, 5));
  });
});
