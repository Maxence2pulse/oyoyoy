// packages/engine/src/game-islands.golden.test.ts
import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from './index.js';
import type { GameState, Action } from './index.js';

/**
 * Golden — parties 12 joueurs avec Cartes Île actives.
 *
 * Stratégie :
 *  - ABILITY : utiliser les capacités de gain (Médecin, Cuistot) pour maintenir
 *    l'économie d'or face aux effets des îles ; sinon skip.
 *    Les capacités offensives/passives complexes (Flibustier, Charmeur, Canonnière,
 *    Voleuse, Oracle, Singe, Sorcière, Sirène, Cache-Sang, Gouverneur DRAIN) sont
 *    skippées pour éviter d'assécher l'économie ou de déclencher des boucles.
 *    Le Gouverneur utilise GAIN (+1) quand disponible.
 *  - VOTE_DECLARE : voter si un ennemi des Nobles (PIRATE ou ECUME) existe et qu'on
 *    peut payer le coût courant du vote.
 *  - VOTE_TARGET : viser le premier ennemi des Nobles vivant ; fallback legal[0].
 *  - GOUVERNEUR_TIEBREAK : premier coup légal.
 *
 * Assertions :
 *  - La partie termine (phase === 'TERMINE') en < 40 000 itérations.
 *  - Le vainqueur est l'une des trois factions valides.
 *  - L'or de chaque joueur reste dans [0, maxGold] à chaque étape.
 */
describe('golden — parties avec Cartes Ile', () => {
  it('plusieurs graines : terminaison + invariants d or', () => {
    for (const seed of [1, 7, 42, 99, 2026]) {
      let s: GameState = createGame({
        seed,
        players: Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
      });
      s = advance(s);
      let guard = 0;

      while (s.phase !== 'TERMINE' && guard++ < 40000) {
        if (!s.awaiting) {
          s = advance(s);
          continue;
        }

        const a = s.awaiting;
        const legal = enumerateLegalActions(s, a.playerId);
        let choice: Action;

        if (a.type === 'ABILITY') {
          // Capacités de gain : Médecin (soigne) et Cuistot (distribue) maintiennent l'économie.
          // Gouverneur GAIN : +1 pour le gouverneur sans risquer de tuer un ennemi.
          // Tout le reste (offensif, swap, bewitch, etc.) : skip pour garder la partie stable.
          const gainAction = legal.find(
            (x) =>
              x.type === 'MEDECIN_HEAL' ||
              x.type === 'CUISTOT_DISTRIBUTE' ||
              (x.type === 'GOUVERNEUR_ACTION' && x.card === 'OFFRIR'),
          );
          choice = gainAction ?? legal.find((x) => x.type === 'ABILITY_SKIP')!;
        } else if (a.type === 'VOTE_DECLARE') {
          const enemy = s.players.find((p) => p.alive && (p.faction === 'PIRATE' || p.faction === 'ECUME'));
          const voteCost = s.vote?.cost ?? 1;
          const voter = s.players.find((p) => p.id === a.playerId)!;
          // Voter uniquement si on peut payer le coût sans mourir (gold > cost)
          // et qu'un ennemi des Nobles existe encore.
          choice = {
            type: 'VOTE_DECLARE',
            playerId: a.playerId,
            willVote: enemy !== undefined && voter.gold > voteCost,
          };
        } else {
          // VOTE_TARGET ou GOUVERNEUR_TIEBREAK : viser un ennemi des Nobles si possible.
          const enemy = s.players.find((p) => p.alive && (p.faction === 'PIRATE' || p.faction === 'ECUME'));
          const wanted =
            a.type === 'VOTE_TARGET'
              ? legal.find((x) => x.type === 'VOTE_TARGET' && x.targetId === enemy?.id)
              : legal.find((x) => x.type === 'GOUVERNEUR_TIEBREAK' && x.targetId === enemy?.id);
          choice = wanted ?? legal[0]!;
        }

        s = applyAction(s, choice).state;

        // Invariant d'or : toujours dans [0, maxGold]
        for (const p of s.players) {
          expect(p.gold, `seed=${seed} guard=${guard} joueur=${p.id} or=${p.gold}`).toBeGreaterThanOrEqual(0);
          expect(p.gold, `seed=${seed} guard=${guard} joueur=${p.id} or=${p.gold}`).toBeLessThanOrEqual(p.maxGold);
        }
      }

      expect(s.phase, `seed=${seed} : la partie doit terminer`).toBe('TERMINE');
      expect(['PIRATE', 'NOBLE', 'ECUME'], `seed=${seed} : vainqueur invalide`).toContain(s.winner);
    }
  });
});
