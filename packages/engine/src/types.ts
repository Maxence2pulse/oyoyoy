// packages/engine/src/types.ts
import type { Faction, CharacterId } from '@oye/content';

export type { Faction, CharacterId } from '@oye/content';

export type Phase = 'DECOUVERTE' | 'NAVIGATION' | 'NUIT' | 'PLANCHE' | 'TERMINE';

/** Cause de mort d'un joueur (reutilise par les events et le hook onDeath). */
export type DeathCause = 'PLANCHE' | 'ZERO_GOLD';

/**
 * Offre de capacite passive en attente de resolution (interruption).
 * Empilee au site de mutation qui possede le contexte ; drainee par `advance`.
 * `playerId` = le porteur du passif a qui l'offre est faite.
 */
export type PassiveOffer =
  // Le Vengeur : à sa mort, fait perdre 4 or à un joueur de son choix.
  | { kind: 'VENGEUR'; playerId: string }
  // L'Ange des Abysses : sur une mort par 0 or, sacrifie 3 or pour ressusciter (or = jet de dé).
  | { kind: 'ANGE_ABYSSES'; playerId: string; deadId: string }
  // Le Croque-Mort : sur une mort par 0 or (hors Planche), retire 2 or à un joueur de son choix.
  | { kind: 'CROQUE_MORT'; playerId: string }
  | { kind: 'MAITRE_POUDRE'; playerId: string; victimId: string }
  // L'Assassin des Brumes : sur une perte subie par `victimId`, retire 2 or à ses 2 voisins (1×/tour).
  | { kind: 'ASSASSIN_BRUMES'; playerId: string; victimId: string }
  // `lethal` est informatif (UI/debug) : l'absorption decide resurrection vs restauration sur l'etat vivant courant.
  | { kind: 'GARDIEN_ANCRE'; playerId: string; victimId: string; amount: number; preGold: number; lethal: boolean }
  | { kind: 'BANQUIER'; playerId: string; neighborId: string }
  // Heritage Maudit : `playerId` = le mort qui legue ; `character` = le perso offensif a leguer.
  | { kind: 'HERITAGE'; playerId: string; character: CharacterId };

