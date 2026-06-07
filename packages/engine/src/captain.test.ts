// packages/engine/src/captain.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { GameState } from './types.js';

function newGame(n = 7, seed = 1): GameState {
  return createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
}

/** Prochain siege VIVANT a gauche (index decroissant), en miroir de startNextRound. */
function nextLeftAlive(s: GameState, from: number): number {
  const n = s.players.length;
  let seat = from;
  for (let k = 0; k < n; k++) {
    seat = (seat - 1 + n) % n;
    if (s.players[seat]!.alive) break;
  }
  return seat;
}

describe('Boussole / Capitaine du tour', () => {
  it('au tour 1, le Capitaine est le voisin de gauche du Gouverneur', () => {
    const s = newGame(7, 1);
    const n = s.players.length;
    const gov = s.players.findIndex((p) => p.character === 'gouverneur');
    expect(gov).toBeGreaterThanOrEqual(0);
    expect(s.captainSeat).toBe((gov - 1 + n) % n);
  });

  it('la Boussole passe d\'un cran a gauche (siege vivant) au tour suivant', () => {
    let s = newGame(7, 1);
    const cap1 = s.captainSeat!;
    s = advance(s);
    let guard = 0;
    while (s.round === 1 && s.winner === null && guard++ < 500) {
      if (!s.awaiting) { s = advance(s); continue; }
      const legal = enumerateLegalActions(s, s.awaiting.playerId);
      if (legal.length === 0) { s = advance(s); continue; }
      s = applyAction(s, legal[0]!).state;
    }
    if (s.winner !== null) return; // partie finie au 1er tour (rare) : non pertinent
    expect(s.round).toBe(2);
    expect(s.captainSeat).toBe(nextLeftAlive(s, cap1));
  });

  it('le Capitaine reste un siege vivant', () => {
    let s = newGame(9, 7);
    s = advance(s);
    let guard = 0;
    while (s.round < 3 && s.winner === null && guard++ < 1500) {
      if (!s.awaiting) { s = advance(s); continue; }
      const legal = enumerateLegalActions(s, s.awaiting.playerId);
      if (legal.length === 0) { s = advance(s); continue; }
      s = applyAction(s, legal[0]!).state;
    }
    if (s.captainSeat !== undefined) {
      expect(s.players[s.captainSeat]!.alive).toBe(true);
    }
  });
});
