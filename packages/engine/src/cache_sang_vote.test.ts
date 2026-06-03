// packages/engine/src/cache_sang_vote.test.ts
import { describe, it, expect } from 'vitest';
import { openVote, resolveVoteIfReady, governorTiebreak } from './voting.js';
import type { GameState, PlayerState } from './types.js';

function P(id: string, over: Partial<PlayerState> = {}): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character: 'flibustier', gold: 5, maxGold: 7, alive: true, ...over };
}
function gs(players: PlayerState[]): GameState {
  return { players, phase: 'PLANCHE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [] };
}

describe('Cache-Sang — relance apres protection', () => {
  it('si le condamne est protege, la protection est revelee et un nouveau vote est ouvert', () => {
    // 3 votants ciblent 'victim' (protege par 'cs')
    const players = [
      P('gov', { character: 'gouverneur' }),
      P('a'), P('b'), P('c'),
      P('victim', { protectedBy: 'cs' }),
      P('cs', { character: 'cache_sang' }),
    ];
    const s = gs(players);
    openVote(s);
    // simuler : a, b, c ont vote victim ; tous ont decide
    s.vote!.voters = ['a', 'b', 'c'];
    s.vote!.ballots = { a: 'victim', b: 'victim', c: 'victim' };
    s._declined = players.filter((p) => !['a', 'b', 'c'].includes(p.id) && p.character !== 'gouverneur').map((p) => p.id);
    s.awaiting = null;
    const done = resolveVoteIfReady(s);
    // victim protege -> pas finalise, protection revelee, nouveau vote ouvert
    expect(s.players.find((p) => p.id === 'victim')!.alive).toBe(true);
    expect(s._protectionUsed).toBe(true);
    expect(s.players.find((p) => p.id === 'victim')!.protectedBy ?? null).toBeNull();
    expect(s.log.some((e) => e.type === 'PROTECTION_REVEALED')).toBe(true);
    expect(s.log.some((e) => e.type === 'REVOTE')).toBe(true);
    // un nouveau vote est ouvert (awaiting VOTE_DECLARE ou done=false)
    expect(done).toBe(false);
  });

  it('lors de la relance, le protege peut etre condamne (protection deja consommee)', () => {
    const players = [
      P('gov', { character: 'gouverneur' }),
      P('a'), P('b'),
      P('victim', { protectedBy: 'cs' }),
      P('cs', { character: 'cache_sang' }),
    ];
    const s = gs(players);
    openVote(s);
    s.vote!.voters = ['a', 'b']; s.vote!.ballots = { a: 'victim', b: 'victim' };
    s._declined = ['victim', 'cs']; s.awaiting = null;
    resolveVoteIfReady(s); // 1er passage : protection revelee, relance
    expect(s._protectionUsed).toBe(true);
    // 2e vote : a et b revotent victim
    s.vote!.voters = ['a', 'b']; s.vote!.ballots = { a: 'victim', b: 'victim' };
    s._declined = ['victim', 'cs']; s.awaiting = null;
    const done = resolveVoteIfReady(s);
    expect(done).toBe(true);
    expect(s.players.find((p) => p.id === 'victim')!.alive).toBe(false);
  });
});

describe('Cache-Sang — tiebreak Gouverneur respecte la protection', () => {
  it('si le Gouverneur designe un joueur protege, la protection se declenche et un nouveau vote est ouvert', () => {
    // Egalite entre 'victim' (protege) et 'other' ; Gouverneur vivant
    const players = [
      P('gov', { character: 'gouverneur' }),
      P('a'), P('b'),
      P('victim', { protectedBy: 'cs' }),
      P('other'),
      P('cs', { character: 'cache_sang' }),
    ];
    const s = gs(players);
    openVote(s);
    // Simuler une egalite : a a vote victim, b a vote other, tous ont decide
    s.vote!.voters = ['a', 'b'];
    s.vote!.ballots = { a: 'victim', b: 'other' };
    s._declined = ['victim', 'other', 'cs'];
    s.awaiting = null;

    // resolveVoteIfReady doit poser un GOUVERNEUR_TIEBREAK
    const done = resolveVoteIfReady(s);
    expect(done).toBe(false);
    const awaitingAfterResolve = s.awaiting as { type: string; playerId: string } | null;
    expect(awaitingAfterResolve?.type).toBe('GOUVERNEUR_TIEBREAK');
    expect(awaitingAfterResolve?.playerId).toBe('gov');
    expect(s._planche_tie).toContain('victim');
    expect(s._planche_tie).toContain('other');

    // Le Gouverneur designe le joueur protege
    governorTiebreak(s, 'gov', 'victim');

    // victim ne doit PAS etre elimine : la protection a ete revelee
    expect(s.players.find((p) => p.id === 'victim')!.alive).toBe(true);
    expect(s._protectionUsed).toBe(true);
    expect(s.players.find((p) => p.id === 'victim')!.protectedBy ?? null).toBeNull();
    expect(s.log.some((e) => e.type === 'PROTECTION_REVEALED')).toBe(true);
    expect(s.log.some((e) => e.type === 'REVOTE')).toBe(true);
    // _planche_done ne doit pas etre vrai : un nouveau vote est en cours
    expect(s._planche_done).toBeFalsy();
    // Un nouveau vote a ete ouvert (awaiting VOTE_DECLARE)
    const awaitingAfterTiebreak = s.awaiting as { type: string } | null;
    expect(awaitingAfterTiebreak?.type).toBe('VOTE_DECLARE');
  });
});
