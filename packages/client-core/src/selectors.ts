// Selecteurs purs : transforment une `PlayerView` (deja redacted) en
// descripteurs d'UI. Deterministes, sans logique de jeu, sans supposer d'info
// cachee (character/faction valent `null` quand le serveur les a masques).
import type { CharacterId, Faction } from '@oye/content';
import type { Action } from '@oye/engine';
import type { PlayerView } from '@oye/server';
import { actionLabel, characterName, factionName, islandName, nameOf } from './labels.js';

/** Vrai si c'est au viewer d'agir (la vue ne porte une requete que pour lui). */
export function isMyTurn(view: PlayerView): boolean {
  return view.awaiting !== null;
}

/**
 * Texte FR de ce qu'on attend du viewer, selon `awaiting.type`. Vide si ce
 * n'est pas son tour.
 */
export function promptText(view: PlayerView): string {
  const a = view.awaiting;
  if (a === null) return '';
  switch (a.type) {
    case 'ABILITY':
      return `À vous : utilisez votre capacité (${characterName(a.character)}) ou passez.`;
    case 'VOTE_DECLARE':
      return 'À vous : déclarez si vous votez à la Planche.';
    case 'VOTE_TARGET':
      return 'À vous : désignez qui envoyer à la Planche.';
    case 'GOUVERNEUR_TIEBREAK':
      return 'Égalité : en tant que Gouverneur, tranchez le vote.';
    case 'PASSIVE':
      return 'À vous : déclenchez votre passif ou passez.';
    case 'MOINE_GIVE':
      return 'À vous (Moine) : donnez de l\'or à un voisin ou passez.';
    case 'MARIONNETTISTE_OFFER':
      return 'À vous (Marionnettiste) : échangez deux joueurs à or égal ou passez.';
    case 'AMIRAL_VETO':
      return 'À vous (Amiral) : retirez un votant du vote en cours ou passez.';
    case 'MEGALODON_CHOICE':
      return 'Mégalodon : révélez votre faction (+1 or) ou perdez 2 or.';
    case 'DEMOISELLE_STEAL':
      return 'À vous (Demoiselle) : dérobez une Carte Personnage ou passez.';
    case 'CARTOGRAPHE_CHOOSE':
      return 'À vous (Cartographe) : choisissez l\'île du tour.';
    case 'NAVIGATEUR_REDRAW':
      return 'À vous (Navigateur) : gardez l\'île ou retirez-en une.';
    case 'EQUIPAGE_MAUDIT_ACTION':
      return 'À vous (Équipage Maudit) : jouez votre action depuis l\'au-delà.';
    default:
      return 'À vous de jouer.';
  }
}

/** Descripteur d'un siege pour l'UI. */
export interface SeatVM {
  id: string;
  name: string;
  gold: number;
  maxGold: number;
  alive: boolean;
  isMe: boolean;
  isBot: boolean;
  /** Nom FR du personnage si revele (mort ou moi), sinon null. */
  characterName: string | null;
  /** Nom FR de la faction si revelee, sinon null. */
  factionName: string | null;
}

/** Convertit un PublicPlayer en SeatVM (preserve la redaction : null si cache). */
function toSeat(view: PlayerView, p: PlayerView['players'][number]): SeatVM {
  return {
    id: p.id,
    name: p.name,
    gold: p.gold,
    maxGold: p.maxGold,
    alive: p.alive,
    isMe: p.id === view.me,
    isBot: p.isBot,
    characterName: p.character !== null ? characterName(p.character) : null,
    factionName: p.faction !== null ? factionName(p.faction) : null,
  };
}

/** Sieges autour de la table, dans l'ordre de la vue (seatIndex). */
export function seats(view: PlayerView): SeatVM[] {
  return view.players.map((p) => toSeat(view, p));
}

/** Les sieges des joueurs morts (vue « Équipage Maudit »). */
export function deadList(view: PlayerView): SeatVM[] {
  return view.players.filter((p) => !p.alive).map((p) => toSeat(view, p));
}

/** Un bouton par action legale, avec son libelle FR. */
export function actionButtons(view: PlayerView): { action: Action; label: string }[] {
  return view.legalActions.map((action) => ({ action, label: actionLabel(action, view) }));
}

// --- Groupement des actions par VERBE (+ cible) ---------------------------
//
// `enumerateLegalActions` renvoie UNE action par (verbe, cible) : l'UI plate
// affiche donc N boutons « Charmer Bob », « Charmer Carol »… On regroupe ici par
// VERBE FR (sans la cible) pour que l'UI montre UN bouton « Charmer » qui ouvre
// un sélecteur de cible. Pur, déterministe, défensif (jamais de crash sur un
// type inconnu — repli « Agir »).

