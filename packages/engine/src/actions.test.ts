// packages/engine/src/actions.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { GameState } from './types.js';

/** Avance en passant systematiquement les requetes ABILITY (Plan 2). */
function advanceSkippingAbilities(s: GameState): GameState {
  let cur = advance(s);
  let guard = 0;
  while (cur.awaiting?.type === 'ABILITY' && guard++ < 200) {
    const a = cur.awaiting;
    cur = applyAction(cur, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return cur;
}

function gameAtVote(n = 7, seed = 4): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advanceSkippingAbilities(s);
  s = advanceSkippingAbilities(s);
  return s;
}

describe('applyAction', () => {
  it('rejette une action d un joueur qui n est pas attendu', () => {
    const s = gameAtVote();
    const other = s.players.find((p) => p.id !== s.awaiting!.playerId)!;
    expect(() => applyAction(s, { type: 'VOTE_DECLARE', playerId: other.id, willVote: true })).toThrow();
  });

  it('ne mute pas l etat d entree (immutabilite)', () => {
    const s = gameAtVote();
    const snapshot = structuredClone(s);
    applyAction(s, { type: 'VOTE_DECLARE', playerId: s.awaiting!.playerId, willVote: true });
    expect(s).toEqual(snapshot);
  });

  it('apres la derniere action de vote, advance resout et passe au tour suivant', () => {
    let s = gameAtVote(7, 4);
    let guard = 0;
    while (s.phase === 'PLANCHE' && s.awaiting && guard++ < 100) {
      const a = s.awaiting;
      if (a.type === 'VOTE_DECLARE') {
        s = applyAction(s, { type: 'VOTE_DECLARE', playerId: a.playerId, willVote: false }).state;
      }
    }
    // personne n'a vote -> resolution sans mort -> tour suivant
    s = advance(s);
    expect(s.round).toBeGreaterThan(2);
  });
});

describe('enumerateLegalActions', () => {
  it('propose VOTE_DECLARE (oui/non) au votant attendu', () => {
    const s = gameAtVote();
    const voterId = s.awaiting!.playerId;
    const legal = enumerateLegalActions(s, voterId);
    expect(legal).toContainEqual({ type: 'VOTE_DECLARE', playerId: voterId, willVote: true });
    expect(legal).toContainEqual({ type: 'VOTE_DECLARE', playerId: voterId, willVote: false });
  });

  it('ne propose rien a un joueur non attendu', () => {
    const s = gameAtVote();
    const other = s.players.find((p) => p.id !== s.awaiting!.playerId)!;
    expect(enumerateLegalActions(s, other.id)).toEqual([]);
  });

  it('propose une cible vivante par VOTE_TARGET', () => {
    let s = gameAtVote();
    const voterId = s.awaiting!.playerId;
    s = applyAction(s, { type: 'VOTE_DECLARE', playerId: voterId, willVote: true }).state;
    const legal = enumerateLegalActions(s, voterId);
    expect(legal.length).toBeGreaterThan(0);
    expect(legal.every((a) => a.type === 'VOTE_TARGET')).toBe(true);
  });
});
