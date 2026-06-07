// Libelles francais derives des types du moteur. SOURCE UNIQUE et testee des
// textes d'UI. Aucune logique de jeu : on ne fait que NOMMER une action / un
// event a partir d'une `PlayerView` deja redacted par le serveur. Les cibles
// sont resolues en NOMS de joueur (repli sur l'id si inconnu).
//
// `Action`, `PlayerView`, `PublicEvent`, `GameEvent`, `Faction`, `CharacterId`
// sont importes en TYPE-ONLY. Seules `CHARACTERS` / `ISLANDS` (donnees) sont des
// imports runtime depuis `@oye/content`.
import { CHARACTERS, ISLANDS } from '@oye/content';
import type { CharacterId, Faction } from '@oye/content';
import type { Action, Phase } from '@oye/engine';
import type { PlayerView, PublicEvent } from '@oye/server';

/** Garde d'exhaustivite : force une erreur de compilation si un cas manque. */
function assertNever(x: never): never {
  throw new Error(`Cas non gere: ${JSON.stringify(x)}`);
}

// --- Tables de noms -------------------------------------------------------

const CHARACTER_NAME: ReadonlyMap<CharacterId, string> = new Map(
  CHARACTERS.map((c) => [c.id, c.name]),
);

const ISLAND_NAME: ReadonlyMap<string, string> = new Map(ISLANDS.map((i) => [i.id, i.name]));

const FACTION_NAME: Record<Faction, string> = {
  PIRATE: 'Pirates',
  NOBLE: 'Nobles',
  ECUME: 'Écume Sanglante',
};

/** Nom francais d'un personnage (repli sur l'id si inconnu). */
export function characterName(id: CharacterId): string {
  return CHARACTER_NAME.get(id) ?? id;
}

/** Nom francais d'une faction. */
export function factionName(f: Faction): string {
  return FACTION_NAME[f] ?? f;
}

/** Nom francais d'une Carte Ile (repli sur l'id si inconnu). */
export function islandName(id: string): string {
  return ISLAND_NAME.get(id) ?? id;
}

/** Resout un id de joueur en son pseudo via la vue (repli sur l'id). */
export function nameOf(view: PlayerView, id: string): string {
  return view.players.find((p) => p.id === id)?.name ?? id;
}

/** Liste de noms separes par des virgules (pour les actions multi-cibles). */
function namesOf(view: PlayerView, ids: readonly string[]): string {
  return ids.map((id) => nameOf(view, id)).join(', ');
}

// --- Libelle d'action -----------------------------------------------------

/**
 * Libelle FR d'une action legale ; cibles affichees par NOM de joueur.
 * Couvre TOUS les `Action.type` ; la branche `default` appelle `assertNever`
 * pour garantir l'exhaustivite a la compilation.
 */
