// packages/engine/src/island-effects.ts
import type { GameState, GameEvent } from './types.js';

export type IslandEffect = (s: GameState, events: GameEvent[]) => void;

const noop: IslandEffect = () => {};

/** Un handler par islandId. Rempli au fil des taches ; no-op par defaut. */
export const ISLAND_EFFECTS: Record<string, IslandEffect> = {
  // Benefiques
  caverne_doree: noop, ile_reconfort: noop, coffre_tresor: noop, corne_abondance: noop,
  ile_opulence: noop, ma_tournee: noop, revolte_flots: noop,
  // Nefastes
  attaque_serpents: noop, volcan: noop, totem_cupidite: noop, crabe_geant: noop,
  mauvais_oeil: noop, tresor_maudit: noop, scorbut: noop, remedes_perimes: noop,
  tribut_planche: noop, oeil_pour_oeil: noop,
  // Chaos
  ile_singe: noop, perroquet_farceur: noop, triangle_bermudes: noop, ile_revelations: noop,
  ile_cannibales: noop, pacte_maudit: noop, nuit_noire: noop,
  // Structure
  ile_deserte: noop, ile_repit: noop, vents_contraires: noop, echos_abysses: noop, kraken_affame: noop,
};

export function applyIslandEffect(s: GameState, islandId: string, events: GameEvent[]): void {
  const effect = ISLAND_EFFECTS[islandId];
  if (effect) {
    effect(s, events);
    events.push({ type: 'ISLAND_EFFECT_APPLIED', islandId });
  }
}