/** Une option dans un groupe : l'action concrète + sa cible (joueur/île) résolue. */
export interface ActionOption {
  action: Action;
  /** Id de la cible principale (joueur/île), ou clé synthétique pour les multi-cibles ; null si sans cible. */
  targetId: string | null;
  /** Libellé humain de la cible (nom de joueur / d'île / paire), ou null si sans cible. */
  targetLabel: string | null;
}

/** Un groupe d'options partageant le même verbe FR. */
export interface ActionGroup {
  key: string;
  verb: string;
  options: ActionOption[];
}

/**
 * Verbe FR d'une action SANS sa cible (ex. SIRENE_CHARM → « Charmer »).
 * Switch exhaustif-par-intention avec repli « Agir » : ne CRASHE jamais sur un
 * type inconnu (pas d'assertNever ici — robustesse UI prioritaire).
 */
export function actionVerb(action: Action): string {
  switch (action.type) {
    case 'ABILITY_SKIP':
    case 'PASSIVE_SKIP':
    case 'EQUIPAGE_PASS':
    case 'MOINE_SKIP':
    case 'MARIONNETTISTE_SKIP':
    case 'AMIRAL_SKIP':
    case 'HERITAGE_SKIP':
    case 'DEMOISELLE_DECLINE':
      return 'Passer';
    case 'CHARMEUR_SLEEP':
      return 'Endormir';
    case 'GOUVERNEUR_ACTION':
      return action.card === 'SOUSTRAIRE' ? 'Soustraire 2 or' : action.card === 'OFFRIR' ? 'Offrir 2 or' : 'Échanger 2 cartes';
    case 'FLIBUSTIER_SHOOT':
      return 'Tirer (−3 or)';
    case 'MEDECIN_HEAL':
      return 'Soigner';
    case 'CANONNIERE_FIRE':
      return 'Canonner (trio)';
    case 'CUISTOT_DISTRIBUTE':
      return 'Répartir le butin';
    case 'VOLEUSE_STEAL':
      return 'Voler';
    case 'ORACLE_INSPECT':
      return 'Sonder';
    case 'SINGE_SWAP':
      return 'Échanger';
    case 'SORCIERE_BEWITCH':
      return 'Ensorceler';
    case 'SIRENE_CHARM':
      return 'Charmer';
    case 'CACHE_SANG_PROTECT':
      return 'Protéger';
    case 'VOTE_DECLARE':
      return action.willVote ? 'Voter' : 'Ne pas voter';
    case 'VOTE_TARGET':
      return 'Envoyer à la Planche';
    case 'GOUVERNEUR_TIEBREAK':
      return 'Condamner';
    case 'VENGEUR_STRIKE':
      return 'Frapper (−4)';
    case 'ANGE_ABYSSES_REVIVE':
      return 'Ressusciter';
    case 'CROQUE_MORT_STRIKE':
      return 'Retirer 2 or';
    case 'MAITRE_POUDRE_SPEND':
      return 'Aggraver la perte';
    case 'ASSASSIN_BRUMES_STRIKE':
      return 'Frapper les voisins (−2)';
    case 'GARDIEN_ANCRE_ABSORB':
      return 'Encaisser à sa place';
    case 'BANQUIER_GAIN':
      return 'Gagner +1 (ne plus voter)';
    case 'HERITAGE_BEQUEST':
      return 'Léguer ma carte';
    case 'MOINE_GIVE_ACTION':
      return 'Donner de l\'or';
    case 'MARIONNETTISTE_SWAP':
      return 'Manipuler';
    case 'AMIRAL_REMOVE':
      return 'Retirer du vote';
    case 'MEGALODON_REVEAL':
      return 'Révéler ma faction (+1)';
    case 'MEGALODON_LOSE':
      return 'Perdre 2 or';
    case 'DEMOISELLE_STEAL_ACTION':
      return 'Voler 1 or';
    case 'CARTOGRAPHE_PICK':
      return 'Choisir l\'île';
    case 'NAVIGATEUR_DECISION':
      return action.redraw ? 'Re-tirer (−1 or)' : 'Garder l\'île';
    case 'EQUIPAGE_OFFRANDE':
      return 'Offrande (+1)';
    case 'EQUIPAGE_MARQUE':
      return 'Marque (−1)';
    case 'EQUIPAGE_ECHANGE':
      return 'Échange obscur';
    case 'EQUIPAGE_MURMURE':
      return 'Murmure';
    default:
      return 'Agir';
  }
}

/**
 * Cible principale d'une action : son id (joueur/île ou clé synthétique pour les
 * multi-cibles) + un libellé humain. `{id:null,label:null}` pour les actions
 * sans cible (passer, gagner, déclarations de vote, réponses oui/non…).
 * Défensif : repli sur l'id brut si le joueur est introuvable.
 */
