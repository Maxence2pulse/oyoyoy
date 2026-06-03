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
}

export interface GameConfig {
  /** Ordre = placement autour de la table (index voisins). */
  players: Array<{ id: string; name: string; isBot?: boolean }>;
  seed: number;
}

export interface GameState {
  players: PlayerState[];
  /** Index dans `players` du tour de table (place physique). */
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
  | { type: 'VOTE_DECLARE'; playerId: string }      // lever la main ou passer
  | { type: 'VOTE_TARGET'; playerId: string }       // designer une cible
  | { type: 'GOUVERNEUR_TIEBREAK'; playerId: string }; // trancher une egalite

/** Une action soumise par un joueur. */
export type Action =
  | { type: 'VOTE_DECLARE'; playerId: string; willVote: boolean }
  | { type: 'VOTE_TARGET'; playerId: string; targetId: string }
  | { type: 'GOUVERNEUR_TIEBREAK'; playerId: string; targetId: string };

export type GameEvent =
  | { type: 'GAME_CREATED'; round: number }
  | { type: 'PHASE_ENTERED'; phase: Phase; round: number }
  | { type: 'ISLAND_DRAWN'; islandId: string }
  | { type: 'GOLD_CHANGED'; playerId: string; delta: number; gold: number }
  | { type: 'PLAYER_DIED'; playerId: string; cause: 'PLANCHE' | 'ZERO_GOLD' }
  | { type: 'GAME_OVER'; winner: Faction };

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}