export interface IslandMods {
  /** Bonus additif applique a chaque GAIN d'or ce tour (Corne d'abondance). */
  goldGainBonus: number;
  /** Multiplicateur applique a chaque GAIN d'or ce tour (Ile de l'opulence). */
  goldGainMultiplier: number;
  /** Aucun gain d'or possible ce tour (Tresor maudit). */
  noGoldGain: boolean;
  /** Perte supplementaire a chaque PERTE d'or ce tour (Ile du mauvais oeil). */
  extraLossPerLoss: number;
  /** Cout du vote ce tour (override) ; null = defaut (1). Tribut=2, tournee=0. */
  voteCostOverride: number | null;
  /** Pas de Phase Navigation ce tour (Vents contraires). */
  skipNavigation: boolean;
  /** Pas de Phase Planche ce tour (Ile du Repit). */
  skipPlanche: boolean;
  /** Deux votes de Planche consecutifs (Le Kraken est affame). */
  doublePlanche: boolean;
  /** Cout en or pour utiliser une capacite ce tour (Pacte Maudit = 1). */
  abilityGoldCost: number;
  /** En dessous de ce seuil d'or, capacite interdite ce tour (Scorbut = 3) ; null = aucune. */
  scorbutThreshold: number | null;
  /** Plafond du soin du Medecin ce tour (Remedes perimes = 1) ; null = +3 normal. */
  medecinCap: number | null;
  /** Joueur sacrifie ce tour (Ile des Cannibales) : ni capacite, ni vote, inciblable. */
  sacrificedId: string | null;
  /** Faire perdre de l'or a autrui fait perdre 1 or en retour a l'auteur (Oeil pour oeil). */
  retaliateOnLoss: boolean;
  /** La Sirene peut etre activee deux fois ce tour (Echos des Abysses). Drapeau pose ; effet complet reporte. */
  sireneTwice: boolean;
  /** Le Singe peut aussi permuter l'or de 2 joueurs ce tour (Ile du Singe). Drapeau pose ; option d'action reportee. */
  singeCanSwapGold: boolean;
  /** Le Cuistot ne peut pas cuisiner ce tour (Famine). */
  cuistotDisabled: boolean;
  /** Le plat du Cuistot fait PERDRE de l'or au lieu d'en donner ce tour (Nourriture avariee). */
  cuistotPoison: boolean;
  /** Le Gouverneur et l'Amiral ne peuvent pas agir ce tour (Mutinerie). */
  gouverneurAmiralDisabled: boolean;
  /** Les voix des Personnages feminins comptent double au vote ce tour (Honneur aux dames). */
  feminineVotesDouble: boolean;
}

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
  /** Faction revelee publiquement (Megalodon) : visible de tous, en permanence. */
  factionRevealed?: boolean;
  /** Personnages offensifs herites (Heritage Maudit) : le porteur est appele pour
   *  chacun en plus de son perso primaire. NON reinitialise chaque tour ; non
   *  affecte par les echanges de Carte Personnage. */
  inheritedCharacters?: CharacterId[];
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
  /** Siege du Capitaine du tour (detenteur de la Boussole). Init = a gauche du
   *  Gouverneur ; passe d'un cran a gauche (siege vivant) a chaque nouveau tour. */
  captainSeat?: number;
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
  /** Jeton Potion du Medecin pour le tour courant (Remede=+ / Poison=-), ou undefined. */
  medecinPotion?: 'REMEDE' | 'POISON' | undefined;
  /** Cartes Action du Gouverneur déjà jouées dans le cycle courant (persiste entre tours ;
   *  réinitialisé une fois les 3 jouées). */
  governorActionsUsed?: string[];
  /** Vrai si une protection du Cache-Sang a deja ete consommee lors de la Planche courante. */
  _protectionUsed?: boolean;
  /** Modificateurs apportes par la Carte Ile du tour. Reinitialises chaque tour. */
  islandMods?: IslandMods;
  /** Nombre de Planches deja resolues ce tour (Le Kraken est affame en enchaine 2). Reset chaque tour. */
  _plancheCount?: number;
  /** File FIFO des offres de capacites passives a resoudre (interruptions). Reset chaque tour. */
  pendingInterrupts?: PassiveOffer[];
  /** Compteur de jets de de de l'Ange des Abysses ce tour (determinisme des resurrections multiples). */
  _angeRollCount?: number;
  /** Vrai si l'Assassin des Brumes a deja frappe ce tour (capacite 1x/tour). Reset chaque tour. */
  _assassinUsed?: boolean;
  /** Vrai si l'Amiral a deja utilise son veto ce tour (1x/tour). Reset chaque tour. */
  _amiralUsed?: boolean;
  /** Vrai pendant l'application d'un effet de Carte Ile (gele le hook Banquier). */
  _applyingIsland?: boolean;
  /** Index de scan des fenetres de passifs a l'entree de Navigation (Moine, Marionnettiste). */
  _naviIndex?: number | undefined;
  /** Etape de resolution de la Carte Ile a la Decouverte (Cartographe -> Navigateur -> effet). */
  _islandStage?: 'CARTO' | 'NAV' | 'APPLIED' | 'DONE' | undefined;
  /** Candidats d'Ile deja tires ce tour (ordre de tirage), pour le determinisme. */
  _islandCandidates?: string[] | undefined;
  /** Ordre chronologique des morts (ids), pour le « dernier mort ». */
  deathOrder?: string[];
  /** Equipage Maudit : vrai une fois l'action jouee ce tour (reinitialise chaque tour). */
  _equipageDone?: boolean;
  /** Cible de la derniere Offrande (jamais deux fois de suite ; persiste entre tours). */
  _equipageLastOffrande?: string;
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
  | { type: 'GOUVERNEUR_TIEBREAK'; playerId: string }
  // L'Amiral : apres que tous ont vote, il peut retirer un votant du vote en cours.
  | { type: 'AMIRAL_VETO'; playerId: string }
  // Megalodon : le Capitaine choisit (reveler sa faction +1 or, OU perdre 2 or).
  | { type: 'MEGALODON_CHOICE'; playerId: string }
  | { type: 'PASSIVE'; playerId: string; offer: PassiveOffer }
  // Passifs de phase (Plan 3c)
  | { type: 'MOINE_GIVE'; playerId: string }
  | { type: 'MARIONNETTISTE_OFFER'; playerId: string }
  | { type: 'DEMOISELLE_STEAL'; playerId: string }
  | { type: 'CARTOGRAPHE_CHOOSE'; playerId: string; candidates: string[] }
  | { type: 'NAVIGATEUR_REDRAW'; playerId: string }
  // Equipage Maudit (Plan 3d) : le dernier mort joue une action mineure apres la Planche.
  | { type: 'EQUIPAGE_MAUDIT_ACTION'; playerId: string };

