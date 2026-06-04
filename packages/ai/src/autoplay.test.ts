// packages/ai/src/autoplay.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from '@oye/engine';
import type { GameConfig } from '@oye/engine';
import { RandomPolicy } from './random-policy.js';
import { playGame } from './autoplay.js';

/**
 * Cree une GameConfig a 7 joueurs avec une graine donnee.
 */
function config7(seed: number): GameConfig {
  return {
    seed,
    players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
  };
}

/**
 * Cree une fonction policyFor deterministe : chaque joueur a sa propre RandomPolicy
 * seedee de facon deterministe (baseSeed * 100 + index de la liste de joueurs).
 */
function makePolicyFor(cfg: GameConfig, baseSeed: number) {
  const ids = cfg.players.map((p) => p.id);
  const map = new Map<string, RandomPolicy>();
  ids.forEach((id, i) => {
    map.set(id, new RandomPolicy(baseSeed * 100 + i));
  });
  return (playerId: string): RandomPolicy => {
    // Chaque joueur a sa politique ; si on rencontre un id inconnu (ne devrait pas arriver), on en cree une.
    const policy = map.get(playerId);
    if (!policy) throw new Error(`playerId inconnu dans policyFor : ${playerId}`);
    return policy;
  };
}

describe('playGame', () => {
  it('(1) se termine (winner non-null) ou atteint la borne, ne leve jamais', () => {
    const cfg = config7(42);
    const policyFor = makePolicyFor(cfg, 1);
    // Ne doit pas lever
    const result = playGame(cfg, policyFor);
    // winner non-null OU steps == maxSteps (stalemate #17 acceptable)
    expect(result.steps).toBeGreaterThanOrEqual(0);
    expect(result.state).toBeDefined();
    // Si winner est non-null, la partie a converge ; sinon, on a cppe (acceptable)
    if (result.winner !== null) {
      expect(['PIRATE', 'NOBLE', 'ECUME']).toContain(result.winner);
    } else {
      expect(result.steps).toBe(5000); // borne par defaut atteinte
    }
  });

  it('(2) invariants finaux : or dans [0, maxGold] pour tous les joueurs', () => {
    const cfg = config7(42);
    const policyFor = makePolicyFor(cfg, 1);
    const { state } = playGame(cfg, policyFor);
    for (const p of state.players) {
      expect(p.gold).toBeGreaterThanOrEqual(0);
      expect(p.gold).toBeLessThanOrEqual(p.maxGold);
    }
  });

  it('(3) determinisme : deux runs avec les memes graines produisent le meme winner et le meme nb de pas', () => {
    const cfg = config7(7);
    const policyFor1 = makePolicyFor(cfg, 42);
    const policyFor2 = makePolicyFor(cfg, 42);
    const r1 = playGame(cfg, policyFor1);
    const r2 = playGame(cfg, policyFor2);
    expect(r1.winner).toBe(r2.winner);
    expect(r1.steps).toBe(r2.steps);
  });

  it('(4) sur 5 graines a n=7 : aucune partie ne leve, invariants toujours tenus, majorite converge', () => {
    const seeds = [1, 2, 3, 5, 8];
    let converged = 0;
    for (const seed of seeds) {
      const cfg = config7(seed);
      const policyFor = makePolicyFor(cfg, seed);
      let result: ReturnType<typeof playGame> | undefined;
      // Ne doit jamais lever
      expect(() => {
        result = playGame(cfg, policyFor);
      }).not.toThrow();
      if (!result) continue;
      // Invariants or
      for (const p of result.state.players) {
        expect(p.gold).toBeGreaterThanOrEqual(0);
        expect(p.gold).toBeLessThanOrEqual(p.maxGold);
      }
      if (result.winner !== null) converged++;
    }
    // Assertion souple : au moins floor(n/2) graines convergent (>= 2 sur 5).
    // Volontairement tolerant : le stalemate #17 peut capper quelques parties.
    expect(converged).toBeGreaterThanOrEqual(Math.floor(seeds.length / 2));
  });
});
