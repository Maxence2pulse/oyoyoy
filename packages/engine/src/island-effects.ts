// packages/engine/src/island-effects.ts
import type { GameState, GameEvent, PlayerState } from './types.js';
import { changeGold } from './gold.js';
import { createRng, roundSeed } from './rng.js';
import { neighbors } from './board.js';

export const CHAOS_SALT = 9151;

export type IslandEffect = (s: GameState, events: GameEvent[]) => void;

const noop: IslandEffect = () => {};

const alivePlayers = (s: GameState): PlayerState[] => s.players.filter((p) => p.alive);

/** Un handler par islandId. Rempli au fil des taches ; no-op par defaut. */
export const ISLAND_EFFECTS: Record<string, IslandEffect> = {
  // Benefiques
  caverne_doree: (s, ev) => {
    const alive = alivePlayers(s);
    if (alive.length === 0) return;
    const min = Math.min(...alive.map((p) => p.gold));
    const poorest = alive.filter((p) => p.gold === min);
    if (poorest.length === 1) changeGold(s, poorest[0]!, +3, ev, 'GAIN');
  },
  ile_reconfort: (s, ev) => { for (const p of alivePlayers(s)) if (p.gold <= 3) changeGold(s, p, +1, ev, 'GAIN'); },
  coffre_tresor: (s, ev) => { for (const p of alivePlayers(s)) changeGold(s, p, +1, ev, 'GAIN'); },
  corne_abondance: (s) => { s.islandMods!.goldGainBonus += 1; },
  ile_opulence: (s) => { s.islandMods!.goldGainMultiplier *= 2; },
  ma_tournee: (s) => { s.islandMods!.voteCostOverride = 0; },
  revolte_flots: (s, ev) => {
    const gov = s.players.find((p) => p.character === 'gouverneur' && p.alive);
    if (!gov) return;
    const others = alivePlayers(s).filter((p) => p.id !== gov.id);
    if (others.length > 0 && others.every((p) => gov.gold > p.gold)) {
      for (const p of others) changeGold(s, p, +1, ev, 'GAIN');
      changeGold(s, gov, -1, ev, 'LOSS');
    }
  },
  // Nefastes
  attaque_serpents: (s, ev) => { for (const p of alivePlayers(s)) changeGold(s, p, -1, ev, 'LOSS'); },
  volcan: (s, ev) => { for (const p of alivePlayers(s)) changeGold(s, p, -2, ev, 'LOSS'); },
  totem_cupidite: (s, ev) => { for (const p of alivePlayers(s)) if (p.gold >= 6) changeGold(s, p, -1, ev, 'LOSS'); },
  crabe_geant: (s, ev) => {
    const alive = alivePlayers(s);
    if (alive.length === 0) return;
    const max = Math.max(...alive.map((p) => p.gold));
    for (const p of alive) if (p.gold === max) changeGold(s, p, -2, ev, 'LOSS');
  },
  mauvais_oeil: (s) => { s.islandMods!.extraLossPerLoss += 1; },
  tresor_maudit: (s) => { s.islandMods!.noGoldGain = true; },
  scorbut: (s) => { s.islandMods!.scorbutThreshold = 3; },
  remedes_perimes: (s) => { s.islandMods!.medecinCap = 1; },
  tribut_planche: (s) => { s.islandMods!.voteCostOverride = 2; },
  oeil_pour_oeil: (s) => { s.islandMods!.retaliateOnLoss = true; },
  // Chaos
  perroquet_farceur: (s, ev) => {
    // Chaque vivant hors Gouverneur prend la carte du suivant dans l'ordre de table (rotation deterministe).
    const ordered = s.players.filter((p) => p.alive && p.character !== 'gouverneur');
    if (ordered.length < 2) return;
    const original = ordered.map((p) => p.character);
    for (let i = 0; i < ordered.length; i++) {
      const giver = ordered[i]!;
      const receiver = ordered[(i + 1) % ordered.length]!;
      receiver.character = original[i]!;
      ev.push({ type: 'PERSONA_GIVEN', fromId: giver.id, toId: receiver.id });
    }
  },
  triangle_bermudes: (s, ev) => {
    const movers = s.players.filter((p) => p.alive && p.character !== 'gouverneur');
    if (movers.length < 2) return;
    const rng = createRng(roundSeed(s.rngSeed, s.round, CHAOS_SALT));
    const shuffled = rng.shuffle(movers.map((p) => p.character));
    movers.forEach((p, i) => { p.character = shuffled[i]!; });
    ev.push({ type: 'PERSONAS_SHUFFLED' });
  },
  ile_singe: (s) => { s.islandMods!.singeCanSwapGold = true; },
  ile_revelations: (s, ev) => {
    for (const p of s.players.filter((q) => q.alive)) {
      const [left] = neighbors(s, p.id);
      const about = s.players.find((q) => q.id === left)!;
      ev.push({ type: 'PERSONA_PEEKED', playerId: p.id, aboutId: about.id, character: about.character });
    }
  },
  ile_cannibales: (s) => {
    const candidate = s.players.find((p) => p.alive && p.character !== 'gouverneur');
    if (!candidate) return;
    s.islandMods!.sacrificedId = candidate.id;
    candidate.cannotVote = true;
    candidate.asleep = true;
  },
  pacte_maudit: (s) => { s.islandMods!.abilityGoldCost = 1; },
  // Nuit noire : cosmetique (l'app gere la confidentialite) -> pas d'effet mecanique.
  nuit_noire: noop,
  // Structure
  ile_deserte: noop,
  ile_repit: (s) => { s.islandMods!.skipPlanche = true; },
  vents_contraires: (s) => { s.islandMods!.skipNavigation = true; },
  // Echos des Abysses : drapeau seulement ce plan ; la 2e activation effective de
  // la Sirene est reportee (revision du scan d'appel — note Plan 3b/ulterieur).
  echos_abysses: (s) => { s.islandMods!.sireneTwice = true; },
  kraken_affame: (s) => { s.islandMods!.doublePlanche = true; },
};

export function applyIslandEffect(s: GameState, islandId: string, events: GameEvent[]): void {
  const effect = ISLAND_EFFECTS[islandId];
  if (effect) {
    s._applyingIsland = true;
    try { effect(s, events); } finally { s._applyingIsland = false; }
    events.push({ type: 'ISLAND_EFFECT_APPLIED', islandId });
  }
}
