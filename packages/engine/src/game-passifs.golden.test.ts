// packages/engine/src/game-passifs.golden.test.ts
import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from './index.js';
import type { GameState } from './index.js';

/**
 * Golden d'integration — parties 14 joueurs AVEC passifs reactifs presents.
 *
 * A 14 joueurs, `charactersFor(14)` ajoute les 2 premiers passifs de
 * PASSIVE_PRIORITY ('cartographe', 'pirate_vengeur') aux 12 actifs : la
 * distribution contient donc le Pirate Vengeur (passif reactif implemente).
 * Le Cartographe est un passif Plan-3c sans declencheur : jamais offert.
 *
 * Strategie de pilotage : a chaque `awaiting`, prendre LA PREMIERE action
 * legale (`enumerateLegalActions(...)[0]`) et l'appliquer. C'est volontairement
 * naif : cela exerce les offres passives (STRIKE/ABSORB/SKIP selon le premier
 * coup propose) et stresse le drainage/cascade de la file d'interruptions.
 * Quand aucune action n'est attendue (`awaiting === null`) mais que la partie
 * n'est pas terminee, on appelle `advance` pour franchir la frontiere de phase
 * (cf. golden voisins) ; faute de quoi la boucle stagnerait sans jouer la partie.
 *
 * Invariants verifies en fin de boucle :
 *  - l'or de chaque joueur reste dans [0, maxGold] ;
 *  - hors point d'attente PASSIVE, `pendingInterrupts` est entierement draine ;
 *  - le Gouverneur n'est jamais mort par PLANCHE (immunite a la Planche).
 *
 * Borne anti-boucle : 2000 etapes. Ne pas converger = drapeau rouge (boucle
 * d'interruptions potentielle) plutot qu'un test a forcer vert.
 */

/** Cree N joueurs au style des golden existants. */
function makePlayers(n: number): Array<{ id: string; name: string }> {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` }));
}

describe('golden passifs reactifs', () => {
  for (const seed of [1, 7, 42, 99, 2024]) {
    it(`partie 14 joueurs converge et respecte les invariants (seed ${seed})`, () => {
      let state: GameState = advance(createGame({ players: makePlayers(14), seed }));

      let i = 0;
      for (; i < 2000 && !state.winner; i++) {
        if (!state.awaiting) {
          // Frontiere de phase : avancer. Detecter un vrai sur-place (advance
          // n'a ni avance la phase/le tour ni pose d'awaiting ni termine).
          const next = advance(state);
          const stalled =
            !next.winner &&
            !next.awaiting &&
            next.phase === state.phase &&
            next.round === state.round &&
            next.phase !== 'TERMINE';
          expect(stalled, `seed=${seed} i=${i} : advance ne progresse pas (sur-place)`).toBe(false);
          state = next;
          continue;
        }
        const pid = state.awaiting.playerId;
        const legal = enumerateLegalActions(state, pid);
        expect(legal.length, `seed=${seed} i=${i} aucune action legale pour ${pid}`).toBeGreaterThan(0);
        state = applyAction(state, legal[0]!).state;

        // Invariant d'or a chaque etape.
        for (const p of state.players) {
          expect(p.gold, `seed=${seed} i=${i} joueur=${p.id} or=${p.gold}`).toBeGreaterThanOrEqual(0);
          expect(p.gold, `seed=${seed} i=${i} joueur=${p.id} or=${p.gold}`).toBeLessThanOrEqual(p.maxGold);
        }
      }

      // La partie doit avoir converge dans la borne (pas de boucle d'interruptions).
      expect(i, `seed=${seed} : partie non convergee en 2000 etapes (boucle ?)`).toBeLessThan(2000);

      // Invariant d'or final.
      for (const p of state.players) {
        expect(p.gold).toBeGreaterThanOrEqual(0);
        expect(p.gold).toBeLessThanOrEqual(p.maxGold);
      }

      // Hors attente PASSIVE, la file d'interruptions doit etre entierement drainee.
      if (state.awaiting?.type !== 'PASSIVE') {
        expect(state.pendingInterrupts?.length ?? 0, `seed=${seed} : interruptions non drainees`).toBe(0);
      }

      // Le Gouverneur n'est jamais mort par Planche (immunite).
      const gov = state.players.find((p) => p.character === 'gouverneur');
      const diedByPlanche = state.log.some(
        (e) => e.type === 'PLAYER_DIED' && e.cause === 'PLANCHE' && e.playerId === gov?.id,
      );
      expect(diedByPlanche, `seed=${seed} : Gouverneur mort par Planche`).toBe(false);
    });
  }
});
