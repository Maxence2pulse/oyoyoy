// packages/engine/src/pecheur.test.ts
import { describe, it, expect } from 'vitest';
import { defaultIslandMods } from './gold.js';
import { applyAbility, enumerateAbilityActions } from './abilities.js';
import { isVotableTarget } from './voting.js';
import { areNeighbors, pecheurImmuneFrom } from './board.js';
import type { PlayerState, GameState, CharacterId } from './types.js';

/** Construit un PlayerState minimal. */
function P(id: string, character: CharacterId, gold = 5, maxGold = 7): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character, gold, maxGold, alive: true };
}

/**
 * Etat minimal en NUIT avec une requete ABILITY pour `actorId` (personnage `character`).
 * L'ordre `players` = sieges (voisinage circulaire).
 */
function gsWithAbility(players: PlayerState[], actorId: string, character: CharacterId): GameState {
  return {
    players,
    phase: 'NUIT',
    round: 2,
    awaiting: { type: 'ABILITY', playerId: actorId, character },
    currentIsland: null,
    vote: null,
    winner: null,
    rngSeed: 1,
    log: [],
    islandMods: defaultIslandMods(),
  };
}

/**
 * Sieges : [voisinGauche(flib), pecheur, voisinDroit(med), loin1(flib2), loin2].
 * L'Pêcheur est en index 1 : ses voisins sont index 0 et index 2.
 * Les index 3 et 4 ne sont PAS voisins de l'Pêcheur.
 */
function roster(): PlayerState[] {
  return [
    P('left', 'flibustier'), //   index 0 : voisin gauche de l'Pêcheur
    P('pecheur', 'pecheur'), //     index 1 : l'Pêcheur
    P('right', 'medecin'), //     index 2 : voisin droit de l'Pêcheur
    P('far1', 'flibustier'), //   index 3 : NON voisin
    P('far2', 'oracle'), //       index 4 : NON voisin (et voisin de 'left' via le cercle)
  ];
}

describe('Pêcheur — helpers de voisinage/immunite', () => {
  it('areNeighbors reconnait les deux voisins de siege', () => {
    const s = gsWithAbility(roster(), 'left', 'flibustier');
    expect(areNeighbors(s, 'left', 'pecheur')).toBe(true); // voisin gauche
    expect(areNeighbors(s, 'right', 'pecheur')).toBe(true); // voisin droit
    expect(areNeighbors(s, 'far1', 'pecheur')).toBe(false);
  });

  it('pecheurImmuneFrom est directionnel : protege l Pêcheur de ses voisins seulement', () => {
    const s = gsWithAbility(roster(), 'left', 'flibustier');
    expect(pecheurImmuneFrom(s, 'left', 'pecheur')).toBe(true);
    expect(pecheurImmuneFrom(s, 'far1', 'pecheur')).toBe(false);
    // Sens inverse : l'Pêcheur ciblant un voisin n'est pas restreint.
    expect(pecheurImmuneFrom(s, 'pecheur', 'left')).toBe(false);
  });

  it('un Pêcheur mort n est plus immunise', () => {
    const players = roster();
    players[1]!.alive = false;
    const s = gsWithAbility(players, 'left', 'flibustier');
    expect(pecheurImmuneFrom(s, 'left', 'pecheur')).toBe(false);
  });
});

