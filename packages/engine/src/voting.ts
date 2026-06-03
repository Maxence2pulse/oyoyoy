// packages/engine/src/voting.ts
import { createRng } from './rng.js';
import type { GameState, GameEvent, PlayerState } from './types.js';

/** Joueurs sollicites pour voter : vivants, hors Gouverneur, dans l'ordre de table. */
function eligibleVoters(s: GameState): PlayerState[] {
  return s.players.filter((p) => p.alive && p.character !== 'gouverneur');
}

/** Le prochain votant non encore passe (n'a ni vote ni decline). */
function nextVoter(s: GameState): PlayerState | undefined {
  const vote = s.vote!;
  const decided = new Set([...vote.voters, ...declinedIds(s)]);
  return eligibleVoters(s).find((p) => !decided.has(p.id));
}

/**
 * ids ayant explicitement decline le vote ce tour. Vit dans `GameState._declined`
 * (et non dans un WeakMap) car `applyAction` fait un `structuredClone` qui briserait
 * tout suivi base sur l'identite de l'objet.
 */
function declinedIds(s: GameState): Set<string> {
  s._declined ??= [];
  return new Set(s._declined);
}

function addDeclined(s: GameState, id: string): void {
  s._declined ??= [];
  if (!s._declined.includes(id)) s._declined.push(id);
}

export function openVote(s: GameState): void {
  s.vote = { voters: [], ballots: {}, cost: 1 };
  s._declined = [];
  promptNext(s);
}

/** Pose l'attente sur le prochain votant, ou resout le vote si tous ont decide. */
function promptNext(s: GameState): void {
  const next = nextVoter(s);
  if (next) {
    s.awaiting = { type: 'VOTE_DECLARE', playerId: next.id };
  } else {
    s.awaiting = null; // resolution geree par resolveVote via advance
  }
}

export function declareVote(s: GameState, playerId: string, willVote: boolean): GameEvent[] {
  const vote = s.vote!;
  if (s.awaiting?.type !== 'VOTE_DECLARE' || s.awaiting.playerId !== playerId) {
    throw new Error(`Declaration de vote inattendue de ${playerId}`);
  }
  const events: GameEvent[] = [];
  if (willVote) {
    const player = s.players.find((p) => p.id === playerId)!;
    // payer 1 or (importer applyGoldDelta cause une dependance circulaire avec gold ? non, gold n'importe pas voting)
    player.gold = Math.max(0, player.gold - vote.cost);
    events.push({ type: 'GOLD_CHANGED', playerId, delta: -vote.cost, gold: player.gold });
    vote.voters.push(playerId);
    s.awaiting = { type: 'VOTE_TARGET', playerId };
  } else {
    addDeclined(s, playerId);
    promptNext(s);
  }
  return events;
}

export function castVote(s: GameState, playerId: string, targetId: string): GameEvent[] {
  if (s.awaiting?.type !== 'VOTE_TARGET' || s.awaiting.playerId !== playerId) {
    throw new Error(`Cible de vote inattendue de ${playerId}`);
  }
  const target = s.players.find((p) => p.id === targetId);
  if (!target || !target.alive) throw new Error(`Cible de vote invalide: ${targetId}`);
  s.vote!.ballots[playerId] = targetId;
  promptNext(s);
  return [];
}

export function governorTiebreak(s: GameState, playerId: string, targetId: string): GameEvent[] {
  if (s.awaiting?.type !== 'GOUVERNEUR_TIEBREAK' || s.awaiting.playerId !== playerId) {
    throw new Error('Tiebreak inattendu');
  }
  const events = eliminate(s, targetId);
  s.awaiting = null;
  return events;
}

/** Vrai si tous les votants ont decide ET, le cas echeant, le tiebreak Gouverneur a ete tranche. */
export function isVoteResolved(s: GameState): boolean {
  if (!s.vote) return false;
  if (s.awaiting) return false; // encore une action en attente
  if (allDecided(s) && !s._planche_done) {
    resolve(s);
    // resolve() peut poser une attente (tiebreak Gouverneur) : pas encore resolu.
    if (s.awaiting) return false;
  }
  return Boolean(s._planche_done);
}

function allDecided(s: GameState): boolean {
  return nextVoter(s) === undefined;
}

/** Resout le vote : compte les ballots, elimine, ou demande un tiebreak. */
function resolve(s: GameState): void {
  const tally = new Map<string, number>();
  for (const targetId of Object.values(s.vote!.ballots)) {
    tally.set(targetId, (tally.get(targetId) ?? 0) + 1);
  }
  if (tally.size === 0) {
    s._planche_done = true; // personne n'a vote : aucun saut
    return;
  }
  const max = Math.max(...tally.values());
  const leaders = [...tally.entries()].filter(([, c]) => c === max).map(([id]) => id);

  if (leaders.length === 1) {
    eliminateInto(s, leaders[0]!);
    s._planche_done = true;
    return;
  }

  // Egalite : le Gouverneur tranche s'il est vivant ; sinon RNG deterministe.
  const gov = s.players.find((p) => p.character === 'gouverneur');
  if (gov && gov.alive) {
    s.awaiting = { type: 'GOUVERNEUR_TIEBREAK', playerId: gov.id };
    s._planche_tie = leaders;
    return;
  }
  const rng = createRng(s.rngSeed + s.round * 7777);
  eliminateInto(s, leaders[rng.int(leaders.length)]!);
  s._planche_done = true;
}

function eliminateInto(s: GameState, targetId: string): void {
  const events = eliminate(s, targetId);
  s.log.push(...events);
}

function eliminate(s: GameState, targetId: string): GameEvent[] {
  const target = s.players.find((p) => p.id === targetId)!;
  target.alive = false;
  target.gold = 0;
  s._planche_done = true;
  return [{ type: 'PLAYER_DIED', playerId: targetId, cause: 'PLANCHE' }];
}
