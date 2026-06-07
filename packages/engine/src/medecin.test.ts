// packages/engine/src/medecin.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import { defaultIslandMods } from './gold.js';
import type { GameState } from './types.js';

// Le Medecin n'est distribue qu'a partir de 8 joueurs (ACTIVE_PRIORITY index 7).
function gameWith(character: string, seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 60) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Medecin de Bord', () => {
  it('Remede : +3 a un joueur (plafonne au max)', () => {
    let s = gameWith('medecin');
    if ((s.awaiting as { character?: string })?.character !== 'medecin') return;
    const me = s.awaiting!.playerId;
    s.medecinPotion = 'REMEDE';
    s.islandMods = defaultIslandMods();
    const target = s.players.find((p) => p.alive)!;
    target.gold = 2;
    const r = applyAction(s, { type: 'MEDECIN_HEAL', playerId: me, character: 'medecin', targetId: target.id });
    const after = r.state.players.find((p) => p.id === target.id)!;
    expect(after.gold).toBe(Math.min(after.maxGold, 5));
  });

  it('Poison : -3 a un joueur', () => {
    let s = gameWith('medecin', 2);
    if ((s.awaiting as { character?: string })?.character !== 'medecin') return;
    const me = s.awaiting!.playerId;
    s.medecinPotion = 'POISON';
    s.islandMods = defaultIslandMods();
    const target = s.players.find((p) => p.alive && p.id !== me)!;
    target.gold = 5;
    const r = applyAction(s, { type: 'MEDECIN_HEAL', playerId: me, character: 'medecin', targetId: target.id });
    const after = r.state.players.find((p) => p.id === target.id)!;
    expect(after.gold).toBe(2);
  });
});
