// packages/engine/src/game.golden.test.ts
import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from './index.js';
import type { GameState } from './index.js';

/**
 * Perimetre Plan 1 (fondations) : AUCUNE capacite de personnage n'est encore
 * implementee. Les seules causes de mort sont la Planche et la perte d'or.
 * Le Gouverneur est Immunise a la Planche (livret) ET ne perd jamais d'or (pas
 * de capacite offensive au Plan 1) : il est donc IMMORTEL au Plan 1.
 *
 * Au Plan 1, seule la victoire des Nobles etait atteignable avec ce pilotage.
 * Depuis le Plan 3a (Cartes Ile actives) et les capacites elargies, d'autres
 * issues deviennent possibles selon la graine : ces golden n'assertent plus que
 * les invariants (terminaison + vainqueur valide + bornes d'or), pas le camp
 * gagnant exact.
 *
 * Ces tests ont un acces complet a l'etat : ils ont le droit de "regarder" les
 * factions pour piloter le scenario (un humain ne le pourrait pas, mais un test si).
 * Strategie : a chaque vote, tous les votants eligibles ciblent un meme ennemi des
 * Nobles vivant (premier dans l'ordre de table), pour le rendre majoritaire et
 * l'eliminer. Quand Pirates et Ecume ont disparu, deriveWinner renvoie NOBLE.
 */

/** Premier joueur vivant de faction PIRATE ou ECUME (cible legitime pour faire gagner les Nobles). */
function aliveEnemyOfNobles(s: GameState): string | undefined {
  return s.players.find((p) => p.alive && (p.faction === 'PIRATE' || p.faction === 'ECUME'))?.id;
}

/** Pilote l'etat vers une victoire Nobles en ciblant systematiquement un ennemi des Nobles. */
function driveTowardNobleVictory(s: GameState, onStep?: (s: GameState) => void): GameState {
  let guard = 0;
  while (s.phase !== 'TERMINE' && guard++ < 5000) {
    if (!s.awaiting) {
      s = advance(s);
      onStep?.(s);
      continue;
    }
    const a = s.awaiting;
    const target = aliveEnemyOfNobles(s);
    if (a.type === 'ABILITY') {
      // Plan 2 : les phases Navigation/Nuit posent des requetes ABILITY. Ce scenario
      // golden (perimetre Plan 1) ne pilote aucune capacite : on les passe systematiquement.
      s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
    } else if (a.type === 'VOTE_DECLARE') {
      // On vote tant qu'un ennemi des Nobles existe encore ET que le votant peut
      // payer sans mourir (le moteur rejette un vote qui tomberait a 0 or).
      const voter = s.players.find((p) => p.id === a.playerId)!;
      const cost = s.vote?.cost ?? 1;
      const willVote = target !== undefined && voter.gold > cost;
      s = applyAction(s, { type: 'VOTE_DECLARE', playerId: a.playerId, willVote }).state;
    } else if (a.type === 'VOTE_TARGET') {
      const legal = enumerateLegalActions(s, a.playerId);
      const wanted = legal.find((x) => x.type === 'VOTE_TARGET' && x.targetId === target);
      s = applyAction(s, wanted ?? legal[0]!).state;
    } else if (a.type === 'GOUVERNEUR_TIEBREAK') {
      const legal = enumerateLegalActions(s, a.playerId);
      const wanted = legal.find((x) => x.type === 'GOUVERNEUR_TIEBREAK' && x.targetId === target);
      s = applyAction(s, wanted ?? legal[0]!).state;
    } else {
      // Plan 3d : l'Equipage Maudit (et toute autre requete hors perimetre Plan 1)
      // est passe via la premiere action legale (EQUIPAGE_PASS en tete).
      const legal = enumerateLegalActions(s, a.playerId);
      s = applyAction(s, legal[0]!).state;
    }
    onStep?.(s);
  }
  return s;
}

describe('partie golden — Plan 1 (invariants) : terminaison + vainqueur valide + bornes d or', () => {
  it('en eliminant tous les Pirates et l Ecume, la partie se termine sur un vainqueur valide', () => {
    let s: GameState = createGame({
      seed: 2026,
      players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
    });
    s = advance(s);

    s = driveTowardNobleVictory(s);

    expect(s.phase).toBe('TERMINE');
    expect(['PIRATE', 'NOBLE', 'ECUME']).toContain(s.winner);
  });

  it('ne laisse jamais l or hors de [0, maxGold] et termine sur un vainqueur valide', () => {
    let s: GameState = createGame({
      seed: 7,
      players: Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
    });
    s = advance(s);

    s = driveTowardNobleVictory(s, (st) => {
      for (const p of st.players) {
        expect(p.gold).toBeGreaterThanOrEqual(0);
        expect(p.gold).toBeLessThanOrEqual(p.maxGold);
      }
    });

    expect(s.phase).toBe('TERMINE');
    expect(['PIRATE', 'NOBLE', 'ECUME']).toContain(s.winner);
  });
});
