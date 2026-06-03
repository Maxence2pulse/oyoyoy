// packages/engine/src/island-ability-mods.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { applyIslandEffect } from './island-effects.js';
import { defaultIslandMods } from './gold.js';
import type { GameState } from './types.js';

function atAbility(character: string, seed = 1, n = 12): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 60) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('restrictions de capacite par Carte Ile', () => {
  it('Scorbut : un acteur < 3 or ne peut que skipper', () => {
    let s = atAbility('medecin');
    if ((s.awaiting as { character?: string })?.character !== 'medecin') throw new Error('medecin non appele');
    const me = s.awaiting!.playerId;
    s.players.find((p) => p.id === me)!.gold = 2; // < 3
    s.islandMods = defaultIslandMods(); // l'ile du tour = Scorbut (mods neufs)
    applyIslandEffect(s, 'scorbut', []); // pose le seuil
    const legal = enumerateLegalActions(s, me);
    expect(legal.every((x) => x.type === 'ABILITY_SKIP')).toBe(true);
    expect(() => applyAction(s, { type: 'MEDECIN_HEAL', playerId: me, character: 'medecin', targetId: me })).toThrow();
  });

  it('Remedes perimes : le soin du Medecin = +1', () => {
    let s = atAbility('medecin');
    if ((s.awaiting as { character?: string })?.character !== 'medecin') throw new Error('medecin non appele');
    const me = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive)!; target.gold = 2;
    s.islandMods = defaultIslandMods(); // l'ile du tour = Remedes perimes (mods neufs)
    applyIslandEffect(s, 'remedes_perimes', []);
    s = applyAction(s, { type: 'MEDECIN_HEAL', playerId: me, character: 'medecin', targetId: target.id }).state;
    expect(s.players.find((p) => p.id === target.id)!.gold).toBe(3); // 2 + 1
  });
});