export function actionLabel(action: Action, view: PlayerView): string {
  const who = (id: string): string => nameOf(view, id);
  switch (action.type) {
    // --- Capacites actives ---
    case 'ABILITY_SKIP':
      return 'Passer (ne pas utiliser ma capacité)';
    case 'CHARMEUR_SLEEP':
      return `Endormir ${who(action.targetId)} (pas de capacité ce tour)`;
    case 'GOUVERNEUR_ACTION':
      if (action.card === 'SOUSTRAIRE') return `Soustraire 2 or${action.targetId ? ` à ${who(action.targetId)}` : ''}`;
      if (action.card === 'OFFRIR') return `Offrir 2 or${action.targetId ? ` à ${who(action.targetId)}` : ''}`;
      return `Échanger les Cartes Personnage de ${action.aId ? who(action.aId) : '?'} et ${action.bId ? who(action.bId) : '?'}`;
    case 'FLIBUSTIER_SHOOT':
      return `Tirer sur ${who(action.targetId)} (−3 or)`;
    case 'MEDECIN_HEAL':
      return `Soigner ${who(action.targetId)} (+3 or)`;
    case 'CANONNIERE_FIRE':
      return `Canonner ${namesOf(view, action.targetIds)} (−2 or chacun)`;
    case 'CUISTOT_DISTRIBUTE':
      return `Répartir les rations${describeAllocations(view, action.allocations)}`;
    case 'VOLEUSE_STEAL':
      return `Voler ${who(action.fromId)}${describeAllocations(view, action.allocations)}`;
    case 'ORACLE_INSPECT':
      return `Sonder la faction de ${who(action.targetId)}`;
    case 'SINGE_SWAP':
      return `Échanger de Carte Personnage avec ${who(action.targetId)}`;
    case 'SORCIERE_BEWITCH':
      return `Ensorceler ${who(action.targetId)} (ne pourra pas voter)`;
    case 'SIRENE_CHARM':
      return `Charmer ${who(action.targetId)} (votera contre ${who(action.voteTargetId)})`;
    case 'CACHE_SANG_PROTECT':
      return `Protéger ${who(action.targetId)} à la Planche`;

    // --- Vote (Planche) ---
    case 'VOTE_DECLARE':
      return action.willVote
        ? `Voter (payer ${view.vote?.cost ?? 1} or)`
        : 'Ne pas voter';
    case 'VOTE_TARGET':
      return `Envoyer ${who(action.targetId)} à la Planche`;
    case 'GOUVERNEUR_TIEBREAK':
      return `Trancher : envoyer ${who(action.targetId)} à la Planche`;
    case 'AMIRAL_REMOVE':
      return `Amiral : retirer ${who(action.voterId)} du vote`;
    case 'AMIRAL_SKIP':
      return 'Ne pas user du veto (Amiral)';
    case 'MEGALODON_REVEAL':
      return 'Mégalodon : révéler ma faction (+1 or)';
    case 'MEGALODON_LOSE':
      return 'Mégalodon : ne rien faire (−2 or)';

    // --- Passifs reactifs ---
    case 'PASSIVE_SKIP':
      return 'Passer (ne pas déclencher mon passif)';
    case 'VENGEUR_STRIKE':
      return `Vengeance : frapper ${who(action.targetId)} (-4 or)`;
    case 'ANGE_ABYSSES_REVIVE':
      return `Ressusciter ${who(action.deadId)} (sacrifier 3 or)`;
    case 'CROQUE_MORT_STRIKE':
      return `Croque-Mort : retirer 2 or à ${who(action.targetId)}`;
    case 'MAITRE_POUDRE_SPEND':
      return `Dépenser ${action.amount} or pour sauver ${who(action.victimId)}`;
    case 'ASSASSIN_BRUMES_STRIKE':
      return `Brumes : retirer 2 or aux voisins de ${who(action.victimId)}`;
    case 'GARDIEN_ANCRE_ABSORB':
      return `Absorber la perte d'or de ${who(action.victimId)}`;
    case 'BANQUIER_GAIN':
      return 'Encaisser les intérêts (+1 or)';

    // --- Heritage Maudit ---
    case 'HERITAGE_BEQUEST':
      return `Léguer ${characterName(action.character)} à ${who(action.receiverId)}`;
    case 'HERITAGE_SKIP':
      return `Ne pas léguer ${characterName(action.character)}`;

    // --- Passifs de phase ---
    case 'MOINE_GIVE_ACTION':
      return `Donner ${action.amount} or à ${who(action.targetId)}`;
    case 'MOINE_SKIP':
      return 'Ne rien donner (Moine)';
    case 'MARIONNETTISTE_SWAP':
      return `Manipuler : ${who(action.aId)} ↔ ${who(action.bId)}, voler 1 or à ${who(action.stealFromId)}`;
    case 'MARIONNETTISTE_SKIP':
      return 'Ne pas manipuler (Marionnettiste)';
    case 'DEMOISELLE_STEAL_ACTION':
      return `Dérober la Carte Personnage de ${who(action.fromId)}`;
    case 'DEMOISELLE_DECLINE':
      return 'Ne rien dérober (Demoiselle)';
    case 'CARTOGRAPHE_PICK':
      return `Choisir l'île : ${islandName(action.islandId)}`;
    case 'NAVIGATEUR_DECISION':
      return action.redraw ? 'Retirer une nouvelle île' : 'Garder l\'île tirée';

    // --- Equipage Maudit ---
    case 'EQUIPAGE_OFFRANDE':
      return `Offrande : +1 or à ${who(action.targetId)}`;
    case 'EQUIPAGE_MARQUE':
      return `Marquer ${who(action.targetId)}`;
    case 'EQUIPAGE_PASS':
      return 'Passer (Équipage Maudit)';
    case 'EQUIPAGE_ECHANGE':
      return `Échange obscur : ${who(action.aId)} ↔ ${who(action.bId)}`;
    case 'EQUIPAGE_MURMURE':
      return `Murmure : révéler à ${who(action.viewerId)} la faction de ${who(action.aboutId)}`;

    default:
      return assertNever(action);
  }
}

/** Decrit une repartition d'or (id->montant) en noms ; vide si rien. */
function describeAllocations(view: PlayerView, allocations: Record<string, number>): string {
  const parts = Object.entries(allocations)
    .filter(([, amount]) => amount !== 0)
    .map(([id, amount]) => `${nameOf(view, id)} ${amount > 0 ? '+' : ''}${amount}`);
  return parts.length > 0 ? ` (${parts.join(', ')})` : '';
}

// --- Texte d'event (journal) ----------------------------------------------

/**
 * Texte FR d'un event public/redacted, pour le journal. L'event est deja
 * redacted cote serveur (acteurs secrets a `null`, events prives filtres) : on
 * ne fait que le formuler, sans supposer d'info cachee.
 */
