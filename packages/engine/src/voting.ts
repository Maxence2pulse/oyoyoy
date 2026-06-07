// packages/engine/src/voting.ts
import { createRng, roundSeed, TIEBREAK_SALT } from './rng.js';
import { applyGoldDelta } from './gold.js';
import { onDeath } from './passives.js';
import { pecheurImmuneFrom } from './board.js';
import { FEMININE_IDS } from '@oye/content';
import type { GameState, GameEvent, PlayerState } from './types.js';

/** Joueurs sollicites pour voter : vivants, hors Gouverneur, dans l'ordre de table. */
function eligibleVoters(s: GameState): PlayerState[] {
  return s.players.filter((p) => p.alive && p.character !== 'gouverneur' && !p.cannotVote);
}

/**
 * Cible de vote legale : joueur vivant, distinct du votant, et non Gouverneur
 * (le Gouverneur est immunise a la Planche). Predicat partage entre `castVote`
 * et `enumerateLegalActions` pour eviter toute divergence.
 */
export function isVotableTarget(s: GameState, voterId: string, targetId: string): boolean {
  const t = s.players.find((p) => p.id === targetId);
  return !!t && t.alive && t.id !== voterId && t.character !== 'gouverneur' && s.islandMods?.sacrificedId !== targetId
    && !pecheurImmuneFrom(s, voterId, targetId);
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

/** Ouvre le vote de la Planche : initialise `s.vote`, vide les declinants, pose la 1ere attente. */
export function openVote(s: GameState): void {
  const cost = s.islandMods?.voteCostOverride ?? 1;
  s.vote = { voters: [], ballots: {}, cost };
  s._declined = [];
  promptNext(s);
}

/** Pose l'attente sur le prochain votant ; resout d'abord automatiquement tout votant forcé (Sirene). */
function promptNext(s: GameState): void {
  // Resoudre en boucle les votants forces tant qu'il y en a en tete de file.
  for (;;) {
    const next = nextVoter(s);
    if (!next) { s.awaiting = null; return; }
    if (next.forcedVoteTarget) {
      resolveForcedVote(s, next);
      continue; // passer au votant suivant
    }
    // Demoiselle (passif Plan 3c) : si elle ne peut pas payer son vote (or <= cout),
    // on lui propose de voler 1 or a un joueur ayant >=2 pour financer son vote.
    // Sans cible de vol valide, elle est traitee comme une declinante.
    const cost = s.vote!.cost;
    if (next.character === 'demoiselle' && next.gold <= cost) {
      if (hasStealTarget(s, next.id)) {
        s.awaiting = { type: 'DEMOISELLE_STEAL', playerId: next.id };
        return;
      }
      addDeclined(s, next.id);
      continue; // pas de vol possible -> decline
    }
    s.awaiting = { type: 'VOTE_DECLARE', playerId: next.id };
    return;
  }
}

/** Un joueur vivant ayant >=2 or, distinct de la Demoiselle (pour lui voler 1). */
function hasStealTarget(s: GameState, demoiselleId: string): boolean {
  return s.players.some((p) => p.alive && p.id !== demoiselleId && p.gold >= 2);
}

/**
 * Vol de la Demoiselle : transfere 1 or d'une victime (vivante, >=2 or) vers elle,
 * puis enchaine sur sa declaration de vote (elle a maintenant de quoi payer si elle
 * partait de 1 or : 1+1=2 > cout 1).
 */
export function applyDemoiselleSteal(s: GameState, playerId: string, fromId: string): GameEvent[] {
  if (s.awaiting?.type !== 'DEMOISELLE_STEAL' || s.awaiting.playerId !== playerId) {
    throw new Error('Vol Demoiselle inattendu');
  }
  const dem = s.players.find((p) => p.id === playerId)!;
  const victim = s.players.find((p) => p.id === fromId);
  if (!victim || !victim.alive || victim.id === playerId || victim.gold < 2) {
    throw new Error('Cible de vol invalide (Demoiselle)');
  }
  const events: GameEvent[] = [];
  applyGoldDelta(s, victim, -1, events, dem.id);
  applyGoldDelta(s, dem, +1, events);
  events.push({ type: 'PASSIVE_TRIGGERED', passive: 'demoiselle', playerId: dem.id });
  // Elle peut maintenant payer son vote : enchainer sur la declaration.
  s.awaiting = { type: 'VOTE_DECLARE', playerId };
  return events;
}

/** Refus de la Demoiselle (ou aucun vol souhaite) : elle est marquee declinante. */
export function applyDemoiselleDecline(s: GameState, playerId: string): GameEvent[] {
  if (s.awaiting?.type !== 'DEMOISELLE_STEAL' || s.awaiting.playerId !== playerId) {
    throw new Error('Refus Demoiselle inattendu');
  }
  addDeclined(s, playerId);
  promptNext(s);
  return [];
}

/** Resout le vote force d'un envoute (Sirene) : il paie s'il le peut, sinon il decline. */
function resolveForcedVote(s: GameState, voter: PlayerState): void {
  const vote = s.vote!;
  const target = voter.forcedVoteTarget!;
  // Cible toujours valide ? (peut etre morte entre-temps) sinon : decline.
  if (voter.gold > vote.cost && isVotableTarget(s, voter.id, target)) {
    const events: GameEvent[] = [];
    applyGoldDelta(s, voter, -vote.cost, events);
    s.log.push(...events);
    vote.voters.push(voter.id);
    vote.ballots[voter.id] = target;
    s.log.push({ type: 'FORCED_VOTE', voterId: voter.id, targetId: target });
  } else {
    addDeclined(s, voter.id);
  }
}

// NB: regle "il faut > cost pour voter" — a reconcilier avec la Demoiselle (passif Plan 3c).
export function declareVote(s: GameState, playerId: string, willVote: boolean): GameEvent[] {
  const vote = s.vote!;
  if (s.awaiting?.type !== 'VOTE_DECLARE' || s.awaiting.playerId !== playerId) {
    throw new Error(`Declaration de vote inattendue de ${playerId}`);
  }
  const events: GameEvent[] = [];
  if (willVote) {
    const player = s.players.find((p) => p.id === playerId)!;
    if (player.gold <= vote.cost) {
      throw new Error('Vote impossible : or insuffisant pour payer sans mourir');
    }
    // Sans cible votable (ex. il ne reste que le Gouverneur, immunise a la
    // Planche), voter menerait a un VOTE_TARGET sans option : refus impose.
    if (!s.players.some((p) => isVotableTarget(s, playerId, p.id))) {
      throw new Error('Vote impossible : aucune cible votable');
    }
    // Paiement du vote via le chemin canonique (emet GOLD_CHANGED proprement).
    // Gold > cost est garanti ci-dessus, donc applyGoldDelta ne declenchera jamais la mort.
    applyGoldDelta(s, player, -vote.cost, events);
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
  if (!isVotableTarget(s, playerId, targetId)) throw new Error(`Cible de vote invalide: ${targetId}`);
  s.vote!.ballots[playerId] = targetId;
  promptNext(s);
  return [];
}

export function governorTiebreak(s: GameState, playerId: string, targetId: string): GameEvent[] {
  if (s.awaiting?.type !== 'GOUVERNEUR_TIEBREAK' || s.awaiting.playerId !== playerId) {
    throw new Error('Tiebreak inattendu');
  }
  s.awaiting = null; // le Gouverneur a tranche
  // Le decompte (VOTE_RESOLVED) a deja ete emis au moment de poser le tiebreak :
  // on ne le re-emet pas ici (tally=null), seule l'elimination effective suit.
  condemn(s, targetId, null, false); // gere la protection du Cache-Sang (revelation + relance si protege)
  return []; // condemn pousse ses events directement dans s.log via eliminateInto
}

/**
 * Resout le vote si tous les votants ont decide (MUTE : compte, elimine, pose
 * eventuellement un tiebreak Gouverneur). Retourne vrai si la Planche est finalisee.
 */
export function resolveVoteIfReady(s: GameState): boolean {
  if (!s.vote) return false;
  if (s.awaiting) return false; // encore une action en attente
  if (allDecided(s) && !s._planche_done) {
    // Fenetre Amiral : une fois tous les votes exprimes, il peut retirer un votant.
    if (maybePromptAmiral(s)) return false;
    resolve(s);
    // resolve() peut poser une attente (tiebreak Gouverneur) : pas encore resolu.
    if (s.awaiting) return false;
  }
  return Boolean(s._planche_done);
}

/** Pose la fenetre AMIRAL_VETO si un Amiral vivant n'a pas encore agi et qu'il y a des votants. */
function maybePromptAmiral(s: GameState): boolean {
  if (s._amiralUsed || s.islandMods?.gouverneurAmiralDisabled) return false; // Mutinerie bloque l'Amiral

  const amiral = s.players.find((p) => p.alive && p.character === 'amiral');
  if (!amiral || !s.vote || s.vote.voters.length === 0) return false;
  s.awaiting = { type: 'AMIRAL_VETO', playerId: amiral.id };
  return true;
}

/** L'Amiral retire un votant du vote en cours (son ballot est annule ; il ne recupere pas l'or paye). */
export function applyAmiralRemove(s: GameState, playerId: string, voterId: string): GameEvent[] {
  if (s.awaiting?.type !== 'AMIRAL_VETO' || s.awaiting.playerId !== playerId) throw new Error('Veto Amiral inattendu');
  const vote = s.vote!;
  if (!vote.voters.includes(voterId)) throw new Error('Votant invalide (Amiral)');
  vote.voters = vote.voters.filter((v) => v !== voterId);
  delete vote.ballots[voterId];
  addDeclined(s, voterId); // retire du vote : ne re-vote pas (et ne recupere pas l'or paye)
  s._amiralUsed = true;
  s.awaiting = null;
  return [{ type: 'PASSIVE_TRIGGERED', passive: 'amiral', playerId }];
}

/** L'Amiral renonce a son veto. */
export function applyAmiralSkip(s: GameState, playerId: string): GameEvent[] {
  if (s.awaiting?.type !== 'AMIRAL_VETO' || s.awaiting.playerId !== playerId) throw new Error('Skip Amiral inattendu');
  s._amiralUsed = true;
  s.awaiting = null;
  return [];
}

/** Votants encore presents dans le vote courant (pour l'enumeration du veto Amiral). */
export function currentVoters(s: GameState): string[] {
  return s.vote ? [...s.vote.voters] : [];
}

function allDecided(s: GameState): boolean {
  return nextVoter(s) === undefined;
}

/**
 * Construit le decompte public d'un vote (les ballots courants). Voix par cible
 * (>=1), tri voix DESC puis targetId ASC. Les FORCED_VOTE (Sirene) sont deja
 * presents dans `vote.ballots`, donc inclus.
 */
function buildTally(s: GameState): { targetId: string; votes: number }[] {
  const feminineDouble = s.islandMods?.feminineVotesDouble ?? false; // Honneur aux dames
  const counts = new Map<string, number>();
  for (const [voterId, targetId] of Object.entries(s.vote!.ballots)) {
    const voter = s.players.find((p) => p.id === voterId);
    const weight = feminineDouble && voter && FEMININE_IDS.has(voter.character) ? 2 : 1;
    counts.set(targetId, (counts.get(targetId) ?? 0) + weight);
  }
  return [...counts.entries()]
    .map(([targetId, votes]) => ({ targetId, votes }))
    .sort((a, b) => b.votes - a.votes || (a.targetId < b.targetId ? -1 : a.targetId > b.targetId ? 1 : 0));
}

/** Emet l'event public VOTE_RESOLVED pour le decompte courant. */
function emitVoteResolved(
  s: GameState,
  tally: { targetId: string; votes: number }[],
  eliminatedId: string | null,
  tie: boolean,
): void {
  s.log.push({ type: 'VOTE_RESOLVED', tally, eliminatedId, tie });
}

/** Resout le vote : compte les ballots, elimine, ou demande un tiebreak. */
function resolve(s: GameState): void {
  const tally = buildTally(s);
  if (tally.length === 0) {
    // Personne n'a vote : aucun saut. On emet quand meme le decompte (vide).
    emitVoteResolved(s, tally, null, false);
    s._planche_done = true;
    return;
  }
  const max = tally[0]!.votes;
  const leaders = tally.filter((t) => t.votes === max).map((t) => t.targetId);
  const tie = leaders.length > 1;

  if (!tie) {
    condemn(s, leaders[0]!, tally, tie);
    return;
  }

  // Egalite : le Gouverneur tranche s'il est vivant ; sinon RNG deterministe.
  const gov = s.players.find((p) => p.character === 'gouverneur');
  if (gov && gov.alive) {
    // Le decompte est public maintenant ; l'elimination effective suivra le tiebreak.
    emitVoteResolved(s, tally, null, true);
    s.awaiting = { type: 'GOUVERNEUR_TIEBREAK', playerId: gov.id };
    s._planche_tie = leaders;
    return; // finalisation differee a governorTiebreak
  }
  const rng = createRng(roundSeed(s.rngSeed, s.round, TIEBREAK_SALT));
  condemn(s, leaders[rng.int(leaders.length)]!, tally, tie);
}

/**
 * Condamne le joueur le plus vote. Si la cible est protegee par le Cache-Sang
 * (et protection non encore consommee), revele la protection et RELANCE le vote
 * au lieu d'eliminer. Sinon, elimine et finalise la Planche.
 */
function condemn(
  s: GameState,
  targetId: string,
  tally: { targetId: string; votes: number }[] | null,
  tie: boolean,
): void {
  const target = s.players.find((p) => p.id === targetId)!;
  if (target.protectedBy && !s._protectionUsed) {
    const protector = target.protectedBy;
    s._protectionUsed = true;
    target.protectedBy = null;
    // Decompte resolu mais aucune elimination ce tour (la protection annule le saut).
    if (tally !== null) emitVoteResolved(s, tally, null, tie);
    s.log.push({ type: 'PROTECTION_REVEALED', targetId, byPlayerId: protector });
    s.log.push({ type: 'REVOTE', reason: 'PROTECTION' });
    // Relancer un vote neuf (la protection est depensee : le protege redevient ciblable).
    s.vote = { voters: [], ballots: {}, cost: s.vote?.cost ?? 1 };
    s._declined = [];
    promptNext(s);
    return;
  }
  // Emis juste avant PLAYER_DIED : l'UI montre le decompte puis l'elimination.
  if (tally !== null) emitVoteResolved(s, tally, targetId, tie);
  eliminateInto(s, targetId);
  s._planche_done = true;
}

function eliminateInto(s: GameState, targetId: string): void {
  const events = eliminate(s, targetId);
  s.log.push(...events);
}

/**
 * Tue le joueur (alive=false, gold=0) et retourne l'event PLAYER_DIED.
 * NE finalise PAS la Planche : c'est la responsabilite de chaque appelant
 * (resolve pour majorite/tiebreak RNG, governorTiebreak pour le tiebreak Gouverneur).
 */
function eliminate(s: GameState, targetId: string): GameEvent[] {
  const target = s.players.find((p) => p.id === targetId)!;
  target.alive = false;
  target.gold = 0;
  const events: GameEvent[] = [{ type: 'PLAYER_DIED', playerId: targetId, cause: 'PLANCHE' }];
  onDeath(s, targetId, 'PLANCHE', events);
  return events;
}
