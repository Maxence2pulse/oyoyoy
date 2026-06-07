// app/src/assets/cards.ts
//
// Registre des assets graphiques (cartes du jeu, optimisees en WebP par
// scripts/optimize-cards.sh). Metro exige des `require` STATIQUES, d'ou cette
// table explicite plutot qu'un chemin dynamique.

import type { ImageSourcePropType } from 'react-native';
import type { CharacterId, Faction } from '@oye/content';

/** Carte Personnage par id — les 28 Personnages du roster « Hoy » ont une illustration. */
const CHARACTER_CARDS: Record<CharacterId, ImageSourcePropType> = {
  // Actifs Jour
  charmeur: require('../../assets/cards/personnages/charmeur.webp'),
  gouverneur: require('../../assets/cards/personnages/gouverneur.webp'),
  medecin: require('../../assets/cards/personnages/medecin.webp'),
  flibustier: require('../../assets/cards/personnages/flibustier.webp'),
  canonniere: require('../../assets/cards/personnages/canonniere.webp'),
  cuistot: require('../../assets/cards/personnages/cuistot.webp'),
  voleuse: require('../../assets/cards/personnages/voleuse.webp'),
  singe: require('../../assets/cards/personnages/singe.webp'),
  // Actifs Nuit
  oracle: require('../../assets/cards/personnages/oracle.webp'),
  sirene: require('../../assets/cards/personnages/sirene.webp'),
  cache_sang: require('../../assets/cards/personnages/cache_sang.webp'),
  sorciere: require('../../assets/cards/personnages/sorciere.webp'),
  // Passifs
  gardien_ancre: require('../../assets/cards/personnages/gardien_ancre.webp'),
  demoiselle: require('../../assets/cards/personnages/demoiselle.webp'),
  banquier: require('../../assets/cards/personnages/banquier.webp'),
  ange_abysses: require('../../assets/cards/personnages/ange_abysses.webp'),
  croque_mort: require('../../assets/cards/personnages/croque_mort.webp'),
  cartographe: require('../../assets/cards/personnages/cartographe.webp'),
  amiral: require('../../assets/cards/personnages/amiral.webp'),
  vengeur: require('../../assets/cards/personnages/vengeur.webp'),
  maitre_poudre: require('../../assets/cards/personnages/maitre_poudre.webp'),
  moine: require('../../assets/cards/personnages/moine.webp'),
  assassin_brumes: require('../../assets/cards/personnages/assassin_brumes.webp'),
  marionnettiste: require('../../assets/cards/personnages/marionnettiste.webp'),
  navigateur: require('../../assets/cards/personnages/navigateur.webp'),
  pecheur: require('../../assets/cards/personnages/pecheur.webp'),
  somnambule: require('../../assets/cards/personnages/somnambule.webp'),
  mendiante: require('../../assets/cards/personnages/mendiante.webp'),
};

const FACTION_CARDS: Record<Faction, ImageSourcePropType> = {
  PIRATE: require('../../assets/cards/factions/PIRATE.webp'),
  NOBLE: require('../../assets/cards/factions/NOBLE.webp'),
  ECUME: require('../../assets/cards/factions/ECUME.webp'),
};

/** Illustrations des 37 Cartes Île classiques (par id). */
const ISLAND_CARDS: Record<string, ImageSourcePropType> = {
  caverne_doree: require('../../assets/cards/iles/caverne_doree.webp'),
  ile_reconfort: require('../../assets/cards/iles/ile_reconfort.webp'),
  coffre_tresor: require('../../assets/cards/iles/coffre_tresor.webp'),
  corne_abondance: require('../../assets/cards/iles/corne_abondance.webp'),
  ile_opulence: require('../../assets/cards/iles/ile_opulence.webp'),
  ma_tournee: require('../../assets/cards/iles/ma_tournee.webp'),
  revolte_flots: require('../../assets/cards/iles/revolte_flots.webp'),
  ile_revelations: require('../../assets/cards/iles/ile_revelations.webp'),
  honneur_dames: require('../../assets/cards/iles/honneur_dames.webp'),
  ile_etrange: require('../../assets/cards/iles/ile_etrange.webp'),
  attaque_serpents: require('../../assets/cards/iles/attaque_serpents.webp'),
  volcan: require('../../assets/cards/iles/volcan.webp'),
  totem_cupidite: require('../../assets/cards/iles/totem_cupidite.webp'),
  crabe_geant: require('../../assets/cards/iles/crabe_geant.webp'),
  megalodon: require('../../assets/cards/iles/megalodon.webp'),
  mauvais_oeil: require('../../assets/cards/iles/mauvais_oeil.webp'),
  tresor_maudit: require('../../assets/cards/iles/tresor_maudit.webp'),
  scorbut: require('../../assets/cards/iles/scorbut.webp'),
  remedes_perimes: require('../../assets/cards/iles/remedes_perimes.webp'),
  oeil_pour_oeil: require('../../assets/cards/iles/oeil_pour_oeil.webp'),
  tribut_planche: require('../../assets/cards/iles/tribut_planche.webp'),
  ile_cannibales: require('../../assets/cards/iles/ile_cannibales.webp'),
  ile_singe: require('../../assets/cards/iles/ile_singe.webp'),
  perroquet_farceur: require('../../assets/cards/iles/perroquet_farceur.webp'),
  triangle_bermudes: require('../../assets/cards/iles/triangle_bermudes.webp'),
  ouragan: require('../../assets/cards/iles/ouragan.webp'),
  pacte_maudit: require('../../assets/cards/iles/pacte_maudit.webp'),
  echos_abysses: require('../../assets/cards/iles/echos_abysses.webp'),
  famine: require('../../assets/cards/iles/famine.webp'),
  nourriture_avariee: require('../../assets/cards/iles/nourriture_avariee.webp'),
  mutinerie: require('../../assets/cards/iles/mutinerie.webp'),
  abordage: require('../../assets/cards/iles/abordage.webp'),
  ile_deserte: require('../../assets/cards/iles/ile_deserte.webp'),
  ile_repit: require('../../assets/cards/iles/ile_repit.webp'),
  vents_contraires: require('../../assets/cards/iles/vents_contraires.webp'),
  nuit_noire: require('../../assets/cards/iles/nuit_noire.webp'),
  kraken_affame: require('../../assets/cards/iles/kraken_affame.webp'),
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

/** Illustration de la Carte Île `id`, ou null si inconnue (ex. Trouvaille, non incluse). */
export function islandCard(id: string | null | undefined): ImageSourcePropType | null {
  if (!id) return null;
  return ISLAND_CARDS[id] ?? null;
}

/** Image de la Carte Faction `f`. */
export function factionCard(f: Faction): ImageSourcePropType {
  return FACTION_CARDS[f];
}