/** Une action soumise par un joueur. */
export type Action =
  // Capacites (Plan 2)
  | { type: 'ABILITY_SKIP'; playerId: string; character: CharacterId }
  | { type: 'CHARMEUR_SLEEP'; playerId: string; character: CharacterId; targetId: string }
  // Gouverneur : 3 Cartes Action jouées en cycle (chacune une fois avant réinitialisation).
  //  - SOUSTRAIRE : -2 or à une cible ; OFFRIR : +2 or à une cible (lui inclus) ;
  //  - ECHANGER : échange les Cartes Personnage de deux joueurs (hors Gouverneur).
  | { type: 'GOUVERNEUR_ACTION'; playerId: string; character: CharacterId; card: 'SOUSTRAIRE' | 'OFFRIR' | 'ECHANGER'; targetId?: string; aId?: string; bId?: string }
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
  | { type: 'GOUVERNEUR_TIEBREAK'; playerId: string; targetId: string }
  | { type: 'AMIRAL_REMOVE'; playerId: string; voterId: string }
  | { type: 'AMIRAL_SKIP'; playerId: string }
  | { type: 'MEGALODON_REVEAL'; playerId: string }
  | { type: 'MEGALODON_LOSE'; playerId: string }
  // Passifs reactifs (Plan 3b)
  | { type: 'PASSIVE_SKIP'; playerId: string }
  | { type: 'VENGEUR_STRIKE'; playerId: string; targetId: string }
  | { type: 'ANGE_ABYSSES_REVIVE'; playerId: string; deadId: string }
  | { type: 'CROQUE_MORT_STRIKE'; playerId: string; targetId: string }
  | { type: 'MAITRE_POUDRE_SPEND'; playerId: string; victimId: string; amount: number }
  | { type: 'ASSASSIN_BRUMES_STRIKE'; playerId: string; victimId: string }
  | { type: 'GARDIEN_ANCRE_ABSORB'; playerId: string; victimId: string }
  | { type: 'BANQUIER_GAIN'; playerId: string }
  // Heritage Maudit (Plan 3d) : le mort legue (ou non) son perso offensif a un vivant.
  | { type: 'HERITAGE_BEQUEST'; playerId: string; character: CharacterId; receiverId: string }
  | { type: 'HERITAGE_SKIP'; playerId: string; character: CharacterId }
  // Passifs de phase (Plan 3c)
  | { type: 'MOINE_GIVE_ACTION'; playerId: string; targetId: string; amount: number }
  | { type: 'MOINE_SKIP'; playerId: string }
  // La Marionnettiste : echange les Cartes Personnage de deux joueurs a or EGAL
  // (hors elle, hors Gouverneur), puis vole 1 or a l'un d'eux (stealFromId).
  | { type: 'MARIONNETTISTE_SWAP'; playerId: string; aId: string; bId: string; stealFromId: string }
  | { type: 'MARIONNETTISTE_SKIP'; playerId: string }
  | { type: 'DEMOISELLE_STEAL_ACTION'; playerId: string; fromId: string }
  | { type: 'DEMOISELLE_DECLINE'; playerId: string }
  | { type: 'CARTOGRAPHE_PICK'; playerId: string; islandId: string }
  | { type: 'NAVIGATEUR_DECISION'; playerId: string; redraw: boolean }
  // Equipage Maudit (Plan 3d) : actions du dernier mort apres la Planche.
  | { type: 'EQUIPAGE_OFFRANDE'; playerId: string; targetId: string }
  | { type: 'EQUIPAGE_MARQUE'; playerId: string; targetId: string }
  | { type: 'EQUIPAGE_PASS'; playerId: string }
  // Equipage Maudit — Echange Obscur + Murmure des Profondeurs (Plan 3d Task 3)
  | { type: 'EQUIPAGE_ECHANGE'; playerId: string; aId: string; bId: string }
  | { type: 'EQUIPAGE_MURMURE'; playerId: string; viewerId: string; aboutId: string };

