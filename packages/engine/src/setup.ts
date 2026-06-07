// packages/engine/src/setup.ts
import { factionCountsFor, charactersFor, type Faction } from '@oye/content';
import { createRng } from './rng.js';
import type { GameConfig, GameState, PlayerState } from './types.js';

const GOVERNOR_MAX_GOLD = 9;
const DEFAULT_MAX_GOLD = 7;

export function createGame(config: GameConfig): GameState {
  const n = config.players.length;
  const factionCounts = factionCountsFor(n); // jette si hors bornes
  const rng = createRng(config.seed);

  // 1. Distribuer les Personnages : melanger la liste attendue et l'assigner aux sieges.
  const characters = rng.shuffle(charactersFor(n));

  // 2. Construire le sac de Factions, en reservant un Noble pour le Gouverneur.
  const bag: Faction[] = [];
  for (let i = 0; i < factionCounts.PIRATE; i++) bag.push('PIRATE');
  for (let i = 0; i < factionCounts.NOBLE; i++) bag.push('NOBLE');
  for (let i = 0; i < factionCounts.ECUME; i++) bag.push('ECUME');

  const governorSeat = characters.indexOf('gouverneur');
  // Retirer un Noble du sac pour le donner au Gouverneur.
  bag.splice(bag.indexOf('NOBLE'), 1);
  const shuffledBag = rng.shuffle(bag);

  const players: PlayerState[] = config.players.map((p, seat) => {
    const character = characters[seat]!;
    const isGovernor = seat === governorSeat;
    const faction: Faction = isGovernor ? 'NOBLE' : shuffledBag.pop()!;
    const maxGold = character === 'gouverneur' ? GOVERNOR_MAX_GOLD : DEFAULT_MAX_GOLD;
    return {
      id: p.id,
      name: p.name,
      isBot: p.isBot ?? false,
      faction,
      character,
      gold: maxGold,
      maxGold,
      alive: true,
    };
  });

  // Boussole : le joueur a gauche du Gouverneur est le Capitaine du 1er tour.
  const captainSeat = (governorSeat - 1 + n) % n;

  return {
    players,
    phase: 'DECOUVERTE',
    round: 1,
    captainSeat,
    awaiting: null,
    currentIsland: null,
    vote: null,
    winner: null,
    rngSeed: config.seed,
    log: [{ type: 'GAME_CREATED', round: 1 }],
  };
}
