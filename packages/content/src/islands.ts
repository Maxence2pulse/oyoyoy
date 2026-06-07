// packages/content/src/islands.ts
//
// Catalogue officiel des Cartes Île « Hoy, hoy, hoy ! » : 37 cartes classiques
// + 20 cartes « Trouvaille » (variante experte) = 57 cartes (livret).

export type IslandCategory = 'BENEFIQUE' | 'NEFASTE' | 'CHAOS' | 'STRUCTURE' | 'TROUVAILLE';

export interface IslandDef {
  id: string;
  /** Nom affiché (français, accentué). */
  name: string;
  category: IslandCategory;
}

/** Les 37 Cartes Île classiques (paquet de base). */
export const ISLANDS: IslandDef[] = [
  // ── Bénéfiques (10) ────────────────────────────────────────────────────────
  { id: 'caverne_doree', name: 'Caverne dorée', category: 'BENEFIQUE' },
  { id: 'ile_reconfort', name: 'Île du Réconfort', category: 'BENEFIQUE' },
  { id: 'coffre_tresor', name: 'Île au Trésor', category: 'BENEFIQUE' },
  { id: 'corne_abondance', name: "Corne d'abondance", category: 'BENEFIQUE' },
  { id: 'ile_opulence', name: "Île de l'opulence", category: 'BENEFIQUE' },
  { id: 'ma_tournee', name: "C'est ma tournée !", category: 'BENEFIQUE' },
  { id: 'revolte_flots', name: 'Révolte des Flots', category: 'BENEFIQUE' },
  { id: 'ile_revelations', name: 'Île des Révélations', category: 'BENEFIQUE' },
  { id: 'honneur_dames', name: 'Honneur aux dames', category: 'BENEFIQUE' },
  { id: 'ile_etrange', name: 'Île étrange', category: 'BENEFIQUE' },
  // ── Néfastes (12) ──────────────────────────────────────────────────────────
  { id: 'attaque_serpents', name: 'Attaque de serpents', category: 'NEFASTE' },
  { id: 'volcan', name: 'Volcan en éruption', category: 'NEFASTE' },
  { id: 'totem_cupidite', name: 'Totem de Cupidité', category: 'NEFASTE' },
  { id: 'crabe_geant', name: 'Crabe géant', category: 'NEFASTE' },
  { id: 'megalodon', name: 'Mégalodon', category: 'NEFASTE' },
  { id: 'mauvais_oeil', name: 'Île du mauvais œil', category: 'NEFASTE' },
  { id: 'tresor_maudit', name: 'Trésor maudit', category: 'NEFASTE' },
  { id: 'scorbut', name: 'Scorbut', category: 'NEFASTE' },
  { id: 'remedes_perimes', name: 'Breuvages frelatés', category: 'NEFASTE' },
  { id: 'oeil_pour_oeil', name: 'Œil pour œil', category: 'NEFASTE' },
  { id: 'tribut_planche', name: 'Tribut de la Planche', category: 'NEFASTE' },
  { id: 'ile_cannibales', name: 'Île des Cannibales', category: 'NEFASTE' },
  // ── Chaos / perturbation (10) ────────────────────────────────────────────────
  { id: 'ile_singe', name: 'Île du Singe', category: 'CHAOS' },
  { id: 'perroquet_farceur', name: 'Perroquet farceur', category: 'CHAOS' },
  { id: 'triangle_bermudes', name: 'Triangle des Bermudes', category: 'CHAOS' },
  { id: 'ouragan', name: 'Ouragan', category: 'CHAOS' },
  { id: 'pacte_maudit', name: 'Île du Pacte Maudit', category: 'CHAOS' },
  { id: 'echos_abysses', name: 'Échos des Marées', category: 'CHAOS' },
  { id: 'famine', name: 'Famine', category: 'CHAOS' },
  { id: 'nourriture_avariee', name: 'Nourriture avariée', category: 'CHAOS' },
  { id: 'mutinerie', name: 'Mutinerie', category: 'CHAOS' },
  { id: 'abordage', name: "À l'abordage !", category: 'CHAOS' },
  // ── Modifiant la structure du tour (5) ───────────────────────────────────────
  { id: 'ile_deserte', name: 'Île déserte', category: 'STRUCTURE' },
  { id: 'ile_repit', name: 'Île du Répit', category: 'STRUCTURE' },
  { id: 'vents_contraires', name: 'Vents contraires', category: 'STRUCTURE' },
  { id: 'nuit_noire', name: 'Nuit noire', category: 'STRUCTURE' },
  { id: 'kraken_affame', name: 'Le Kraken est affamé', category: 'STRUCTURE' },
];

/**
 * Les 20 Cartes « Trouvaille » (variante experte). Objets à usage unique, révélés
 * par leur détenteur dans des conditions précises ; ils ne s'appliquent pas comme
 * les Cartes Île classiques.
 */
export const TROUVAILLES: IslandDef[] = [
  { id: 'statuette_maudite', name: 'Statuette maudite', category: 'TROUVAILLE' },
  { id: 'babiole_immunite', name: "Babiole d'immunité", category: 'TROUVAILLE' },
  { id: 'trident_neptune', name: 'Trident de Neptune', category: 'TROUVAILLE' },
  { id: 'couronne_roi_mers', name: 'Couronne du Roi des Mers', category: 'TROUVAILLE' },
  { id: 'hamecon_dore', name: 'Hameçon doré', category: 'TROUVAILLE' },
  { id: 'idole_serpent', name: 'Idole du Serpent', category: 'TROUVAILLE' },
  { id: 'lanterne_spectrale', name: 'Lanterne spectrale', category: 'TROUVAILLE' },
  { id: 'miroir_corail', name: 'Miroir de corail', category: 'TROUVAILLE' },
  { id: 'conque_nacree', name: 'Conque nacrée', category: 'TROUVAILLE' },
  { id: 'pelle', name: 'Pelle', category: 'TROUVAILLE' },
  { id: 'talisman_protection', name: 'Talisman de Protection', category: 'TROUVAILLE' },
  { id: 'longue_vue', name: 'Longue-vue', category: 'TROUVAILLE' },
  { id: 'totem_guerison', name: 'Totem de Guérison', category: 'TROUVAILLE' },
  { id: 'sceau_kraken', name: 'Sceau du Kraken', category: 'TROUVAILLE' },
  { id: 'filet_pecheur', name: 'Filet de pêcheur', category: 'TROUVAILLE' },
  { id: 'etoile_mer', name: 'Étoile de mer', category: 'TROUVAILLE' },
  { id: 'sceptre_tempetes', name: 'Sceptre des Tempêtes', category: 'TROUVAILLE' },
  { id: 'amulette_transfert', name: 'Amulette de Transfert', category: 'TROUVAILLE' },
  { id: 'parchemin_sombre', name: 'Parchemin sombre', category: 'TROUVAILLE' },
  { id: 'marque_chasseur', name: 'Marque du chasseur', category: 'TROUVAILLE' },
];

/** Toutes les cartes (classiques + Trouvailles), pour les lookups par id. */
export const ALL_ISLANDS: IslandDef[] = [...ISLANDS, ...TROUVAILLES];

export function getIsland(id: string): IslandDef | undefined {
  return ALL_ISLANDS.find((i) => i.id === id);
}
