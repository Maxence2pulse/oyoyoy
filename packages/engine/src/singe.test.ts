// packages/engine/src/singe.test.ts
// Note: Le Singe est distribue a partir de 7 joueurs (ACTIVE_PRIORITY position 7, 0-indexed 6).
// Le helper utilise 7 joueurs, effectif suffisant.
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 40) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Singe', () => {
  it('echange les cartes Personnage avec la cible (hors Gouverneur)', () => {
    let s = gameWith('singe');
    if ((s.awaiting as { character?: string })?.character !== 'singe') return;
    const me = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive && p.id !== me && p.character !== 'gouverneur')!;
    const myChar = s.players.find((p) => p.id === me)!.character;
    const targetChar = target.character;
    const r = applyAction(s, { type: 'SINGE_SWAP', playerId: me, character: 'singe', targetId: target.id });
    s = r.state;
    expect(s.players.find((p) => p.id === me)!.character).toBe(targetChar);
    expect(s.players.find((p) => p.id === target.id)!.character).toBe(myChar);
    expect(r.events.some((e) => e.type === 'PERSONA_SWAPPED')).toBe(true);
  });

  it('refuse d echanger avec le Gouverneur', () => {
    let s = gameWith('singe', 7);
    if ((s.awaiting as { character?: string })?.character !== 'singe') return;
    const me = s.awaiting!.playerId;
    const gov = s.players.find((p) => p.character === 'gouverneur' && p.alive);
    if (!gov) return;
    expect(() => applyAction(s, { type: 'SINGE_SWAP', playerId: me, character: 'singe', targetId: gov.id })).toThrow();
  });
});