export function eventText(event: PublicEvent, view: PlayerView): string {
  const who = (id: string): string => nameOf(view, id);
  const actor = (id: string | null): string => (id === null ? 'Quelqu\'un' : who(id));
  switch (event.type) {
    case 'GAME_CREATED':
      return `Partie créée (tour ${event.round}).`;
    case 'PHASE_ENTERED':
      return `Phase ${phaseName(event.phase)} (tour ${event.round}).`;
    case 'ISLAND_DRAWN':
      return `Île tirée : ${islandName(event.islandId)}.`;
    case 'ISLAND_EFFECT_APPLIED':
      return `Effet de l'île ${islandName(event.islandId)} appliqué.`;
    case 'GOLD_CHANGED':
      return `${who(event.playerId)} : ${event.delta > 0 ? '+' : ''}${event.delta} or (total ${event.gold}).`;
    case 'PLAYER_DIED':
      return `${who(event.playerId)} est mort (${event.cause === 'PLANCHE' ? 'la Planche' : 'plus d\'or'}).`;
    case 'GAME_OVER':
      return `Partie terminée — victoire des ${factionName(event.winner)} !`;
    case 'ABILITY_SKIPPED':
      return `${who(event.playerId)} a passé sa capacité (${characterName(event.character)}).`;
    case 'CHARACTER_SLEPT':
      return `${who(event.targetId)} a été endormi par ${actor(event.byPlayerId)}.`;
    case 'CUISTOT_ROLLED':
      return `Le Cuistot (${who(event.playerId)}) a lancé le dé : ${event.roll}.`;
    case 'MEDECIN_POTION':
      return `Le Médecin (${who(event.playerId)}) a concocté un ${event.potion === 'POISON' ? 'Poison' : 'Remède'}.`;
    case 'PERSONA_SWAPPED':
      return `${who(event.playerA)} et ${who(event.playerB)} ont échangé leur Carte Personnage.`;
    case 'ORACLE_RESULT':
      return `Oracle : ${who(event.aboutId)} est de la faction ${factionName(event.faction)}.`;
    case 'BEWITCHED':
      return `${who(event.targetId)} a été ensorcelé par ${actor(event.byPlayerId)}.`;
    case 'CHARMED':
      return `${who(event.targetId)} a été charmé (votera contre ${who(event.voteTargetId)}).`;
    case 'PROTECTED':
      return `${who(event.targetId)} a été protégé par ${actor(event.byPlayerId)}.`;
    case 'PROTECTION_REVEALED':
      return `La protection de ${who(event.targetId)} a été révélée.`;
    case 'FORCED_VOTE':
      return `${who(event.voterId)} a été forcé de voter contre ${who(event.targetId)}.`;
    case 'REVOTE':
      return 'Nouveau vote (une protection a annulé le précédent).';
    case 'PERSONA_GIVEN':
      return `${who(event.fromId)} a donné sa Carte Personnage à ${who(event.toId)}.`;
    case 'PERSONAS_SHUFFLED':
      return 'Les Cartes Personnage ont été mélangées.';
    case 'FACTIONS_SHUFFLED':
      return 'Les Cartes Faction ont été mélangées et redistribuées.';
    case 'MEGALODON_REVEALED':
      return `${who(event.playerId)} (Capitaine) révèle sa faction : ${factionName(event.faction)}.`;
    case 'GOLD_SWAPPED':
      return `${who(event.playerA)} et ${who(event.playerB)} ont échangé leur or.`;
    case 'SACRIFICED':
      return `${who(event.targetId)} a été sacrifié.`;
    case 'PERSONA_PEEKED':
      return `Vous avez vu la Carte Personnage de ${who(event.aboutId)} : ${characterName(event.character)}.`;
    case 'PASSIVE_TRIGGERED':
      return `Passif déclenché : ${characterName(event.passive)}.`;
    case 'PASSIVE_SKIPPED':
      return `Passif non déclenché : ${characterName(event.passive)}.`;
    case 'PLAYER_REVIVED':
      return `${who(event.playerId)} a été ressuscité (${event.gold} or).`;
    case 'HERITAGE_BEQUEATHED':
      return `${who(event.fromId)} a légué ${characterName(event.character)} à ${who(event.toId)}.`;
    case 'EQUIPAGE_ACTION':
      return `Équipage Maudit : ${who(event.playerId)} a agi (${event.action}).`;
    case 'FACTION_PEEKED':
      return `Murmure : ${who(event.aboutId)} est de la faction ${factionName(event.faction)}.`;
    case 'ISLAND_CHOSEN':
      return `Île choisie par le Cartographe : ${islandName(event.islandId)}.`;
    case 'ISLAND_REDRAWN':
      return `Île retirée par le Navigateur : ${islandName(event.islandId)}.`;
    case 'PERSONA_TRADED':
      return `Le Marchand a échangé sa Carte avec ${who(event.targetId)} (${event.amount} or).`;
    case 'TRADE_REFUSED':
      return `${who(event.targetId)} a refusé l'échange du Marchand.`;
    case 'VOTE_RESOLVED':
      return event.eliminatedId !== null
        ? `${who(event.eliminatedId)} est jeté par-dessus bord.`
        : event.tie
          ? 'Égalité — le Gouverneur tranche.'
          : 'Personne n\'est éliminé.';
    default:
      return assertNever(event);
  }
}

/** Nom FR d'une phase. */
function phaseName(phase: Phase): string {
  switch (phase) {
    case 'DECOUVERTE':
      return 'Découverte';
    case 'NAVIGATION':
      return 'Navigation';
    case 'NUIT':
      return 'Nuit';
    case 'PLANCHE':
      return 'Planche';
    case 'TERMINE':
      return 'Terminée';
    default:
      return phase;
  }
}
