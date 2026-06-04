// packages/ai/src/integration.test.ts
/**
 * Tests d'intégration : parties complètes pilotées par RandomPolicy et
 * HeuristicPolicy sur plusieurs graines et tailles. Valide :
 *   - absence de crash (no-throw)
 *   - invariants finaux (or ∈ [0, maxGold])
 *   - convergence majoritaire (winner non-null)
 *   - le heuristique n'est pas catastrophique (sanity)
 *   - déterminisme (mêmes graines → même résultat)
 *
 * Données empiriques (mesurées à maxSteps=5000, graines 1..10 ; ordres de grandeur) :
 *   Random    n=7/n=12 : 10/10 convergent (parties courtes)
 *   Heuristic n=7  : ~4/10 convergent (stalemate #17 + passivité #36, fréquent à petite table)
 *   Heuristic n=12 : ~8/10 convergent
 * Les assertions ci-dessous sont des bornes basses conservatrices, valides aussi
 * à la borne réduite MAX_STEPS=2600 (voir constante) — vérifié.
 *
 * Performance : les parties HeuristicPolicy en stalemate atteignent la borne et
 * sont lentes. On cappe à MAX_STEPS=2600 (préserve la convergence de la graine 1
 * Heuristic n=7 ~2402) et on utilise SEEDS_5 pour Heuristic n=7, SEEDS_10 ailleurs.
 * Toutes les assertions sont intentionnellement conservatrices pour résister à
 * de futures variations de moteur sans devenir fragiles.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import type { GameConfig } from '@oye/engine';
import { RandomPolicy } from './random-policy.js';
import { HeuristicPolicy } from './heuristic-policy.js';
import { playGame } from './autoplay.js';
import type { PlayResult } from './autoplay.js';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Construit une GameConfig à n joueurs avec une graine de partie donnée. */
function makeConfig(n: number, seed: number): GameConfig {
  return {
    seed,
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
  };
}

/**
 * Construit un policyFor déterministe : chaque joueur a sa propre politique
 * seedée via `baseSeed * 100 + index` (identique à autoplay.test.ts).
 */
function makePolicyFor<T extends RandomPolicy | HeuristicPolicy>(
  cfg: GameConfig,
  PolicyClass: new (seed: number) => T,
  baseSeed: number,
): (playerId: string) => T {
  const ids = cfg.players.map((p) => p.id);
  const map = new Map<string, T>();
  ids.forEach((id, i) => {
    map.set(id, new PolicyClass(baseSeed * 100 + i));
  });
  return (playerId: string): T => {
    const policy = map.get(playerId);
    if (!policy) throw new Error(`policyFor : playerId inconnu — ${playerId}`);
    return policy;
  };
}

/** Vérifie les invariants finaux d'une partie : or ∈ [0, maxGold] pour chaque joueur. */
function assertGoldInvariants(result: PlayResult, label: string): void {
  for (const p of result.state.players) {
    expect(p.gold, `${label} — or de ${p.id} < 0`).toBeGreaterThanOrEqual(0);
    expect(p.gold, `${label} — or de ${p.id} > maxGold`).toBeLessThanOrEqual(p.maxGold);
  }
}

/**
 * Lance une série de parties et collecte le résultat en un seul passage.
 * Retourne { results, converged } sans lancer d'assertion (pour l'efficacité).
 */
function runSeries<T extends RandomPolicy | HeuristicPolicy>(
  PolicyClass: new (seed: number) => T,
  n: number,
  seeds: readonly number[],
): { results: Map<number, PlayResult>; converged: number } {
  const results = new Map<number, PlayResult>();
  let converged = 0;
  for (const seed of seeds) {
    const cfg = makeConfig(n, seed);
    const policyFor = makePolicyFor(cfg, PolicyClass, seed);
    const result = playGame(cfg, policyFor, { maxSteps: MAX_STEPS });
    results.set(seed, result);
    if (result.winner !== null) converged++;
  }
  return { results, converged };
}

// ─── Constantes ──────────────────────────────────────────────────────────────

