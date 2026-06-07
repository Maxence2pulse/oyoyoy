// packages/server/src/view.ts
//
// Coeur anti-triche : redaction de la verite complete (`GameState`) vers ce
// qu'un joueur a le droit de voir (`PlayerView`). Le PERSONNAGE est PUBLIC
// (tout le monde voit le personnage/role de chacun). Seule la FACTION est
// SECRETE : revelee a la mort (§2.5), a soi-meme, ou via Oracle/Murmure.
// Invariant DUR : pour tout joueur VIVANT `o != viewer`, la vue ne contient
// PAS sa `faction`, ni aucun event la revelant (ORACLE_RESULT/FACTION_PEEKED
// adresse a un tiers). Decision #37 tranchee : personnage public.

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
  /** Personnage : PUBLIC, toujours le vrai personnage de chaque joueur. */
  character: CharacterId;
  /** Faction : SECRETE, revelee si mort (§2.5) ou si c'est le viewer ; sinon null. */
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
 * Event reduit pour un viewer. Aucun champ d'event n'est masque : seul le fait
 * de transmettre ou non un event (selon qu'il revele une faction) est filtre.
 * `PublicEvent` est donc identique a `GameEvent`.
 */
export type PublicEvent = GameEvent;

export interface PlayerView {
  me: string;
  phase: Phase;
  round: number;
  currentIsland: string | null;
  /** Id du Capitaine du tour (detenteur de la Boussole), ou null. */
  captainId: string | null;
  /** Id du joueur dont c'est le tour d'agir (public, pour « X réfléchit… »), ou null. */
  activeId: string | null;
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
  /** Journal filtre : events publics + events revelant une faction adresses au viewer. */
  log: PublicEvent[];
}

/**
 * Reduit un event pour le viewer. Seuls `ORACLE_RESULT` et `FACTION_PEEKED`
 * revelent une FACTION : ils sont prives, transmis au seul destinataire
 * (`e.playerId === viewerId`). TOUT le reste est PUBLIC (le personnage est
 * public ; seule la faction est secrete). Renvoie `null` si non transmis.
 */
export function redactEvent(e: GameEvent, viewerId: string): PublicEvent | null {
  if (e.type === 'ORACLE_RESULT' || e.type === 'FACTION_PEEKED') {
    return e.playerId === viewerId ? e : null; // revele une FACTION -> destinataire seul
  }
  // Secret de la Nuit : audience restreinte -> visible des seuls viewers listes.
  // On retire le champ `audience` du log expose (sinon il revelerait l'id du Somnambule).
  if (e.audience !== undefined) {
    if (!e.audience.includes(viewerId)) return null;
    const { audience: _omit, ...rest } = e;
    return rest as PublicEvent;
  }
  return e; // sinon public (personnage public, seule la faction est secrete)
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

  const players: PublicPlayer[] = state.players.map((p, i) => ({
    id: p.id,
    name: p.name,
    isBot: p.isBot,
    seatIndex: i,
    gold: p.gold,
    maxGold: p.maxGold,
    alive: p.alive,
    // Personnage PUBLIC : toujours le vrai personnage.
    character: p.character,
    // Faction SECRETE : revelee si mort, si c'est le viewer, ou si revelee
    // publiquement (Megalodon) ; sinon null.
    faction: !p.alive || p.id === viewerId || p.factionRevealed ? p.faction : null,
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
    captainId: state.captainSeat !== undefined ? (state.players[state.captainSeat]?.id ?? null) : null,
    // Public : qui agit en ce moment (humain ou bot). Le DÉTAIL de l'action reste
    // privé/secret ; seule l'identité de l'acteur est exposée (son personnage est public).
    activeId: state.awaiting?.playerId ?? null,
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