describe('Pêcheur — immunite aux capacites des voisins', () => {
  it('un voisin (Flibustier) ne peut pas cibler l Pêcheur : absent de l enumeration', () => {
    const s = gsWithAbility(roster(), 'left', 'flibustier');
    const acts = enumerateAbilityActions(s);
    const targets = acts.filter((a) => a.type === 'FLIBUSTIER_SHOOT').map((a) => (a as { targetId: string }).targetId);
    expect(targets).not.toContain('pecheur');
    // mais peut cibler les autres
    expect(targets).toContain('right');
    expect(targets).toContain('far1');
  });

  it('un voisin (Flibustier) ne peut pas tirer sur l Pêcheur : applyAbility rejette', () => {
    const s = gsWithAbility(roster(), 'left', 'flibustier');
    expect(() => applyAbility(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'left', character: 'flibustier', targetId: 'pecheur' })).toThrow();
  });

  it('un NON voisin (Flibustier) PEUT cibler l Pêcheur : present et applique', () => {
    const s = gsWithAbility(roster(), 'far1', 'flibustier');
    const acts = enumerateAbilityActions(s);
    const targets = acts.filter((a) => a.type === 'FLIBUSTIER_SHOOT').map((a) => (a as { targetId: string }).targetId);
    expect(targets).toContain('pecheur');
    const before = s.players.find((p) => p.id === 'pecheur')!.gold;
    applyAbility(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'far1', character: 'flibustier', targetId: 'pecheur' });
    expect(s.players.find((p) => p.id === 'pecheur')!.gold).toBe(Math.max(0, before - 3));
  });

  it('un voisin Medecin : le Poison est bloque (immunite) mais le Remede soigne l Pêcheur', () => {
    // 'right' (medecin, index 2) est voisin de l'Pêcheur. Le Poison est une capacite
    // NEGATIVE -> bloquee ; le Remede (positif) passe.
    const sPoison = gsWithAbility(roster(), 'right', 'medecin');
    sPoison.medecinPotion = 'POISON';
    const poisonTargets = enumerateAbilityActions(sPoison).filter((a) => a.type === 'MEDECIN_HEAL').map((a) => (a as { targetId: string }).targetId);
    expect(poisonTargets).not.toContain('pecheur');
    expect(() => applyAbility(sPoison, { type: 'MEDECIN_HEAL', playerId: 'right', character: 'medecin', targetId: 'pecheur' })).toThrow();

    const sRemede = gsWithAbility(roster(), 'right', 'medecin');
    sRemede.medecinPotion = 'REMEDE';
    const healTargets = enumerateAbilityActions(sRemede).filter((a) => a.type === 'MEDECIN_HEAL').map((a) => (a as { targetId: string }).targetId);
    expect(healTargets).toContain('pecheur');
  });

  it('la Canonniere voisine exclut les trios contenant l Pêcheur', () => {
    // Canonniere en index 4 (far2) -> voisine de 'left'(0) et 'far1'(3), PAS de l'Pêcheur.
    // On place plutot la Canonniere en 'right'(2), voisine de l'Pêcheur(1).
    const players = roster();
    players[2] = P('right', 'canonniere');
    const s = gsWithAbility(players, 'right', 'canonniere');
    const acts = enumerateAbilityActions(s).filter((a) => a.type === 'CANONNIERE_FIRE');
    for (const a of acts) {
      expect((a as { targetIds: string[] }).targetIds).not.toContain('pecheur');
    }
    // Un trio contenant l'Pêcheur doit etre rejete par applyAbility.
    expect(() =>
      applyAbility(s, { type: 'CANONNIERE_FIRE', playerId: 'right', character: 'canonniere', targetIds: ['left', 'pecheur', 'right'] }),
    ).toThrow();
  });
});

describe('Pêcheur — immunite aux votes des voisins', () => {
  function gsForVote(players: PlayerState[]): GameState {
    return {
      players, phase: 'PLANCHE', round: 2, awaiting: null, currentIsland: null,
      vote: { voters: [], ballots: {}, cost: 1 }, winner: null, rngSeed: 1, log: [],
      islandMods: defaultIslandMods(),
    };
  }

  it('un voisin ne peut pas voter l Pêcheur', () => {
    const s = gsForVote(roster());
    expect(isVotableTarget(s, 'left', 'pecheur')).toBe(false);
    expect(isVotableTarget(s, 'right', 'pecheur')).toBe(false);
  });

  it('un non-voisin peut voter l Pêcheur', () => {
    const s = gsForVote(roster());
    expect(isVotableTarget(s, 'far1', 'pecheur')).toBe(true);
    expect(isVotableTarget(s, 'far2', 'pecheur')).toBe(true);
  });

  it('l Pêcheur est ciblable/votable par tous SAUF ses 2 voisins', () => {
    const s = gsForVote(roster());
    const voters = s.players.filter((p) => p.id !== 'pecheur');
    const canVote = voters.filter((v) => isVotableTarget(s, v.id, 'pecheur')).map((v) => v.id);
    expect(canVote.sort()).toEqual(['far1', 'far2']); // seuls les non-voisins
  });
});
