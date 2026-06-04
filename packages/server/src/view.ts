// packages/server/src/view.ts
//
// Coeur anti-triche : redaction de la verite complete (`GameState`) vers ce
// qu'un joueur a le droit de voir (`PlayerView`). Invariant DUR : pour tout
// joueur VIVANT `o != viewer` non revele, la vue ne contient NI sa `faction`
// NI son `character`, ni aucun event privant cette information. Defaut SUR :
// un type d'event non classe n'est PAS transmis (cf. decision #37).

import { enumerateLegalActions } from '@oye/engine';
import type { GameState, GameEvent, ActionRequest, Action } from '@oye/engine';
import type { Faction, CharacterId } from '@oye/content';
import type { Phase } from '@oye/engine';

/** Vue publique d'un joueur (ce que le serveur transmet a son appareil). */
export interface PublicPlayer {
  id: string;
  name: string;
  isBot: boolean;
  seatIndex: number; // position autour de la table
  gold: number;
  maxGold: number;
  alive: boolean;
  /** Personnage : revele si mort (§2.5) ou si c'est le viewer ; sinon null. */
  character: CharacterId | null;
  /** Faction : revelee si mort ou si c'est le viewer ; sinon null. */
  faction: Faction | null;
}

export interface PublicVote {
  cost: number;
  /** ids ayant declare vouloir voter (public, cf. #38). */
  voters: string[];
  /** map votant -> cible (public, cf. #38). */
  ballots: Record<string, string>;
}

/**
 * Event reduit pour un viewer. Pour les events a acteur secret, le champ
 * d'acteur (`byPlayerId`) peut etre `null` (masque). On exprime cela de maniere
 * TYPE-SAFE en derivant un type ou `byPlayerId` devient `string | null` la ou
 * il existe, sans `as unknown` : `RedactedEvent` est la transformation de
 * `GameEvent` rendant nullable tout `byPlayerId` present.
 */
type WithNullableActor<E> = E extends { byPlayerId: string }
  ? Omit<E, 'byPlayerId'> & { byPlayerId: string | null }
  : E;

/** Un event reduit a ce que le viewer peut voir (acteur eventuellement masque). */
export type PublicEvent = WithNullableActor<GameEvent>;

export interface PlayerView {
  me: string;
  phase: Phase;
  round: number;
  currentIsland: string | null;
  myFaction: Faction;
  myCharacter: CharacterId;
  myInheritedCharacters: CharacterId[];
  players: PublicPlayer[];
  vote: PublicVote | null;
  winner: Faction | null;
  /** La requete courante, uniquement si c'est au viewer d'agir (sinon null). */
  awaiting: ActionRequest | null;
  /** Actions legales du viewer si c'est son tour (sinon []). */
  legalActions: Action[];
  /** Journal filtre : events publics + events prives adresses au viewer, champs sensibles masques. */
  log: PublicEvent[];
}

// ---------------------------------------------------------------------------
// Classification EXHAUSTIVE des events (chaque type de `GameEvent` est dans
// exactement un seau, sinon il tombe au defaut SUR = non transmis).
// ---------------------------------------------------------------------------

/**
 * Events publics : aucun ne revele la faction/personnage d'un VIVANT ni
 * l'identite d'un role d'un vivant.
 *  - GAME_CREATED {round}                  : meta de partie.
 *  - PHASE_ENTERED {phase, round}          : structure de tour.
 *  - ISLAND_DRAWN {islandId}               : Carte Ile, info publique.
 *  - ISLAND_EFFECT_APPLIED {islandId}      : effet d'Ile, info publique.
 *  - GOLD_CHANGED {playerId, delta, gold}  : l'or est public (table physique).
 *  - PLAYER_DIED {playerId, cause}         : mort visible de tous.
 *  - GAME_OVER {winner}                    : fin de partie.
 *  - REVOTE {reason}                       : revote de Planche, public.
 *  - FORCED_VOTE {voterId, targetId}       : vote public (#38).
 *  - SACRIFICED {targetId}                 : Ile des Cannibales, effet public.
 *  - PERSONAS_SHUFFLED {}                  : aucune identite/role revele.
 *  - GOLD_SWAPPED {playerA, playerB}       : echange d'or visible (montants publics).
 *  - EQUIPAGE_ACTION {action, playerId}    : action publique du dernier mort (deja mort).
 */
