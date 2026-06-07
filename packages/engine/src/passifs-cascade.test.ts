// packages/engine/src/passifs-cascade.test.ts
import { describe, it, expect } from 'vitest';
import { defaultIslandMods } from './gold.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { PlayerState, GameState, CharacterId, Action } from './types.js';

/**
 * Tests d'INTEGRATION des cascades croisees entre passifs reactifs, pilotes par
 * de VRAIES capacites offensives (le helper `damage`), via le chemin complet
 * applyAction -> applyAbility -> advance(drainage). Comble le trou du golden
 * (bot 100 % SKIP, qui ne declenche jamais `damage`) : ici on tire pour de bon
 * et on traverse les offres PASSIVE dans l'ordre, en verifiant l'ordre
 * d'empilage (morts -> Gardien -> Maitre -> Capitaine) et la REVALIDATION
 * (une resurrection en amont invalide les offres en aval).
 */

function P(id: string, character: CharacterId, gold: number, maxGold = 7): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character, gold, maxGold, alive: true };
}

/** GameState en NUIT avec une requete ABILITY pour le Flibustier `shooterId`. */
function gsFlibustier(players: PlayerState[], shooterId: string): GameState {
  return {
    players, phase: 'NUIT', round: 2,
    awaiting: { type: 'ABILITY', playerId: shooterId, character: 'flibustier' },
    currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [],
    islandMods: defaultIslandMods(), pendingInterrupts: [],
  };
}

const gold = (s: GameState, id: string) => s.players.find((p) => p.id === id)!.gold;
const alive = (s: GameState, id: string) => s.players.find((p) => p.id === id)!.alive;

describe('cascades croisees de passifs reactifs', () => {
  it('mort par capacite : Ange des Abysses puis Gardien de l Ancre ; ABSORB ressuscite la victime', () => {
    const flib = P('flib', 'flibustier', 5);
    const cible = P('cible', 'medecin', 3); // 3 - 3 = 0 -> meurt
    const ange = P('ange', 'ange_abysses', 5);
    const gardien = P('gardien', 'gardien_ancre', 6);
    let s = gsFlibustier([flib, cible, ange, gardien], 'flib');

    // Tir mortel : la mort empile ANGE_ABYSSES (onDeath), puis le hook de perte
    // par capacite empile GARDIEN_ANCRE (Maitre absent).
    s = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'cible' }).state;

    // 1re offre : Ange des Abysses.
    expect(s.awaiting?.type).toBe('PASSIVE');
    expect(s.awaiting!.playerId).toBe('ange');
    s = applyAction(s, { type: 'PASSIVE_SKIP', playerId: 'ange' }).state;

    // 2e offre : Gardien de l Ancre.
    expect(s.awaiting?.type).toBe('PASSIVE');
    expect(s.awaiting!.playerId).toBe('gardien');
    s = applyAction(s, { type: 'GARDIEN_ANCRE_ABSORB', playerId: 'gardien', victimId: 'cible' }).state;

    // La victime est ressuscitee a son or d'avant le coup ; plus aucune offre en attente.
    expect(alive(s, 'cible')).toBe(true);
    expect(gold(s, 'cible')).toBe(3);
    expect(gold(s, 'gardien')).toBe(3); // 6 - 3 encaisse
    expect(s.awaiting?.type).not.toBe('PASSIVE');
  });

  it('perte NON mortelle : ordre Gardien de l Ancre -> Maitre de la Poudre', () => {
    const flib = P('flib', 'flibustier', 5);
    const cible = P('cible', 'medecin', 6); // 6 - 3 = 3 -> survit
    const gardien = P('gardien', 'gardien_ancre', 6);
    const mp = P('mp', 'maitre_poudre', 3);
    let s = gsFlibustier([flib, cible, gardien, mp], 'flib');

    s = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'cible' }).state;

    // 1re offre : Gardien de l Ancre.
    expect(s.awaiting?.type).toBe('PASSIVE');
    expect(s.awaiting!.playerId).toBe('gardien');
    s = applyAction(s, { type: 'PASSIVE_SKIP', playerId: 'gardien' }).state;

    // 2e offre : Maitre de la Poudre (victime vivante).
    expect(s.awaiting?.type).toBe('PASSIVE');
    expect(s.awaiting!.playerId).toBe('mp');
    s = applyAction(s, { type: 'MAITRE_POUDRE_SPEND', playerId: 'mp', victimId: 'cible', amount: 2 }).state;

    expect(gold(s, 'mp')).toBe(1);    // 3 - 2 depense
    expect(gold(s, 'cible')).toBe(1); // 3 - 2 perte amplifiee
  });

  it('le Vengeur (mort par capacite) frappe une cible de son choix (-4)', () => {
    const flib = P('flib', 'flibustier', 5);
    const vengeur = P('vengeur', 'vengeur', 2); // 2 - 3 = 0 -> meurt
    const autre = P('autre', 'medecin', 6);     // cible de la riposte -4 -> survit a 2
    let s = gsFlibustier([flib, vengeur, autre], 'flib');

    s = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'vengeur' }).state;

    // Offre : le Vengeur (empile par la mort).
    expect(s.awaiting?.type).toBe('PASSIVE');
    expect(s.awaiting!.playerId).toBe('vengeur');
    const strike = enumerateLegalActions(s, 'vengeur').find(
      (a: Action) => a.type === 'VENGEUR_STRIKE' && a.targetId === 'autre',
    )!;
    s = applyAction(s, strike).state;

    // La cible perd 4 or (6 -> 2) et survit ; plus aucune offre en attente.
    expect(alive(s, 'autre')).toBe(true);
    expect(gold(s, 'autre')).toBe(2);
    expect(s.awaiting?.type).not.toBe('PASSIVE');
  });
});