// Borne de pas du test d'integration. Choisie pour preserver la convergence de
// la graine 1 Heuristic n=7 (~2402 pas) tout en cappant plus tot les parties en
// stalemate (#17 + passivite Heuristic #36) -> temps de test reduit de ~moitie.
const MAX_STEPS = 2600;

/**
 * 10 graines pour RandomPolicy (parties rapides, < 1 s au total) et pour
 * HeuristicPolicy n=12.
 * 5 graines pour HeuristicPolicy n=7 (les parties qui atteignent 5000 steps
 * prennent ~5 s chacune ; on limite à 5 graines ≈ 25 s max).
 */
const SEEDS_10 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const SEEDS_5 = [1, 3, 5, 7, 9] as const; // sous-ensemble impair pour la diversité

// ─── Résultats pré-calculés (partagés entre les tests, 1 seul passage par cas) ──

// RandomPolicy n=7
let randN7Results: Map<number, PlayResult>;
let randN7Converged: number;
// RandomPolicy n=12
let randN12Results: Map<number, PlayResult>;
let randN12Converged: number;
// HeuristicPolicy n=7 (5 graines)
let heurN7Results: Map<number, PlayResult>;
let heurN7Converged: number;
// HeuristicPolicy n=12 (10 graines)
let heurN12Results: Map<number, PlayResult>;
let heurN12Converged: number;

// Calcul une seule fois (beforeAll au niveau du module = une fois par fichier).
beforeAll(() => {
  ({ results: randN7Results, converged: randN7Converged } = runSeries(RandomPolicy, 7, SEEDS_10));
  ({ results: randN12Results, converged: randN12Converged } = runSeries(RandomPolicy, 12, SEEDS_10));
  ({ results: heurN7Results, converged: heurN7Converged } = runSeries(HeuristicPolicy, 7, SEEDS_5));
  ({ results: heurN12Results, converged: heurN12Converged } = runSeries(HeuristicPolicy, 12, SEEDS_10));
});

// ─── (1) RandomPolicy ────────────────────────────────────────────────────────

describe('intégration RandomPolicy', () => {
  describe('n=7', () => {
    it('(1a) ne lève jamais + invariants or', () => {
      for (const [seed, result] of randN7Results) {
        assertGoldInvariants(result, `Random n=7 seed=${seed}`);
      }
    });

    it('(1b) convergence majoritaire (≥ la moitié convergent)', () => {
      // Empirique : 10/10 observé. On asserte ≥ 5 (50 %) pour laisser une
      // marge confortable face aux éventuels stalemates #17.
      expect(
        randN7Converged,
        `Random n=7 : ${randN7Converged}/${SEEDS_10.length} convergés`,
      ).toBeGreaterThanOrEqual(Math.ceil(SEEDS_10.length / 2));
    });

    it('(1c) déterminisme : mêmes graines → même winner et même nb de pas', () => {
      // On re-joue la même graine une 2e fois (la 1re est dans randN7Results).
      const seed = SEEDS_10[0]!;
      const cfg = makeConfig(7, seed);
      const r1 = randN7Results.get(seed)!;
      const r2 = playGame(cfg, makePolicyFor(cfg, RandomPolicy, seed), { maxSteps: MAX_STEPS });
      expect(r2.winner).toBe(r1.winner);
      expect(r2.steps).toBe(r1.steps);
    });
  });

  describe('n=12', () => {
    it('(1a) ne lève jamais + invariants or', () => {
      for (const [seed, result] of randN12Results) {
        assertGoldInvariants(result, `Random n=12 seed=${seed}`);
      }
    });

    it('(1b) convergence majoritaire (≥ la moitié convergent)', () => {
      expect(
        randN12Converged,
        `Random n=12 : ${randN12Converged}/${SEEDS_10.length} convergés`,
      ).toBeGreaterThanOrEqual(Math.ceil(SEEDS_10.length / 2));
    });

    it('(1c) déterminisme : mêmes graines → même winner et même nb de pas', () => {
      const seed = SEEDS_10[0]!;
      const cfg = makeConfig(12, seed);
      const r1 = randN12Results.get(seed)!;
      const r2 = playGame(cfg, makePolicyFor(cfg, RandomPolicy, seed), { maxSteps: MAX_STEPS });
      expect(r2.winner).toBe(r1.winner);
      expect(r2.steps).toBe(r1.steps);
    });
  });
});

