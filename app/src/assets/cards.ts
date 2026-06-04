// app/src/assets/cards.ts
//
// Registre des assets graphiques (cartes du jeu, optimisees en WebP par
// scripts/optimize-cards.sh). Metro exige des `require` STATIQUES, d'ou cette
// table explicite plutot qu'un chemin dynamique.

import type { ImageSourcePropType } from 'react-native';
import type { CharacterId, Faction } from '@oye/content';

/** Carte Personnage par id. Le Capitaine n'a pas d'illustration (verso en repli). */
const CHARACTER_CARDS: Partial<Record<CharacterId, ImageSourcePropType>> = {
  charmeur: require('../../assets/cards/personnages/charmeur.webp'),
  gouverneur: require('../../assets/cards/personnages/gouverneur.webp'),
  flibustier: require('../../assets/cards/personnages/flibustier.webp'),
  medecin: require('../../assets/cards/personnages/medecin.webp'),
  canonniere: require('../../assets/cards/personnages/canonniere.webp'),
  cuistot: require('../../assets/cards/personnages/cuistot.webp'),
  voleuse: require('../../assets/cards/personnages/voleuse.webp'),
  oracle: require('../../assets/cards/personnages/oracle.webp'),
  sorciere: require('../../assets/cards/personnages/sorciere.webp'),
  sirene: require('../../assets/cards/personnages/sirene.webp'),
  cache_sang: require('../../assets/cards/personnages/cache_sang.webp'),
  singe: require('../../assets/cards/personnages/singe.webp'),
  cartographe: require('../../assets/cards/personnages/cartographe.webp'),
  pirate_vengeur: require('../../assets/cards/personnages/pirate_vengeur.webp'),
  demoiselle: require('../../assets/cards/personnages/demoiselle.webp'),
  amiral: require('../../assets/cards/personnages/amiral.webp'),
  moine: require('../../assets/cards/personnages/moine.webp'),
  ange_gardien: require('../../assets/cards/personnages/ange_gardien.webp'),
  marchand: require('../../assets/cards/personnages/marchand.webp'),
  mendiante: require('../../assets/cards/personnages/mendiante.webp'),
  gardien_ancre: require('../../assets/cards/personnages/gardien_ancre.webp'),
  croque_mort: require('../../assets/cards/personnages/croque_mort.webp'),
  banquier: require('../../assets/cards/personnages/banquier.webp'),
  maitre_poudre: require('../../assets/cards/personnages/maitre_poudre.webp'),
  navigateur: require('../../assets/cards/personnages/navigateur.webp'),
  // capitaine : pas d'illustration source -> verso (CARD_BACK).
};

const FACTION_CARDS: Record<Faction, ImageSourcePropType> = {
  PIRATE: require('../../assets/cards/factions/PIRATE.webp'),
  NOBLE: require('../../assets/cards/factions/NOBLE.webp'),
  ECUME: require('../../assets/cards/factions/ECUME.webp'),
};

/** Dos de carte (carte face cachee). */
export const CARD_BACK: ImageSourcePropType = require('../../assets/cards/ui/back.webp');
/** Piece d'or (icone). */
export const COIN: ImageSourcePropType = require('../../assets/cards/ui/coin.webp');
/** Ancre (accent / pictogramme). */
export const ANCHOR: ImageSourcePropType = require('../../assets/cards/ui/anchor.webp');
/** Parchemin bannière (paysage) — pour le header / bandeaux. */
export const PARCH_BANNER: ImageSourcePropType = require('../../assets/cards/ui/parch_banner.webp');
/** Parchemin détouré (transparent) — pour panneaux / boutons. */
export const PARCH_PANEL: ImageSourcePropType = require('../../assets/cards/ui/parch_panel.webp');
/** Parchemin plateau — fond texture optionnel. */
export const PARCH_BG: ImageSourcePropType = require('../../assets/cards/ui/parch_bg.webp');

/** Image de la Carte Personnage `id`, ou le dos de carte si inconnue/absente (null = face cachee). */
export function characterCard(id: CharacterId | null | undefined): ImageSourcePropType {
  if (!id) return CARD_BACK;
  return CHARACTER_CARDS[id] ?? CARD_BACK;
}

/** Image de la Carte Faction `f`. */
export function factionCard(f: Faction): ImageSourcePropType {
  return FACTION_CARDS[f];
}