const PUBLIC_EVENTS: ReadonlySet<GameEvent['type']> = new Set<GameEvent['type']>([
  'GAME_CREATED',
  'PHASE_ENTERED',
  'ISLAND_DRAWN',
  'ISLAND_EFFECT_APPLIED',
  'GOLD_CHANGED',
  'PLAYER_DIED',
  'GAME_OVER',
  'REVOTE',
  'FORCED_VOTE',
  'SACRIFICED',
  'PERSONAS_SHUFFLED',
  'GOLD_SWAPPED',
  'EQUIPAGE_ACTION',
]);

/**
 * Events strictement prives, transmis au SEUL `playerId` (le destinataire ou
 * le porteur du role revele).
 *  - ORACLE_RESULT {playerId, aboutId, faction} : revele la faction d'aboutId -> seul l'Oracle (playerId).
 *  - FACTION_PEEKED {playerId, aboutId, faction}: idem (Murmure des Profondeurs).
 *  - PERSONA_PEEKED {playerId, aboutId, character}: revele le personnage d'aboutId -> seul playerId.
 *  - ABILITY_SKIPPED {playerId, character}      : revele le personnage de playerId (vivant) -> lui seul.
 *  - CUISTOT_ROLLED {playerId, roll}            : revele que playerId est le Cuistot -> lui seul.
 *  - PASSIVE_TRIGGERED {passive, playerId}      : revele que playerId a ce passif -> lui seul.
 *  - PASSIVE_SKIPPED {passive, playerId}        : idem -> lui seul.
 */
const PRIVATE_TO_PLAYER: ReadonlySet<GameEvent['type']> = new Set<GameEvent['type']>([
  'ORACLE_RESULT',
  'FACTION_PEEKED',
  'PERSONA_PEEKED',
  'ABILITY_SKIPPED',
  'CUISTOT_ROLLED',
  'PASSIVE_TRIGGERED',
  'PASSIVE_SKIPPED',
]);

/**
 * Events a ACTEUR SECRET : transmis a tous, mais `byPlayerId` masque (null) aux
 * non-acteurs. L'effet observable est conserve (cible, or, etat), l'auteur (un
 * role de vivant) reste secret.
 *  - CHARACTER_SLEPT {targetId, byPlayerId}      : byPlayerId = Charmeur.
 *  - BEWITCHED {targetId, byPlayerId}            : byPlayerId = Sorciere.
 *  - CHARMED {targetId, voteTargetId, byPlayerId}: byPlayerId = Sirene.
 *  - PROTECTED {targetId, byPlayerId}            : byPlayerId = Cache-Sang.
 *  - PROTECTION_REVEALED {targetId, byPlayerId}  : byPlayerId = Cache-Sang.
 *  - PLAYER_REVIVED {playerId, byPlayerId, gold} : byPlayerId = Ange Gardien (playerId = ressuscite, deja revele car mort).
 */
const SECRET_ACTOR_EVENTS: ReadonlySet<GameEvent['type']> = new Set<GameEvent['type']>([
  'CHARACTER_SLEPT',
  'BEWITCHED',
  'CHARMED',
  'PROTECTED',
  'PROTECTION_REVEALED',
  'PLAYER_REVIVED',
]);

/**
 * Events PRIVES AUX PARTICIPANTS : revelent un personnage ou un role de vivant
 * mais concernent plusieurs ids (pas un seul `byPlayerId` masquable proprement).
 * Transmis uniquement si le viewer est l'un des participants nommes ; sinon omis
 * (defaut SUR).
 *  - HERITAGE_BEQUEATHED {fromId, toId, character}: toId (vivant) herite `character` -> fuite de role. Participants : fromId (mort) + toId.
 *  - PERSONA_TRADED {marchandId, targetId, amount}: marchandId = Marchand (role) -> participants : marchandId + targetId.
 *  - TRADE_REFUSED {marchandId, targetId}         : idem -> marchandId + targetId.
 *  - PERSONA_GIVEN {fromId, toId}                 : fromId = Moine (role) -> participants : fromId + toId.
 *  - PERSONA_SWAPPED {playerA, playerB}           : playerA peut etre le Singe (role) -> participants : playerA + playerB.
 *  - ISLAND_CHOSEN {islandId, byPlayerId}         : byPlayerId = Cartographe (role). Participant : byPlayerId. (Ile elle-meme publique mais le choix trahit le role.)
 *  - ISLAND_REDRAWN {islandId, byPlayerId}        : byPlayerId = Navigateur (role). Participant : byPlayerId.
 */
