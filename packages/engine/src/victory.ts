// packages/engine/src/victory.ts
import type { Faction } from '@oye/content';
import type { PlayerState } from './types.js';

/**
 * Determine le vainqueur selon les conditions du livret, ou null si la partie continue.
 * Ordre d'evaluation : Nobles (elimination totale adverse), puis Ecume (derniers survivants),
 * puis Pirates (Gouverneur mort + 1 Pirate vivant).
 * Les conditions etant mutuellement exclusives, l'ordre n'affecte pas le resultat.
 */
export function deriveWinner(players: PlayerState[]): Faction | null {
  const alive = players.filter((p) => p.alive);
  const aliveBy = (f: Faction) => alive.filter((p) => p.faction === f).length;
  const governor = players.find((p) => p.character === 'gouverneur');
  const governorDead = governor ? !governor.alive : true;

  // Nobles : plus aucun Pirate ni Ecume en vie.
  if (aliveBy('PIRATE') === 0 && aliveBy('ECUME') === 0 && aliveBy('NOBLE') > 0) {
    return 'NOBLE';
  }

  // Ecume : derniers survivants (uniquement de l'Ecume en vie).
  if (alive.length > 0 && aliveBy('ECUME') === alive.length) {
    return 'ECUME';
  }

  // Pirates : Gouverneur mort + au moins un Pirate vivant.
  if (governorDead && aliveBy('PIRATE') > 0) {
    return 'PIRATE';
  }

  return null;
}
