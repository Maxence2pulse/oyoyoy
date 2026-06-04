// Selecteurs purs : transforment une `PlayerView` (deja redacted) en
// descripteurs d'UI. Deterministes, sans logique de jeu, sans supposer d'info
// cachee (character/faction valent `null` quand le serveur les a masques).
import type { CharacterId, Faction } from '@oye/content';
import type { Action } from '@oye/engine';
import type { PlayerView } from '@oye/server';
import { actionLabel, characterName, factionName, nameOf } from './labels.js';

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
    case 'MARCHAND_OFFER':
      return 'À vous (Marchand) : proposez un échange ou passez.';
    case 'MARCHAND_RESPOND':
      return `${nameOf(view, a.fromId)} vous propose un échange (${a.amount} or) : acceptez ou refusez.`;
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
