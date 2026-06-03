// packages/engine/src/types.ts
import type { Faction, CharacterId } from '@oye/content';

export type Phase = 'DECOUVERTE' | 'NAVIGATION' | 'NUIT' | 'PLANCHE' | 'TERMINE';

export interface PlayerState {
  /** Identifiant stable (fourni a la creation). */
  id: string;
  /** Pseudo affiche. */
  name: string;
  /** Vrai si controle par un bot (utilise au Plan 4). */
  isBot: boolean;
  faction: Faction;
  character: CharacterId;
  gold: number;
  maxGold: number;
  alive: boolean;
  /** Endormi ce tour par le Charmeur : ne peut pas utiliser sa capacite (mais vote). Reset chaque tour. */
  asleep?: boolean;
  /** Ne peut pas voter ce tour (ensorcele par la Sorciere). Reset chaque tour. */
  cannotVote?: boolean;
  /** Cible imposee par la Sirene pour le vote force, ou null. Reset chaque tour. */
  forcedVoteTarget?: string | null;
  /** Protege ce tour par le Cache-Sang (id du protecteur), ou null. Reset chaque tour. */
  protectedBy?: string | null;
}

export interface GameConfig {
  /** Ordre = placement autour de la table (index voisins). */
  players: Array<{ id: string; name: string; isBot?: boolean }>;
  seed: number;
}

export interface GameState {
  players: PlayerState[];
  /** Phase courante du tour. */
  phase: Phase;
  /** Numero de tour, commence a 1. */
  round: number;
  /** Joueur attendu pour une action, ou null si aucune action interactive en attente. */
  awaiting: ActionRequest | null;
  /** Carte Ile tiree ce tour (id), ou null. */
  currentIsland: string | null;
  /** Etat du vote de la Phase Planche, ou null hors vote. */
  vote: VoteState | null;
  /** Vainqueur si la partie est terminee. */
  winner: Faction | null;
  /** Graine RNG de base de la partie. Le hasard de chaque tour est derive de maniere deterministe (ex. seed + round). */
  rngSeed: number;
  /** Journal d'evenements produits (pour l'UI et les tests). */
  log: GameEvent[];
  /** Marqueurs internes de resolution de la Phase Planche (non exposes au client). */
  _planche_done?: boolean;
  _planche_tie?: string[] | undefined;
  /** ids des joueurs ayant decline le vote ce tour (interne). */
  _declined?: string[];
  /** Index courant dans l'ordre d'appel de la phase active (Navigation/Nuit). */
  _callIndex?: number | undefined;
  /** Derniere cible par personnage actif, pour la regle "pas 2x de suite" (characterId -> playerId). */
  lastTargets?: Record<string, string>;
  /** Resultat du de du Cuistot pour le tour courant (cap de repartition), ou undefined. */
  cuistotRoll?: number | undefined;
  /** Vrai si une protection du Cache-Sang a deja ete consommee lors de la Planche courante. */
  _protectionUsed?: boolean;
}

export interface VoteState {
  /** ids des joueurs ayant leve la main et paye. */
  voters: string[];
  /** map votant -> cible. */
  ballots: Record<string, string>;
  /** Cout en or d'un vote ce tour (1 par defaut). */
  cost: number;
}

/** Une requete d'action que le moteur attend d'un joueur precis. */
export type ActionRequest =
  | { type: 'ABILITY'; playerId: string; character: CharacterId; controller?: string }  // controller: si la Sorciere agit a la place de playerId
  | { type: 'VOTE_DECLARE'; playerId: string }
  | { type: 'VOTE_TARGET'; playerId: string }
  | { type: 'GOUVERNEUR_TIEBREAK'; playerId: string };

/** Une action soumise par un joueur. */
export type Action =
  // Capacites (Plan 2)
  | { type: 'ABILITY_SKIP'; playerId: string; character: CharacterId }
  | { type: 'CHARMEUR_SLEEP'; playerId: string; character: CharacterId; targetId: string }
  | { type: 'GOUVERNEUR_ACTION'; playerId: string; character: CharacterId; mode: 'DRAIN' | 'GAIN'; targetId?: string }
  | { type: 'FLIBUSTIER_SHOOT'; playerId: string; character: CharacterId; targetId: string }
  | { type: 'MEDECIN_HEAL'; playerId: string; character: CharacterId; targetId: string }
  | { type: 'CANONNIERE_FIRE'; playerId: string; character: CharacterId; targetIds: string[] }
  | { type: 'CUISTOT_DISTRIBUTE'; playerId: string; character: CharacterId; allocations: Record<string, number> }
  | { type: 'VOLEUSE_STEAL'; playerId: string; character: CharacterId; fromId: string; allocations: Record<string, number> }
  | { type: 'ORACLE_INSPECT'; playerId: string; character: CharacterId; targetId: string }
  | { type: 'SINGE_SWAP'; playerId: string; character: CharacterId; targetId: string }
  | { type: 'SORCIERE_BEWITCH'; playerId: string; character: CharacterId; targetId: string }
  | { type: 'SIRENE_CHARM'; playerId: string; character: CharacterId; targetId: string; voteTargetId: string }
  | { type: 'CACHE_SANG_PROTECT'; playerId: string; character: CharacterId; targetId: string }
  // Vote (Plan 1)
  | { type: 'VOTE_DECLARE'; playerId: string; willVote: boolean }
  | { type: 'VOTE_TARGET'; playerId: string; targetId: string }
  | { type: 'GOUVERNEUR_TIEBREAK'; playerId: string; targetId: string };

export type GameEvent =
  | { type: 'GAME_CREATED'; round: number }
  | { type: 'PHASE_ENTERED'; phase: Phase; round: number }
  | { type: 'ISLAND_DRAWN'; islandId: string }
  | { type: 'GOLD_CHANGED'; playerId: string; delta: number; gold: number }
  | { type: 'PLAYER_DIED'; playerId: string; cause: 'PLANCHE' | 'ZERO_GOLD' }
  | { type: 'GAME_OVER'; winner: Faction }
  // Capacites (Plan 2)
  | { type: 'ABILITY_SKIPPED'; playerId: string; character: CharacterId }
  | { type: 'CHARACTER_SLEPT'; targetId: string; byPlayerId: string }
  | { type: 'CUISTOT_ROLLED'; playerId: string; roll: number }
  | { type: 'PERSONA_SWAPPED'; playerA: string; playerB: string }
  /** Resultat prive de l'Oracle : seul `playerId` doit le voir (filtrage cote serveur, Plan 5). */
  | { type: 'ORACLE_RESULT'; playerId: string; aboutId: string; faction: Faction }
  | { type: 'BEWITCHED'; targetId: string; byPlayerId: string }
  | { type: 'CHARMED'; targetId: string; voteTargetId: string; byPlayerId: string }
  | { type: 'PROTECTED'; targetId: string; byPlayerId: string }
  | { type: 'PROTECTION_REVEALED'; targetId: string; byPlayerId: string }
  | { type: 'FORCED_VOTE'; voterId: string; targetId: string }
  | { type: 'REVOTE'; reason: 'PROTECTION' };

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}
