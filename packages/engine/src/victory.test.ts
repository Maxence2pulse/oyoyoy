// packages/engine/src/victory.test.ts
import { describe, it, expect } from 'vitest';
import { deriveWinner } from './victory.js';
import type { PlayerState } from './types.js';
import type { Faction, CharacterId } from '@oye/content';

function P(id: string, faction: Faction, character: CharacterId, alive: boolean): PlayerState {
  return { id, name: id, isBot: false, faction, character, gold: alive ? 5 : 0, maxGold: 7, alive };
}

describe('deriveWinner', () => {
  it('Pirates gagnent si le Gouverneur est mort et un Pirate vit', () => {
    const players = [
      P('a', 'NOBLE', 'gouverneur', false),
      P('b', 'PIRATE', 'flibustier', true),
      P('c', 'NOBLE', 'medecin', true),
      P('d', 'ECUME', 'sirene', true),
    ];
    expect(deriveWinner(players)).toBe('PIRATE');
  });

  it('Pirates ne gagnent pas si le Gouverneur est mort mais aucun Pirate ne vit', () => {
    const players = [
      P('a', 'NOBLE', 'gouverneur', false),
      P('b', 'PIRATE', 'flibustier', false),
      P('c', 'ECUME', 'sirene', true),
    ];
    // Gouverneur mort + plus aucun Pirate => ce n'est pas une victoire Pirate.
    // L'Ecume survit avec un Noble encore en vie ? ici pas de Noble vivant non plus...
    // Ecume derniers survivants => ECUME
    expect(deriveWinner(players)).toBe('ECUME');
  });

  it('Nobles gagnent si tous Pirates et toute l Ecume sont morts', () => {
    const players = [
      P('a', 'NOBLE', 'gouverneur', true),
      P('b', 'PIRATE', 'flibustier', false),
      P('c', 'ECUME', 'sirene', false),
      P('d', 'NOBLE', 'medecin', true),
    ];
    expect(deriveWinner(players)).toBe('NOBLE');
  });

  it('Ecume gagne si ce sont les derniers survivants', () => {
    const players = [
      P('a', 'NOBLE', 'gouverneur', false),
      P('b', 'PIRATE', 'flibustier', false),
      P('c', 'ECUME', 'sirene', true),
      P('d', 'ECUME', 'cache_sang', true),
    ];
    expect(deriveWinner(players)).toBe('ECUME');
  });

  it('renvoie null si la partie continue', () => {
    const players = [
      P('a', 'NOBLE', 'gouverneur', true),
      P('b', 'PIRATE', 'flibustier', true),
      P('c', 'ECUME', 'sirene', true),
    ];
    expect(deriveWinner(players)).toBeNull();
  });
});
