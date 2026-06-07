// packages/engine/src/voting.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { resolveVoteIfReady } from './voting.js';
import { defaultIslandMods } from './gold.js';
import type { GameState } from './types.js';

/**
 * Pilote la partie jusqu'a la premiere requete VOTE_DECLARE (Planche du tour 2 :
 * le tour 1 n'a pas de Planche). Toute attente intermediaire (capacites, fenetres
 * d'iles comme Megalodon, etc.) est resolue par sa premiere action legale.
 */
function gameAtVote(n = 7, seed = 3): GameState {
  let s = advance(createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) }));
  let guard = 0;
  while (guard++ < 1000) {
    if (s.winner !== null) return s;
    const a = s.awaiting;
    if (a && a.type === 'VOTE_DECLARE') return s;
    if (!a) { s = advance(s); continue; }
    const legal = enumerateLegalActions(s, a.playerId);
    s = applyAction(s, legal[0]!).state;
  }
  return s;
}

describe('vote vanilla', () => {
  it('un votant paye 1 or en declarant son vote', () => {
    let s = gameAtVote();
    const voterId = s.awaiting!.playerId;
    const before = s.players.find((p) => p.id === voterId)!.gold;
    s = applyAction(s, { type: 'VOTE_DECLARE', playerId: voterId, willVote: true }).state;
    const after = s.players.find((p) => p.id === voterId)!.gold;
    expect(after).toBe(before - 1);
    expect(s.awaiting?.type).toBe('VOTE_TARGET');
    expect(s.awaiting?.playerId).toBe(voterId);
  });

  it('passer son vote ne coute rien et avance au votant suivant', () => {
    let s = gameAtVote();
    const voterId = s.awaiting!.playerId;
    const before = s.players.find((p) => p.id === voterId)!.gold;
    s = applyAction(s, { type: 'VOTE_DECLARE', playerId: voterId, willVote: false }).state;
    expect(s.players.find((p) => p.id === voterId)!.gold).toBe(before);
    expect(s.awaiting?.playerId).not.toBe(voterId);
  });

  it('le Gouverneur ne fait jamais partie des votants appeles', () => {
    let s = gameAtVote();
    const gov = s.players.find((p) => p.character === 'gouverneur')!;
    // Faire voter tout le monde "non" et verifier que le gouverneur n'est jamais sollicite.
    let guard = 0;
    while (s.awaiting?.type === 'VOTE_DECLARE' && guard++ < 50) {
      expect(s.awaiting.playerId).not.toBe(gov.id);
      s = applyAction(s, { type: 'VOTE_DECLARE', playerId: s.awaiting.playerId, willVote: false }).state;
    }
    expect(true).toBe(true);
  });

  it('elimine la cible majoritaire et la marque morte par PLANCHE', () => {
    let s = gameAtVote(7, 3);
    // Determiner une cible non-gouverneur vivante.
    const target = s.players.find((p) => p.alive && p.character !== 'gouverneur')!;
    // Faire voter chaque votant appele contre la cible.
    let guard = 0;
    while (s.phase === 'PLANCHE' && s.awaiting && guard++ < 100) {
      const a = s.awaiting;
      if (a.type === 'VOTE_DECLARE') {
        const decl = a.playerId === target.id
          ? { type: 'VOTE_DECLARE' as const, playerId: a.playerId, willVote: false }
          : { type: 'VOTE_DECLARE' as const, playerId: a.playerId, willVote: true };
        s = applyAction(s, decl).state;
      } else if (a.type === 'VOTE_TARGET') {
        s = applyAction(s, { type: 'VOTE_TARGET', playerId: a.playerId, targetId: target.id }).state;
      } else if (a.type === 'GOUVERNEUR_TIEBREAK') {
        s = applyAction(s, { type: 'GOUVERNEUR_TIEBREAK', playerId: a.playerId, targetId: target.id }).state;
      }
    }
    expect(s.players.find((p) => p.id === target.id)!.alive).toBe(false);
    expect(s.log.some((e) => e.type === 'PLAYER_DIED' && e.playerId === target.id && e.cause === 'PLANCHE')).toBe(true);
  });

  it('emet VOTE_RESOLVED avec le decompte et l elimine, juste avant PLAYER_DIED', () => {
    let s = gameAtVote(7, 3);
    const target = s.players.find((p) => p.alive && p.character !== 'gouverneur')!;
    // Compter le nombre de votants qui voteront effectivement contre la cible.
    let expectedVotes = 0;
    let guard = 0;
    while (s.phase === 'PLANCHE' && s.awaiting && guard++ < 100) {
      const a = s.awaiting;
      if (a.type === 'VOTE_DECLARE') {
        const decl = a.playerId === target.id
          ? { type: 'VOTE_DECLARE' as const, playerId: a.playerId, willVote: false }
          : { type: 'VOTE_DECLARE' as const, playerId: a.playerId, willVote: true };
        s = applyAction(s, decl).state;
      } else if (a.type === 'VOTE_TARGET') {
        expectedVotes += 1;
        s = applyAction(s, { type: 'VOTE_TARGET', playerId: a.playerId, targetId: target.id }).state;
      } else if (a.type === 'GOUVERNEUR_TIEBREAK') {
        s = applyAction(s, { type: 'GOUVERNEUR_TIEBREAK', playerId: a.playerId, targetId: target.id }).state;
      }
    }

    const resolved = s.log.filter((e) => e.type === 'VOTE_RESOLVED');
    expect(resolved.length).toBe(1);
    const ev = resolved[0]!;
    if (ev.type !== 'VOTE_RESOLVED') throw new Error('unreachable');
    expect(ev.eliminatedId).toBe(target.id);
    expect(ev.tie).toBe(false);
    // Tous les votes sont concentres sur la cible : un seul decompte, le bon total.
    expect(ev.tally).toEqual([{ targetId: target.id, votes: expectedVotes }]);
    expect(expectedVotes).toBeGreaterThan(0);

    // Le VOTE_RESOLVED precede le PLAYER_DIED de la Planche dans le log.
    const idxResolved = s.log.findIndex((e) => e.type === 'VOTE_RESOLVED');
    const idxDied = s.log.findIndex(
      (e) => e.type === 'PLAYER_DIED' && e.playerId === target.id && e.cause === 'PLANCHE',
    );
    expect(idxResolved).toBeGreaterThanOrEqual(0);
    expect(idxDied).toBeGreaterThan(idxResolved);
  });

  it('egalite Gouverneur vivant : VOTE_RESOLVED avec tie=true et eliminatedId=null au decompte', () => {
    let s = gameAtVote(7, 3);
    const targets = s.players.filter((p) => p.alive && p.character !== 'gouverneur').slice(0, 2);
    const [a, b] = targets;
    let votesCast = 0;
    let guard = 0;
    while (s.phase === 'PLANCHE' && s.awaiting?.type !== 'GOUVERNEUR_TIEBREAK' && guard++ < 100) {
      const aw = s.awaiting!;
      if (aw.type === 'VOTE_DECLARE') {
        const willVote = votesCast < 2 && aw.playerId !== a!.id && aw.playerId !== b!.id;
        s = applyAction(s, { type: 'VOTE_DECLARE', playerId: aw.playerId, willVote }).state;
      } else if (aw.type === 'VOTE_TARGET') {
        const targetId = votesCast === 0 ? a!.id : b!.id;
        votesCast += 1;
        s = applyAction(s, { type: 'VOTE_TARGET', playerId: aw.playerId, targetId }).state;
      }
    }
    expect(s.awaiting?.type).toBe('GOUVERNEUR_TIEBREAK');
    // Le decompte public est deja emis (tie), eliminatedId null : l'elimination suit le tiebreak.
    const resolved = s.log.filter((e) => e.type === 'VOTE_RESOLVED');
    expect(resolved.length).toBe(1);
    const ev = resolved[0]!;
    if (ev.type !== 'VOTE_RESOLVED') throw new Error('unreachable');
    expect(ev.tie).toBe(true);
    expect(ev.eliminatedId).toBeNull();
    expect(ev.tally).toEqual([
      { targetId: a!.id, votes: 1 },
      { targetId: b!.id, votes: 1 },
    ].sort((x, y) => (x.targetId < y.targetId ? -1 : 1)));
  });

  it('personne ne vote : VOTE_RESOLVED avec tally vide et eliminatedId null', () => {
    let s = gameAtVote(7, 3);
    let guard = 0;
    while (s.awaiting?.type === 'VOTE_DECLARE' && guard++ < 50) {
      s = applyAction(s, { type: 'VOTE_DECLARE', playerId: s.awaiting.playerId, willVote: false }).state;
    }
    const resolved = s.log.filter((e) => e.type === 'VOTE_RESOLVED');
    expect(resolved.length).toBe(1);
    const ev = resolved[0]!;
    if (ev.type !== 'VOTE_RESOLVED') throw new Error('unreachable');
    expect(ev.tally).toEqual([]);
    expect(ev.eliminatedId).toBeNull();
    expect(ev.tie).toBe(false);
  });

  it('egalite avec Gouverneur vivant : tiebreak Gouverneur puis elimination du choisi', () => {
    let s = gameAtVote(7, 3);
    const gov = s.players.find((p) => p.character === 'gouverneur')!;
    // Deux cibles distinctes, non-gouverneur, vivantes, et NON Spectres (sinon leur
    // mort par Planche empile une offre HERITAGE avant l'Equipage Maudit).
    const SPECTRES = ['flibustier', 'canonniere'];
    const targets = s.players
      .filter((p) => p.alive && p.character !== 'gouverneur' && !SPECTRES.includes(p.character))
      .slice(0, 2);
    expect(targets.length).toBe(2);
    const [a, b] = targets;

    // Faire voter exactement deux votants, chacun pour une cible distincte (1 vote / cible
    // => egalite), tous les autres declinent. On ne fait jamais voter a ou b eux-memes,
    // pour ne pas affecter l'egalite.
    let votesCast = 0;
    let guard = 0;
    while (s.phase === 'PLANCHE' && s.awaiting?.type !== 'GOUVERNEUR_TIEBREAK' && guard++ < 100) {
      const aw = s.awaiting!;
      if (aw.type === 'VOTE_DECLARE') {
        // Les deux premiers votants (hors a/b) votent ; les autres declinent.
        const willVote = votesCast < 2 && aw.playerId !== a!.id && aw.playerId !== b!.id;
        s = applyAction(s, { type: 'VOTE_DECLARE', playerId: aw.playerId, willVote }).state;
      } else if (aw.type === 'VOTE_TARGET') {
        const targetId = votesCast === 0 ? a!.id : b!.id;
        votesCast += 1;
        s = applyAction(s, { type: 'VOTE_TARGET', playerId: aw.playerId, targetId }).state;
      }
    }

    expect(s.awaiting?.type).toBe('GOUVERNEUR_TIEBREAK');
    expect(s.awaiting?.playerId).toBe(gov.id);

    // Le Gouverneur tranche en faveur de a : a est elimine, la partie avance.
    const legal = enumerateLegalActions(s, gov.id);
    expect(legal.map((x) => (x.type === 'GOUVERNEUR_TIEBREAK' ? x.targetId : '')).sort())
      .toEqual([a!.id, b!.id].sort());
    s = applyAction(s, { type: 'GOUVERNEUR_TIEBREAK', playerId: gov.id, targetId: a!.id }).state;

    expect(s.players.find((p) => p.id === a!.id)!.alive).toBe(false);
    expect(s.players.find((p) => p.id === b!.id)!.alive).toBe(true);
    expect(s.log.some((e) => e.type === 'PLAYER_DIED' && e.playerId === a!.id && e.cause === 'PLANCHE')).toBe(true);
    // Equipage Maudit (Plan 3d) : un mort existe -> le dernier mort (a) joue une
    // action mineure apres la Planche, avant le nouveau tour. On la passe.
    expect(s.awaiting?.type).toBe('EQUIPAGE_MAUDIT_ACTION');
    expect(s.awaiting?.playerId).toBe(a!.id);
    s = applyAction(s, { type: 'EQUIPAGE_PASS', playerId: a!.id }).state;
    // Partie avancee : nouveau tour (round 3, Decouverte) avec awaiting null.
    expect(s.round).toBe(3);
    expect(s.awaiting).toBeNull();
  });

  it('enumerateLegalActions ne propose pas willVote:true si le joueur a exactement cost or', () => {
    const s = gameAtVote();
    const voterId = s.awaiting!.playerId;
    // Fixer l'or du votant exactement au cout du vote (1).
    s.players.find((p) => p.id === voterId)!.gold = 1;
    const actions = enumerateLegalActions(s, voterId);
    expect(actions.some((a) => a.type === 'VOTE_DECLARE' && (a as { willVote: boolean }).willVote === true)).toBe(false);
    expect(actions.some((a) => a.type === 'VOTE_DECLARE' && (a as { willVote: boolean }).willVote === false)).toBe(true);
  });

  it('applyAction VOTE_DECLARE willVote:true leve une erreur si le joueur a exactement cost or', () => {
    const s = gameAtVote();
    const voterId = s.awaiting!.playerId;
    // Fixer l'or du votant exactement au cout du vote (1).
    s.players.find((p) => p.id === voterId)!.gold = 1;
    expect(() =>
      applyAction(s, { type: 'VOTE_DECLARE', playerId: voterId, willVote: true }),
    ).toThrow('Vote impossible : or insuffisant pour payer sans mourir');
  });

  it('un votant avec cost+1 or (=2) peut voter : or residuel = 1, vivant, attend VOTE_TARGET', () => {
    let s = gameAtVote();
    const voterId = s.awaiting!.playerId;
    // Fixer l'or du votant a 2 (cost+1, avec cost=1).
    s.players.find((p) => p.id === voterId)!.gold = 2;
    const result = applyAction(s, { type: 'VOTE_DECLARE', playerId: voterId, willVote: true });
    s = result.state;
    const player = s.players.find((p) => p.id === voterId)!;
    expect(player.gold).toBe(1);
    expect(player.alive).toBe(true);
    expect(s.awaiting?.type).toBe('VOTE_TARGET');
    expect(s.awaiting?.playerId).toBe(voterId);
  });

  it('egalite avec Gouverneur mort : elimination RNG deterministe (meme seed -> meme mort)', () => {
    // Construit un etat de vote en egalite avec le Gouverneur mort, et exerce
    // directement la branche d'egalite RNG de resolve via resolveVoteIfReady.
    function tiedState(): GameState {
      const s = createGame({
        seed: 42,
        players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
      });
      // Tuer le Gouverneur pour forcer le chemin RNG.
      const gov = s.players.find((p) => p.character === 'gouverneur')!;
      gov.alive = false;
      // Deux cibles distinctes vivantes (non-gouverneur).
      const [a, b] = s.players.filter((p) => p.alive && p.character !== 'gouverneur').slice(0, 2);
      s.phase = 'PLANCHE';
      s.round = 2;
      s.awaiting = null;
      // Egalite : deux votants distincts, un vote chacun pour a et b. Tous les
      // autres votants eligibles ont decline (sinon nextVoter !== undefined).
      const voters = s.players.filter((p) => p.alive && p.character !== 'gouverneur');
      const [v1, v2, ...rest] = voters;
      s.vote = { voters: [v1!.id, v2!.id], ballots: { [v1!.id]: a!.id, [v2!.id]: b!.id }, cost: 1 };
      s._declined = rest.map((p) => p.id);
      return s;
    }

    const s1 = tiedState();
    const done1 = resolveVoteIfReady(s1);
    expect(done1).toBe(true);
    const dead1 = s1.players.filter((p) => !p.alive && p.character !== 'gouverneur');
    expect(dead1.length).toBe(1);
    expect(s1.log.some((e) => e.type === 'PLAYER_DIED' && e.cause === 'PLANCHE')).toBe(true);
    expect(s1.awaiting).toBeNull();

    // Determinisme : meme seed/round -> meme elimine.
    const s2 = tiedState();
    resolveVoteIfReady(s2);
    const dead2 = s2.players.filter((p) => !p.alive && p.character !== 'gouverneur');
    expect(dead2[0]!.id).toBe(dead1[0]!.id);
  });
});