export function actionTarget(action: Action, view: PlayerView): { id: string | null; label: string | null } {
  const who = (id: string): string => nameOf(view, id);
  const none = { id: null, label: null };
  switch (action.type) {
    // Cible = un joueur (champ standard `targetId`).
    case 'CHARMEUR_SLEEP':
    case 'FLIBUSTIER_SHOOT':
    case 'MEDECIN_HEAL':
    case 'ORACLE_INSPECT':
    case 'SINGE_SWAP':
    case 'SORCIERE_BEWITCH':
    case 'SIRENE_CHARM':
    case 'CACHE_SANG_PROTECT':
    case 'VOTE_TARGET':
    case 'GOUVERNEUR_TIEBREAK':
    case 'VENGEUR_STRIKE':
    case 'CROQUE_MORT_STRIKE':
    case 'MOINE_GIVE_ACTION':
    case 'EQUIPAGE_OFFRANDE':
    case 'EQUIPAGE_MARQUE':
      return { id: action.targetId, label: who(action.targetId) };

    // GOUVERNEUR_ACTION : SOUSTRAIRE/OFFRIR ont targetId ; ECHANGER a aId/bId.
    case 'GOUVERNEUR_ACTION':
      if (action.targetId !== undefined) return { id: action.targetId, label: who(action.targetId) };
      if (action.aId !== undefined) return { id: action.aId, label: who(action.aId) };
      return none;

    // MARIONNETTISTE_SWAP : cible principale = le premier joueur echange.
    case 'MARIONNETTISTE_SWAP':
      return { id: action.aId, label: who(action.aId) };
    case 'AMIRAL_REMOVE':
      return { id: action.voterId, label: who(action.voterId) };

    // Cible = un joueur via un champ alternatif.
    case 'VOLEUSE_STEAL':
    case 'DEMOISELLE_STEAL_ACTION':
      return { id: action.fromId, label: who(action.fromId) };
    case 'HERITAGE_BEQUEST':
      return { id: action.receiverId, label: who(action.receiverId) };
    case 'ANGE_ABYSSES_REVIVE':
      return { id: action.deadId, label: who(action.deadId) };
    case 'MAITRE_POUDRE_SPEND':
    case 'GARDIEN_ANCRE_ABSORB':
    case 'ASSASSIN_BRUMES_STRIKE':
      return { id: action.victimId, label: who(action.victimId) };

    // Cible = une île (pick valide même si ce n'est pas un joueur).
    case 'CARTOGRAPHE_PICK':
      return { id: action.islandId, label: islandName(action.islandId) };

    // Multi-cibles : clé synthétique pour distinguer les options.
    case 'CANONNIERE_FIRE':
      return {
        id: action.targetIds.join('+'),
        label: action.targetIds.map((id) => who(id)).join(', '),
      };
    case 'EQUIPAGE_ECHANGE':
      return { id: `${action.aId}+${action.bId}`, label: `${who(action.aId)} ⇄ ${who(action.bId)}` };
    case 'EQUIPAGE_MURMURE':
      return {
        id: `${action.viewerId}>${action.aboutId}`,
        label: `${who(action.viewerId)} → ${who(action.aboutId)}`,
      };

    // Sans cible.
    default:
      return none;
  }
}

/**
 * Regroupe `view.legalActions` par VERBE (ordre de première apparition). Chaque
 * groupe porte ses `options` (action + cible). Un groupe à 1 option SANS cible
 * → bouton direct ; un groupe dont les options ont une cible → bouton-verbe qui
 * ouvre un sélecteur.
 */
export function actionGroups(view: PlayerView): ActionGroup[] {
  const groups: ActionGroup[] = [];
  const byVerb = new Map<string, ActionGroup>();
  for (const action of view.legalActions) {
    const verb = actionVerb(action);
    const { id, label } = actionTarget(action, view);
    let group = byVerb.get(verb);
    if (group === undefined) {
      group = { key: verb, verb, options: [] };
      byVerb.set(verb, group);
      groups.push(group);
    }
    group.options.push({ action, targetId: id, targetLabel: label });
  }
  return groups;
}

/** Panneau de vote agrege par nom de cible, ou null hors vote. */
export function votePanel(
  view: PlayerView,
): { active: boolean; cost: number; tally: { name: string; votes: number }[] } | null {
  const vote = view.vote;
  if (vote === null) return null;
  // Agrege les ballots (votant -> cible) en decompte par cible.
  const counts = new Map<string, number>();
  for (const targetId of Object.values(vote.ballots)) {
    counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
  }
  const tally = [...counts.entries()]
    .map(([id, votes]) => ({ name: nameOf(view, id), votes }))
    .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));
  return { active: true, cost: vote.cost, tally };
}

/** Re-export pratique des types lus (pour l'app). */
export type { Faction, CharacterId };
