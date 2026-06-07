// packages/engine/src/sirene.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1, n = 12): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 60) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Sirene', () => {
  it('envoute une cible avec une cible de vote imposee (forcedVoteTarget + CHARMED)', () => {
    let s = gameWith('sirene');
    if ((s.awaiting as { character?: string })?.character !== 'sirene') throw new Error('sirene non appelee');
    const me = s.awaiting!.playerId;
    const victim = s.players.find((p) => p.alive && p.id !== me && p.character !== 'gouverneur')!;
    const voteTarget = s.players.find((p) => p.alive && p.id !== me && p.id !== victim.id && p.character !== 'gouverneur')!;
    const r = applyAction(s, { type: 'SIRENE_CHARM', playerId: me, character: 'sirene', targetId: victim.id, voteTargetId: voteTarget.id });
    s = r.state;
    expect(s.players.find((p) => p.id === victim.id)!.forcedVoteTarget).toBe(voteTarget.id);
    expect(r.events.some((e) => e.type === 'CHARMED' && e.targetId === victim.id)).toBe(true);
  });

  it('refuse une cible de vote illegale (le Gouverneur)', () => {
    let s = gameWith('sirene', 2);
    if ((s.awaiting as { character?: string })?.character !== 'sirene') throw new Error('sirene non appelee');
    const me = s.awaiting!.playerId;
    const victim = s.players.find((p) => p.alive && p.id !== me && p.character !== 'gouverneur')!;
    const gov = s.players.find((p) => p.character === 'gouverneur')!;
    expect(() => applyAction(s, { type: 'SIRENE_CHARM', playerId: me, character: 'sirene', targetId: victim.id, voteTargetId: gov.id })).toThrow();
  });
});