const PRIVATE_TO_PARTICIPANTS: ReadonlySet<GameEvent['type']> = new Set<GameEvent['type']>([
  'HERITAGE_BEQUEATHED',
  'PERSONA_TRADED',
  'TRADE_REFUSED',
  'PERSONA_GIVEN',
  'PERSONA_SWAPPED',
  'ISLAND_CHOSEN',
  'ISLAND_REDRAWN',
]);

/** Renvoie les ids "participants" d'un event prive-aux-participants. */
function participantsOf(e: GameEvent): readonly string[] {
  switch (e.type) {
    case 'HERITAGE_BEQUEATHED':
      return [e.fromId, e.toId];
    case 'PERSONA_TRADED':
    case 'TRADE_REFUSED':
      return [e.marchandId, e.targetId];
    case 'PERSONA_GIVEN':
      return [e.fromId, e.toId];
    case 'PERSONA_SWAPPED':
      return [e.playerA, e.playerB];
    case 'ISLAND_CHOSEN':
    case 'ISLAND_REDRAWN':
      return [e.byPlayerId];
    default:
      return [];
  }
}

/**
 * Reduit un event pour le viewer : renvoie l'event (eventuellement avec l'acteur
 * masque) ou `null` s'il ne doit pas etre transmis.
 *
 * Le defaut (type non classe) est `null` : SUR. Toute extension du `GameEvent`
 * non ajoutee a un seau reste invisible plutot que de fuiter.
 */
export function redactEvent(e: GameEvent, viewerId: string): PublicEvent | null {
  if (PUBLIC_EVENTS.has(e.type)) return e;

  if (PRIVATE_TO_PLAYER.has(e.type)) {
    // Tous ces events portent un champ `playerId` = le seul destinataire.
    return 'playerId' in e && e.playerId === viewerId ? e : null;
  }

  if (SECRET_ACTOR_EVENTS.has(e.type)) {
    // L'effet est public ; on masque l'identite de l'acteur aux non-acteurs.
    if ('byPlayerId' in e && e.byPlayerId === viewerId) return e;
    return { ...e, byPlayerId: null } as PublicEvent;
  }

  if (PRIVATE_TO_PARTICIPANTS.has(e.type)) {
    return participantsOf(e).includes(viewerId) ? e : null;
  }

  // Defaut SUR : ne pas transmettre.
  return null;
}

/**
 * Produit la vue redacted de `state` pour `viewerId`. Construit un objet FRAIS
 * en ne copiant QUE les champs autorises : aucun champ interne (`_*`,
 * `rngSeed`, `pendingInterrupts`, `lastTargets`, `cuistotRoll`, `deathOrder`,
 * `islandMods`...) n'est jamais recopie.
 */
export function playerView(state: GameState, viewerId: string): PlayerView {
  const me = state.players.find((p) => p.id === viewerId);
  if (!me) throw new Error(`Joueur inconnu: ${viewerId}`);

  // Un joueur ne voit faction/personnage que de lui-meme ou d'un MORT (§2.5).
  const reveal = (p: GameState['players'][number]): boolean => !p.alive || p.id === viewerId;

  const players: PublicPlayer[] = state.players.map((p, i) => ({
    id: p.id,
    name: p.name,
    isBot: p.isBot,
    seatIndex: i,
    gold: p.gold,
    maxGold: p.maxGold,
    alive: p.alive,
    character: reveal(p) ? p.character : null,
    faction: reveal(p) ? p.faction : null,
  }));

  const myTurn = state.awaiting !== null && state.awaiting.playerId === viewerId;

  const log: PublicEvent[] = [];
  for (const e of state.log) {
    const red = redactEvent(e, viewerId);
    if (red !== null) log.push(red);
  }

  return {
    me: viewerId,
    phase: state.phase,
    round: state.round,
    currentIsland: state.currentIsland,
    myFaction: me.faction,
    myCharacter: me.character,
    myInheritedCharacters: me.inheritedCharacters ?? [],
    players,
    vote: state.vote
      ? {
          cost: state.vote.cost,
          voters: [...state.vote.voters],
          ballots: { ...state.vote.ballots },
        }
      : null,
    winner: state.winner,
    awaiting: myTurn ? state.awaiting : null,
    legalActions: myTurn ? enumerateLegalActions(state, viewerId) : [],
    log,
  };
}
