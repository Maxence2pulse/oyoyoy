// packages/engine/src/game-passifs.golden.test.ts
import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from './index.js';
import type { GameState } from './index.js';

/**
 * Golden d'integration — parties AVEC passifs presents, pilotage naif.
 *
 * Effectifs testes :
 *  - n=14 : `charactersFor(14)` = 12 actifs + ['cartographe','pirate_vengeur'].
 *    Seul passif reactif present : le Pirate Vengeur. Ces parties CONVERGENT
 *    (sanity check de fin de partie).
 *  - n=26 : roster COMPLET (12 actifs + 14 passifs), dont les 7 passifs
 *    reactifs (Plan 3b) ET les 7 passifs de phase (Plan 3c). Valide la
 *    SOLIDITE du framework sur les deux familles de passifs.
 *
 * Strategie de pilotage : a chaque `awaiting`, prendre LA PREMIERE action legale
 * (`enumerateLegalActions(...)[0]`). C'est volontairement naif : la 1re action
 * d'une capacite est ABILITY_SKIP, donc ce bot ne joue AUCUNE offensive (aucun
 * appel a `damage`). Pour les passifs de phase :
 *  - MOINE_GIVE      → MOINE_SKIP (1re action : passer)
 *  - MARCHAND_OFFER  → MARCHAND_SKIP (1re action : passer)
 *  - CARTOGRAPHE_CHOOSE → CARTOGRAPHE_PICK(candidates[0]) (choisit le 1er candidat)
 *  - NAVIGATEUR_REDRAW  → NAVIGATEUR_DECISION redraw=false (1re action : ne pas re-tirer)
 *  - DEMOISELLE_STEAL   → DEMOISELLE_DECLINE (1re action : decliner)
 * Ces requetes sont donc RENCONTREES (anti soft-lock prouve) sans necessairement
 * declencher leur effet complet. Quand aucune action n'est attendue
 * (`awaiting===null`) mais la partie continue, on `advance` pour franchir la
 * frontiere de phase.
 *
 * Ce que ce golden GARANTIT (le coeur de la validation du framework) :
 *  - le moteur ne produit JAMAIS d'etat d'attente sans action legale (anti
 *    soft-lock) ;
 *  - l'or de chaque joueur reste dans [0, maxGold] a chaque etape ;
 *  - la file `pendingInterrupts` reste BORNEE (pas d'empilage runaway = pas de
 *    boucle d'interruptions) ;
 *  - hors point d'attente PASSIVE, les interruptions sont entierement drainees ;
 *  - le Gouverneur ne meurt jamais par PLANCHE (immunite sacro-sainte) ;
 *  - a n=26, les requetes de passifs de phase (CARTOGRAPHE_CHOOSE, NAVIGATEUR_REDRAW,
 *    MOINE_GIVE, MARCHAND_OFFER) sont effectivement rencontrees, prouvant que le
 *    golden exerce bien les nouvelles machineries de phase.
 *
 * Ce que ce golden NE garantit PAS : que toute partie atteigne un vainqueur.
 * Avec un bot 100 % SKIP, une partie peut finir en STALEMATE de fin de partie
 * (il ne reste que le Gouverneur — immunise a la Planche — et un survivant qui
 * ne peut donc etre condamne, sans capacite offensive jouee pour l'eliminer).
 * Une regle de terminaison de ce cas degenere est un POINT DE DESIGN OUVERT
 * (a trancher avec l'auteur) ; ce n'est pas un bug du moteur. La borne de pas
 * sert alors de garde-fou, pas d'assertion de convergence.
 */

const MAX_STEPS = 3000;
/** Garde-fou : une file d'interruptions saine ne depasse jamais cette taille. */
const QUEUE_CAP = 64;

/** Cree N joueurs au style des golden existants. */
function makePlayers(n: number): Array<{ id: string; name: string }> {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` }));
}

/**
 * Joue une partie au bot naif et renvoie l'etat final, le nb d'etapes, et
 * l'ensemble des types d'`awaiting` rencontres (pour asserter que les passifs
 * de phase ont bien ete exerces).
 */
function autoPlay(
  n: number,
  seed: number,
): { state: GameState; steps: number; encounteredTypes: Set<string> } {
  let state: GameState = advance(createGame({ players: makePlayers(n), seed }));
  // Compteur des types de requetes rencontres (anti-vacuite du golden).
  const encounteredTypes = new Set<string>();
  let i = 0;
  for (; i < MAX_STEPS && !state.winner; i++) {
    if (!state.awaiting) {
      // Frontiere de phase : avancer. (Certaines transitions demandent 2 appels
      // a `advance`, ex. ouvrir un vote sans votant eligible puis le resoudre a
      // vide.) Un vrai livelock est borne par MAX_STEPS ici et par le garde-fou
      // interne d'`advance` (MAX_ADVANCE_STEPS) qui leverait une erreur.
      state = advance(state);
      continue;
    }
    // Enregistrer le type de requete rencontre.
    encounteredTypes.add(state.awaiting.type);
    const pid = state.awaiting.playerId;
    const legal = enumerateLegalActions(state, pid);
    // GARANTIE CLE : jamais d'etat d'attente sans action legale.
    expect(legal.length, `n=${n} seed=${seed} i=${i} : aucune action legale pour ${pid} (${state.awaiting.type})`).toBeGreaterThan(0);
    // La file d'interruptions reste bornee (pas de boucle d'empilage).
    expect(state.pendingInterrupts?.length ?? 0, `n=${n} seed=${seed} i=${i} : file d'interruptions runaway`).toBeLessThan(QUEUE_CAP);
    state = applyAction(state, legal[0]!).state;

    // Invariant d'or a chaque etape.
    for (const p of state.players) {
      expect(p.gold, `n=${n} seed=${seed} i=${i} joueur=${p.id} or=${p.gold}`).toBeGreaterThanOrEqual(0);
      expect(p.gold, `n=${n} seed=${seed} i=${i} joueur=${p.id} or=${p.gold}`).toBeLessThanOrEqual(p.maxGold);
    }
  }
  return { state, steps: i, encounteredTypes };
}

