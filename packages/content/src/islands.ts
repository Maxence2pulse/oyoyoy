// packages/content/src/islands.ts
export type IslandCategory = 'BENEFIQUE' | 'NEFASTE' | 'CHAOS' | 'STRUCTURE';

export interface IslandDef {
  id: string;
  name: string;
  category: IslandCategory;
}

/** Les 29 effets distincts du livret. Effets implementes au Plan 3. */
export const ISLANDS: IslandDef[] = [
  // Benefiques (7)
  { id: 'caverne_doree', name: 'Caverne doree', category: 'BENEFIQUE' },
  { id: 'ile_reconfort', name: 'Ile du Reconfort', category: 'BENEFIQUE' },
  { id: 'coffre_tresor', name: 'Coffre au tresor', category: 'BENEFIQUE' },
  { id: 'corne_abondance', name: "Corne d'abondance", category: 'BENEFIQUE' },
  { id: 'ile_opulence', name: "Ile de l'opulence", category: 'BENEFIQUE' },
  { id: 'ma_tournee', name: "C'est ma tournee !", category: 'BENEFIQUE' },
  { id: 'revolte_flots', name: 'Revolte des Flots', category: 'BENEFIQUE' },
  // Nefastes (10)
  { id: 'attaque_serpents', name: 'Attaque de serpents', category: 'NEFASTE' },
  { id: 'volcan', name: 'Volcan en eruption', category: 'NEFASTE' },
  { id: 'totem_cupidite', name: 'Totem de Cupidite', category: 'NEFASTE' },
  { id: 'crabe_geant', name: 'Crabe geant', category: 'NEFASTE' },
  { id: 'mauvais_oeil', name: 'Ile du mauvais oeil', category: 'NEFASTE' },
  { id: 'tresor_maudit', name: 'Tresor maudit', category: 'NEFASTE' },
  { id: 'scorbut', name: 'Scorbut', category: 'NEFASTE' },
  { id: 'remedes_perimes', name: 'Remedes perimes', category: 'NEFASTE' },
  { id: 'tribut_planche', name: 'Tribut de la Planche', category: 'NEFASTE' },
  { id: 'oeil_pour_oeil', name: 'Oeil pour oeil', category: 'NEFASTE' },
  // Chaos / perturbation (7)
  { id: 'ile_singe', name: 'Ile du Singe', category: 'CHAOS' },
  { id: 'perroquet_farceur', name: 'Perroquet farceur', category: 'CHAOS' },
  { id: 'triangle_bermudes', name: 'Triangle des Bermudes', category: 'CHAOS' },
  { id: 'ile_revelations', name: 'Ile des Revelations', category: 'CHAOS' },
  { id: 'ile_cannibales', name: 'Ile des Cannibales', category: 'CHAOS' },
  { id: 'pacte_maudit', name: 'Ile du Pacte Maudit', category: 'CHAOS' },
  { id: 'nuit_noire', name: 'Nuit noire', category: 'CHAOS' },
  // Structure (5)
  { id: 'ile_deserte', name: 'Ile deserte', category: 'STRUCTURE' },
  { id: 'ile_repit', name: 'Ile du Repit', category: 'STRUCTURE' },
  { id: 'vents_contraires', name: 'Vents contraires', category: 'STRUCTURE' },
  { id: 'echos_abysses', name: 'Echos des Abysses', category: 'STRUCTURE' },
  { id: 'kraken_affame', name: 'Le Kraken est affame', category: 'STRUCTURE' },
];