describe('vote sans cible votable (fin de partie : reste le Gouverneur)', () => {
  // Construit un etat PLANCHE ou seuls survivent un votant (non-Gouverneur) et
  // le Gouverneur. Le Gouverneur est immunise a la Planche => le votant n'a
  // aucune cible. Sans garde, declarer willVote menerait a un VOTE_TARGET sans
  // option legale (soft-lock). Regression du correctif de robustesse du vote.
  function plancheGouverneurEtUnAutre(): GameState {
    const voter: import('./types.js').PlayerState = {
      id: 'v', name: 'V', isBot: false, faction: 'ECUME', character: 'croque_mort',
      gold: 5, maxGold: 7, alive: true,
    };
    const gov: import('./types.js').PlayerState = {
      id: 'g', name: 'G', isBot: false, faction: 'NOBLE', character: 'gouverneur',
      gold: 5, maxGold: 10, alive: true,
    };
    const s: GameState = {
      players: [voter, gov], phase: 'PLANCHE', round: 2, awaiting: null,
      currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [],
      islandMods: defaultIslandMods(), pendingInterrupts: [],
    };
    return advance(s); // ouvre le vote, pose VOTE_DECLARE sur le votant
  }

  it('ne propose que le refus (pas de willVote=true sans cible)', () => {
    const s = plancheGouverneurEtUnAutre();
    expect(s.awaiting?.type).toBe('VOTE_DECLARE');
    const actions = enumerateLegalActions(s, s.awaiting!.playerId);
    expect(actions).toContainEqual({ type: 'VOTE_DECLARE', playerId: 'v', willVote: false });
    expect(actions.some((a) => a.type === 'VOTE_DECLARE' && a.willVote === true)).toBe(false);
  });

  it('refuser le vote fait converger la Planche sans blocage (tour suivant)', () => {
    let s = plancheGouverneurEtUnAutre();
    const pid = s.awaiting!.playerId;
    s = applyAction(s, { type: 'VOTE_DECLARE', playerId: pid, willVote: false }).state;
    // Personne d'autre a voter : la Planche se resout (aucune condamnation) et
    // un nouveau tour demarre (ou la partie se termine), sans soft-lock.
    expect(s.awaiting?.type).not.toBe('VOTE_TARGET');
    const gov = s.players.find((p) => p.character === 'gouverneur')!;
    expect(gov.alive).toBe(true); // immunise a la Planche
  });

  it('declarer willVote=true est rejete quand il ne reste que le Gouverneur', () => {
    const s = plancheGouverneurEtUnAutre();
    const pid = s.awaiting!.playerId;
    expect(() => applyAction(s, { type: 'VOTE_DECLARE', playerId: pid, willVote: true })).toThrow();
  });
});
