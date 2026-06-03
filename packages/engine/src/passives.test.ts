// packages/engine/src/passives.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { drainInterrupts } from './passives.js';
import type { GameState } from './types.js';

/**
 * Etat de base : une partie 7 joueurs creee normalement puis stabilisee.
 * On force awaiting=null et pendingInterrupts=[] pour piloter le drainage
 * manuellement (le socle ne pose pas encore d'offre par lui-meme).
 */
function baseState(): GameState {
  let s = createGame({ seed: 1, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s);
  s.awaiting = null;
  s.pendingInterrupts = [];
  return s;
}

describe('framework interruptions', () => {
  it('drainInterrupts pose awaiting=PASSIVE sur la premiere offre valide', () => {
    const s = baseState();
    s.pendingInterrupts = [{ kind: 'PIRATE_VENGEUR', playerId: s.players[0]!.id }];
    drainInterrupts(s);
    expect(s.awaiting).toEqual({
      type: 'PASSIVE',
      playerId: s.players[0]!.id,
      offer: { kind: 'PIRATE_VENGEUR', playerId: s.players[0]!.id },
    });
  });

  it('PASSIVE_SKIP consomme l offre et libere awaiting', () => {
    const s = baseState();
    s.pendingInterrupts = [{ kind: 'PIRATE_VENGEUR', playerId: s.players[0]!.id }];
    const drained = advance(s);
    expect(drained.awaiting?.type).toBe('PASSIVE');
    const actions = enumerateLegalActions(drained, s.players[0]!.id);
    expect(actions).toContainEqual({ type: 'PASSIVE_SKIP', playerId: s.players[0]!.id });
    const { state } = applyAction(drained, { type: 'PASSIVE_SKIP', playerId: s.players[0]!.id });
    expect(state.awaiting?.type).not.toBe('PASSIVE');
    expect(state.pendingInterrupts?.length ?? 0).toBe(0);
  });
});
