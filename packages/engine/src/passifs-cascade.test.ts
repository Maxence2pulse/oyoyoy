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
  it('mort par capacite : Ange Gardien puis Gardien de l Ancre ; ABSORB ressuscite et invalide le Capitaine en aval', () => {
    const flib = P('flib', 'flibustier', 5);
    const cible = P('cible', 'medecin', 3); // 3 - 3 = 0 -> meurt
    const ange = P('ange', 'ange_gardien', 5);
    const gardien = P('gardien', 'gardien_ancre', 6);
    const cap = P('cap', 'capitaine', 4);
    let s = gsFlibustier([flib, cible, ange, gardien, cap], 'flib');

    // Tir mortel : la mort empile ANGE_GARDIEN (onDeath), puis le hook de perte
    // par capacite empile GARDIEN_ANCRE puis CAPITAINE (Maitre absent).
    s = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'cible' }).state;

    // 1re offre : Ange Gardien.
    expect(s.awaiting?.type).toBe('PASSIVE');
    expect(s.awaiting!.playerId).toBe('ange');
    s = applyAction(s, { type: 'PASSIVE_SKIP', playerId: 'ange' }).state;

    // 2e offre : Gardien de l Ancre (avant le Capitaine).
    expect(s.awaiting?.type).toBe('PASSIVE');
    expect(s.awaiting!.playerId).toBe('gardien');
    s = applyAction(s, { type: 'GARDIEN_ANCRE_ABSORB', playerId: 'gardien', victimId: 'cible' }).state;

    // La victime est ressuscitee a son or d'avant le coup => l'offre CAPITAINE
    // (qui exige une victime morte) est invalidee et jetee : plus de PASSIVE.
    expect(alive(s, 'cible')).toBe(true);
    expect(gold(s, 'cible')).toBe(3);
    expect(gold(s, 'gardien')).toBe(3); // 6 - 3 encaisse
    expect(gold(s, 'flib')).toBe(5);    // le Capitaine n'a jamais frappe le tueur
    expect(gold(s, 'cap')).toBe(4);
    expect(s.awaiting?.type === 'PASSIVE' && s.players.find((p) => p.id === s.awaiting!.playerId)!.character === 'capitaine').toBe(false);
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

  it('le Pirate Vengeur (mort par capacite) frappe AVANT que le Capitaine n encaisse', () => {
    const flib = P('flib', 'flibustier', 5);
    const vengeur = P('vengeur', 'pirate_vengeur', 2); // 2 - 3 = 0 -> meurt
    const autre = P('autre', 'medecin', 5);            // cible de la riposte -5
    const cap = P('cap', 'capitaine', 4);
    let s = gsFlibustier([flib, vengeur, autre, cap], 'flib');

    s = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'vengeur' }).state;

    // 1re offre : Pirate Vengeur (empile par la mort, avant le Capitaine).
    expect(s.awaiting?.type).toBe('PASSIVE');
    expect(s.awaiting!.playerId).toBe('vengeur');
    const strike = enumerateLegalActions(s, 'vengeur').find(
      (a: Action) => a.type === 'PIRATE_VENGEUR_STRIKE' && a.targetId === 'autre',
    )!;
    s = applyAction(s, strike).state;
    expect(alive(s, 'autre')).toBe(false); // 5 - 5 = 0 -> mort (sans offre parasite)

    // 2e offre : Capitaine (victime du tir toujours morte).
    expect(s.awaiting?.type).toBe('PASSIVE');
    expect(s.awaiting!.playerId).toBe('cap');
    s = applyAction(s, { type: 'CAPITAINE_TAKE', playerId: 'cap', killerId: 'flib' }).state;

    expect(gold(s, 'flib')).toBe(4); // 5 - 1 pris par le Capitaine
    expect(gold(s, 'cap')).toBe(5);  // 4 + 1
  });
});
