// packages/engine/src/phases.ts
import { ISLANDS } from '@oye/content';
import { createRng } from './rng.js';
import { deriveWinner } from './victory.js';
import { openVote, isVoteResolved } from './voting.js';
import type { GameState, GameEvent } from './types.js';

/**
 * Fait progresser l'etat jusqu'au prochain point d'attente d'action (awaiting != null),
 * une fin de partie (phase TERMINE), ou le debut d'un nouveau tour pret a etre traverse.
 * Idempotent vis-a-vis des actions : ne consomme jamais d'action joueur, il les attend.
 */
export function advance(state: GameState): GameState {
  const s = clone(state);

  // Boucle jusqu'a un point d'attente ou la fin.
  // Garde-fou anti-boucle infinie.
  for (let guard = 0; guard < 1000; guard++) {
    if (s.phase === 'TERMINE' || s.awaiting) return s;

    const winner = deriveWinner(s.players);
    if (winner) {
      s.winner = winner;
      s.phase = 'TERMINE';
      s.log.push({ type: 'GAME_OVER', winner });
      return s;
    }

    switch (s.phase) {
      case 'DECOUVERTE': {
        // L'ile a deja pu etre tiree a l'ouverture du tour (startNextRound).
        if (s.currentIsland === null) drawIsland(s);
        enter(s, 'NAVIGATION');
        break;
      }
      case 'NAVIGATION': {
        // Plan 1 : aucune capacite de jour. Traversee immediate.
        enter(s, 'NUIT');
        break;
      }
      case 'NUIT': {
        // Plan 1 : aucune capacite de nuit. Traversee immediate.
        if (s.round === 1) {
          // Tour 1 : pas de Phase Planche -> tour suivant.
          startNextRound(s);
          return s; // un nouveau tour est un point d'arret (ile tiree, awaiting null)
        } else {
          enter(s, 'PLANCHE');
        }
        break;
      }
      case 'PLANCHE': {
        if (!s.vote) {
          openVote(s); // pose awaiting = VOTE_DECLARE du premier votant potentiel
          return s;
        }
        if (isVoteResolved(s)) {
          startNextRound(s);
          return s; // un nouveau tour est un point d'arret (ile tiree, awaiting null)
        } else {
          return s; // en attente d'actions de vote
        }
      }
    }
  }
  return s;
}

function enter(s: GameState, phase: GameState['phase']): void {
  s.phase = phase;
  s.log.push({ type: 'PHASE_ENTERED', phase, round: s.round });
}

function startNextRound(s: GameState): void {
  s.round += 1;
  s.currentIsland = null;
  s.vote = null;
  s._declined = [];
  s._planche_done = false;
  s._planche_tie = undefined;
  enter(s, 'DECOUVERTE');
  // Le nouveau tour tire immediatement sa Carte Ile.
  drawIsland(s);
}

function drawIsland(s: GameState): void {
  const rng = createRng(s.rngSeed + s.round * 1000);
  const idx = rng.int(ISLANDS.length);
  const island = ISLANDS[idx]!;
  s.currentIsland = island.id;
  s.log.push({ type: 'ISLAND_DRAWN', islandId: island.id });
}

function clone(state: GameState): GameState {
  return structuredClone(state);
}

export type { GameEvent };