type GameEventBody =
  | { type: 'GAME_CREATED'; round: number }
  | { type: 'PHASE_ENTERED'; phase: Phase; round: number }
  | { type: 'ISLAND_DRAWN'; islandId: string }
  | { type: 'GOLD_CHANGED'; playerId: string; delta: number; gold: number; byPlayerId?: string }
  | { type: 'PLAYER_DIED'; playerId: string; cause: DeathCause }
  | { type: 'GAME_OVER'; winner: Faction }
  // Capacites (Plan 2)
  | { type: 'ABILITY_SKIPPED'; playerId: string; character: CharacterId }
  | { type: 'CHARACTER_SLEPT'; targetId: string; byPlayerId: string }
  | { type: 'CUISTOT_ROLLED'; playerId: string; roll: number }
  | { type: 'MEDECIN_POTION'; playerId: string; potion: 'REMEDE' | 'POISON' }
  | { type: 'PERSONA_SWAPPED'; playerA: string; playerB: string }
  /** Resultat prive de l'Oracle : seul `playerId` doit le voir (filtrage cote serveur, Plan 5). */
  | { type: 'ORACLE_RESULT'; playerId: string; aboutId: string; faction: Faction }
  | { type: 'BEWITCHED'; targetId: string; byPlayerId: string }
  | { type: 'CHARMED'; targetId: string; voteTargetId: string; byPlayerId: string }
  | { type: 'PROTECTED'; targetId: string; byPlayerId: string }
  | { type: 'PROTECTION_REVEALED'; targetId: string; byPlayerId: string }
  /** Revelation PUBLIQUE de faction (Megalodon : le Capitaine devoile sa Carte Faction). */
  | { type: 'MEGALODON_REVEALED'; playerId: string; faction: Faction }
  | { type: 'FORCED_VOTE'; voterId: string; targetId: string }
  | { type: 'REVOTE'; reason: 'PROTECTION' }
  /**
   * Resultat public d'un decompte de Planche (vote a main levee). Emis une fois
   * par decompte resolu (donc deux fois en cas de REVOTE par protection).
   * `tally` : voix par cible (>=1), forces inclus, tri voix DESC puis targetId ASC.
   * `eliminatedId` : le joueur jete par-dessus bord (PLAYER_DIED cause 'PLANCHE'),
   * ou null (personne, egalite non tranchee, immunite...).
   * `tie` : vrai si le score max est partage par >=2 cibles.
   */
  | { type: 'VOTE_RESOLVED'; tally: { targetId: string; votes: number }[]; eliminatedId: string | null; tie: boolean }
  | { type: 'ISLAND_EFFECT_APPLIED'; islandId: string }
  | { type: 'PERSONA_GIVEN'; fromId: string; toId: string }
  | { type: 'PERSONAS_SHUFFLED' }
  | { type: 'FACTIONS_SHUFFLED' }
  | { type: 'GOLD_SWAPPED'; playerA: string; playerB: string }
  | { type: 'SACRIFICED'; targetId: string }
  /** Revelation privee : seul `playerId` voit la Carte Personnage de `aboutId`. */
  | { type: 'PERSONA_PEEKED'; playerId: string; aboutId: string; character: CharacterId }
  // Passifs (Plan 3b)
  | { type: 'PASSIVE_TRIGGERED'; passive: CharacterId; playerId: string }
  | { type: 'PASSIVE_SKIPPED'; passive: CharacterId; playerId: string }
  | { type: 'PLAYER_REVIVED'; playerId: string; byPlayerId: string; gold: number }
  // Heritage Maudit (Plan 3d)
  | { type: 'HERITAGE_BEQUEATHED'; fromId: string; toId: string; character: CharacterId }
  // Equipage Maudit (Plan 3d)
  | { type: 'EQUIPAGE_ACTION'; action: string; playerId: string }
  /** Revelation privee du Murmure des Profondeurs : seul `playerId` (viewer) doit la voir (filtrage serveur Plan 5). */
  | { type: 'FACTION_PEEKED'; playerId: string; aboutId: string; faction: Faction }
  // Passifs de phase (Plan 3c) : revelation d'Ile interactive
  | { type: 'ISLAND_CHOSEN'; islandId: string; byPlayerId: string }
  | { type: 'ISLAND_REDRAWN'; islandId: string; byPlayerId: string }
  // Passifs de phase (Plan 3c) : echange de Carte Personnage du Marchand
  | { type: 'PERSONA_TRADED'; marchandId: string; targetId: string; amount: number }
  | { type: 'TRADE_REFUSED'; marchandId: string; targetId: string };

/**
 * Un événement de jeu. Le champ optionnel `audience` restreint sa visibilité
 * (secret de la Nuit) : si présent, seuls les viewers listés voient l'événement
 * (l'acteur, la cible le cas échéant, et les Somnambules vivants). Absent = public.
 */
export type GameEvent = GameEventBody & { audience?: string[] };

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}
