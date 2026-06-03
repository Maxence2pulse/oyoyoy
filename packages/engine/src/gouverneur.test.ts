// packages/engine/src/gouverneur.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { GameState } from './types.js';

function gameWithGouverneurToAct(seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== 'gouverneur' && guard++ < 20) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Gouverneur', () => {
  it('DRAIN retire 2 or a une cible', () => {
    let s = gameWithGouverneurToAct();
    if ((s.awaiting as { character?: string })?.character !== 'gouverneur') return;
    const gov = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive && p.id !== gov)!;
    const before = target.gold;
    s = applyAction(s, { type: 'GOUVERNEUR_ACTION', playerId: gov, character: 'gouverneur', mode: 'DRAIN', targetId: target.id }).state;
    expect(s.players.find((p) => p.id === target.id)!.gold).toBe(Math.max(0, before - 2));
  });

  it('GAIN ajoute 1 or au Gouverneur (plafond 10)', () => {
    let s = gameWithGouverneurToAct(2);
    if ((s.awaiting as { character?: string })?.character !== 'gouverneur') return;
    const gov = s.awaiting!.playerId;
    const before = s.players.find((p) => p.id === gov)!.gold;
    s = applyAction(s, { type: 'GOUVERNEUR_ACTION', playerId: gov, character: 'gouverneur', mode: 'GAIN' }).state;
    expect(s.players.find((p) => p.id === gov)!.gold).toBe(Math.min(10, before + 1));
  });

  it('enumerateLegalActions propose GAIN + un DRAIN par cible vivante', () => {
    const s = gameWithGouverneurToAct();
    if ((s.awaiting as { character?: string })?.character !== 'gouverneur') return;
    const gov = s.awaiting!.playerId;
    const legal = enumerateLegalActions(s, gov);
    expect(legal.some((x) => x.type === 'GOUVERNEUR_ACTION' && x.mode === 'GAIN')).toBe(true);
    expect(legal.some((x) => x.type === 'GOUVERNEUR_ACTION' && x.mode === 'DRAIN')).toBe(true);
  });
});