// ─── (2) HeuristicPolicy ─────────────────────────────────────────────────────

describe('intégration HeuristicPolicy', () => {
  describe('n=7 (SEEDS_5)', () => {
    it('(2a) ne lève jamais + invariants or', () => {
      for (const [seed, result] of heurN7Results) {
        assertGoldInvariants(result, `Heuristic n=7 seed=${seed}`);
      }
    });

    it('(2b) convergence : au moins 1 partie converge sur les graines testées', () => {
      // Empirique sur SEEDS_5 [1,3,5,7,9] : seeds 1 et 5 convergent → 2/5.
      // On asserte ≥ 1 (très conservateur) pour rester robuste même si le moteur
      // évolue légèrement. Le stalemate #17 à petite table (7 joueurs) est accepté.
      expect(
        heurN7Converged,
        `Heuristic n=7 : aucune des ${SEEDS_5.length} parties n'a convergé`,
      ).toBeGreaterThanOrEqual(1);
    });

    it('(2c) déterminisme : mêmes graines → même winner et même nb de pas', () => {
      // Seed 1 converge en 2402 pas (rapide) : idéal pour le test de déterminisme.
      const seed = SEEDS_5[0]!; // seed=1
      const cfg = makeConfig(7, seed);
      const r1 = heurN7Results.get(seed)!;
      const r2 = playGame(cfg, makePolicyFor(cfg, HeuristicPolicy, seed), { maxSteps: MAX_STEPS });
      expect(r2.winner).toBe(r1.winner);
      expect(r2.steps).toBe(r1.steps);
    });
  });

  describe('n=12 (SEEDS_10)', () => {
    it('(2a) ne lève jamais + invariants or', () => {
      for (const [seed, result] of heurN12Results) {
        assertGoldInvariants(result, `Heuristic n=12 seed=${seed}`);
      }
    });

    it('(2b) convergence : au moins un tiers des parties converge', () => {
      // Empirique : 8/10 observé. On asserte ≥ floor(10/3) = 3 (très large marge).
      const minConverge = Math.floor(SEEDS_10.length / 3);
      expect(
        heurN12Converged,
        `Heuristic n=12 : ${heurN12Converged}/${SEEDS_10.length} convergés (min=${minConverge})`,
      ).toBeGreaterThanOrEqual(minConverge);
    });

    it('(2c) déterminisme : mêmes graines → même winner et même nb de pas', () => {
      const seed = SEEDS_10[0]!;
      const cfg = makeConfig(12, seed);
      const r1 = heurN12Results.get(seed)!;
      const r2 = playGame(cfg, makePolicyFor(cfg, HeuristicPolicy, seed), { maxSteps: MAX_STEPS });
      expect(r2.winner).toBe(r1.winner);
      expect(r2.steps).toBe(r1.steps);
    });
  });
});

// ─── (3) Sanity heuristique vs random ────────────────────────────────────────

describe('sanity heuristique vs random', () => {
  it('(3a) Heuristic n=12 converge sur ≥ la moitié des graines (non catastrophique)', () => {
    // Le heuristique ne doit pas être catastrophiquement pire qu'un bot aléatoire.
    // On mesure uniquement n=12 (plus stable) et on asserte ≥ moitié.
    // Empirique : 8/10 observé → marge confortable.
    expect(
      heurN12Converged,
      `Heuristic n=12 : seulement ${heurN12Converged}/${SEEDS_10.length} convergés`,
    ).toBeGreaterThanOrEqual(Math.ceil(SEEDS_10.length / 2));
  });

  it('(3b) Random n=12 converge sur ≥ 7/10 graines (baseline sanity)', () => {
    // Référence : RandomPolicy à n=12 est attendue à 10/10.
    // On asserte ≥ 7 (marge 30 %) pour rester robuste si le moteur évolue.
    expect(
      randN12Converged,
      `Random n=12 baseline : ${randN12Converged}/${SEEDS_10.length} convergés`,
    ).toBeGreaterThanOrEqual(7);
  });
});
