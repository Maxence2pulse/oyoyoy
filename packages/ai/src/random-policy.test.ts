// packages/ai/src/random-policy.test.ts
import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from '@oye/engine';
import type { GameState } from '@oye/engine';
import { RandomPolicy } from './random-policy.js';

/**
 * Avance jusqu'a la premiere requete ABILITY de la Navigation du round 1,
 * puis retourne cet etat (joueur en attente, actions legales non vides).
 */
function gameAtFirstAbility(n = 7, seed = 1): GameState {
  let s = createGame({
    seed,
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
  });
  s = advance(s); // -> round 1 NAVIGATION, 1ere requete ABILITY
  return s;
}

/**
 * Avance jusqu'a la premiere requete VOTE_DECLARE de la Phase Planche.
 * Passe toutes les capacites du round 1 (Navigation + Nuit) d'abord.
 */
function gameAtVoteDeclare(n = 7, seed = 1): GameState {
  let s = createGame({
    seed,
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
  });
  s = advance(s);
  // Passer toutes les capacites du round 1 (ABILITY + passifs de phase)
  let guard = 0;
  while (s.awaiting !== null && s.phase !== 'PLANCHE' && guard++ < 200) {
    const a = s.awaiting;
    const actions = enumerateLegalActions(s, a.playerId);
    // Choisir ABILITY_SKIP ou la premiere action disponible
    const skip = actions.find((x) => x.type === 'ABILITY_SKIP' || x.type === 'MOINE_SKIP' || x.type === 'MARIONNETTISTE_SKIP' || x.type === 'NAVIGATEUR_DECISION' || x.type === 'CARTOGRAPHE_PICK');
    const action = skip ?? actions[0];
    if (!action) break;
    s = applyAction(s, action).state;
    if (s.awaiting === null) s = advance(s);
  }
  return s;
}

describe('RandomPolicy', () => {
  it('decide renvoie une action presente dans enumerateLegalActions', () => {
    const s = gameAtFirstAbility();
    const pid = s.awaiting!.playerId;
    const policy = new RandomPolicy(42);
    const action = policy.decide(s, pid);
    const legal = enumerateLegalActions(s, pid);
    expect(legal).toContainEqual(action);
  });

  it('determinisme : deux RandomPolicy(42) produisent la meme sequence sur le meme etat', () => {
    const s = gameAtFirstAbility();
    const pid = s.awaiting!.playerId;
    const p1 = new RandomPolicy(42);
    const p2 = new RandomPolicy(42);
    // Appeler decide plusieurs fois sur le meme etat (la RandomPolicy avance son rng interne,
    // mais les deux partent de la meme graine, donc produisent la meme sequence).
    for (let i = 0; i < 5; i++) {
      const a1 = p1.decide(s, pid);
      const a2 = p2.decide(s, pid);
      expect(a1).toEqual(a2);
    }
  });

  it('graines differentes produisent des choix differents au moins une fois', () => {
    const s = gameAtFirstAbility();
    const pid = s.awaiting!.playerId;
    const legal = enumerateLegalActions(s, pid);
    // Ce test n'est pertinent que si plusieurs actions sont disponibles.
    if (legal.length < 2) return;
    const p1 = new RandomPolicy(1);
    const p2 = new RandomPolicy(99999);
    let differ = false;
    for (let i = 0; i < 20; i++) {
      const a1 = p1.decide(s, pid);
      const a2 = p2.decide(s, pid);
      if (JSON.stringify(a1) !== JSON.stringify(a2)) {
        differ = true;
        break;
      }
    }
    expect(differ).toBe(true);
  });

  it('leve une erreur si aucune action legale', () => {
    const s = gameAtFirstAbility();
    const pid = s.awaiting!.playerId;
    const policy = new RandomPolicy(42);
    // Fournir un playerId inexistant pour provoquer une liste vide.
    expect(() => policy.decide(s, 'joueur-inexistant')).toThrow(/Aucune action legale/);
  });

  it('decide retourne une action legale en phase VOTE_DECLARE', () => {
    const s = gameAtVoteDeclare();
    if (s.awaiting?.type !== 'VOTE_DECLARE') return; // garde si la seed ne mene pas au vote
    const pid = s.awaiting.playerId;
    const policy = new RandomPolicy(7);
    const action = policy.decide(s, pid);
    const legal = enumerateLegalActions(s, pid);
    expect(legal).toContainEqual(action);
  });
});