function assertEndInvariants(state: GameState, n: number, seed: number): void {
  for (const p of state.players) {
    expect(p.gold).toBeGreaterThanOrEqual(0);
    expect(p.gold).toBeLessThanOrEqual(p.maxGold);
  }
  // Hors attente PASSIVE, la file d'interruptions doit etre entierement drainee.
  if (state.awaiting?.type !== 'PASSIVE') {
    expect(state.pendingInterrupts?.length ?? 0, `n=${n} seed=${seed} : interruptions non drainees`).toBe(0);
  }
  // Le Gouverneur n'est jamais mort par Planche (immunite).
  const gov = state.players.find((p) => p.character === 'gouverneur');
  const diedByPlanche = state.log.some(
    (e) => e.type === 'PLAYER_DIED' && e.cause === 'PLANCHE' && e.playerId === gov?.id,
  );
  expect(diedByPlanche, `n=${n} seed=${seed} : Gouverneur mort par Planche`).toBe(false);
}

/**
 * Requetes de passifs de PHASE (Plan 3c) dont on attend la presence dans
 * toutes les parties n=26, toutes graines. Prouve que le golden exerce bien
 * les nouvelles machineries de phase et n'est pas vacuitement vert.
 *
 * Base empirique (5 graines, MAX_STEPS=3000) :
 *  - CARTOGRAPHE_CHOOSE : present dans les 5 graines (Cartographe vivant au
 *    tour 1, tire 2 candidats a chaque DECOUVERTE).
 *  - NAVIGATEUR_REDRAW  : present dans les 5 graines (meme raison).
 *  - MOINE_GIVE         : present dans les 5 graines (Moine vivant au tour 1,
 *    fenetre a chaque entree de NAVIGATION).
 *  - MARCHAND_OFFER     : present dans les 5 graines (idem Marchand).
 *
 * MARCHAND_RESPOND n'apparait pas : le bot choisit MARCHAND_SKIP comme 1re
 * action, ce qui est intentionnel (pas de blocage = OK).
 * DEMOISELLE_STEAL : present dans 3/5 graines (condition d'or conditionnelle) ;
 * non asserte (non-robuste sur 5 graines).
 */
const PHASE_PASSIVE_TYPES_REQUIRED = [
  'CARTOGRAPHE_CHOOSE',
  'NAVIGATEUR_REDRAW',
  'MOINE_GIVE',
  'MARCHAND_OFFER',
] as const;

describe('golden passifs reactifs', () => {
  // n=14 : converge vers un vainqueur (sanity de fin de partie).
  for (const seed of [1, 7, 42, 99, 2024]) {
    it(`partie 14 joueurs converge et respecte les invariants (seed ${seed})`, () => {
      const { state, steps } = autoPlay(14, seed);
      expect(steps, `seed=${seed} : non convergee en ${MAX_STEPS} etapes`).toBeLessThan(MAX_STEPS);
      expect(state.winner, `seed=${seed} : pas de vainqueur`).not.toBeNull();
      assertEndInvariants(state, 14, seed);
    });
  }

  // n=26 : roster COMPLET (12 actifs + 14 passifs : 7 reactifs Plan 3b + 7 de
  // phase Plan 3c). On valide la SOLIDITE du framework (jamais de blocage, file
  // bornee, invariants) et que les passifs de phase sont bien EXERCES (anti-vacuite).
  for (const seed of [1, 7, 42, 99, 2024]) {
    it(`partie 26 joueurs : framework solide, jamais de blocage (seed ${seed})`, () => {
      const { state, steps, encounteredTypes } = autoPlay(26, seed);
      expect(steps).toBeGreaterThan(0);
      assertEndInvariants(state, 26, seed);

      // Assertion anti-vacuite : les passifs de phase ont bien ete rencontres.
      // Prouve que le golden exerce les nouvelles machineries Plan 3c, pas
      // seulement les passifs reactifs Plan 3b.
      for (const reqType of PHASE_PASSIVE_TYPES_REQUIRED) {
        expect(
          encounteredTypes.has(reqType),
          `seed=${seed} : requete de passif de phase ${reqType} jamais rencontree — le golden ne couvre pas ce passif`,
        ).toBe(true);
      }
    });
  }
});
