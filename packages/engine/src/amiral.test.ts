// packages/engine/src/amiral.test.ts
import { describe, it, expect } from 'vitest';
import { defaultIslandMods } from './gold.js';
import { applyAbility, enumerateAbilityActions } from './abilities.js';
import { isVotableTarget } from './voting.js';
import { areNeighbors, amiralImmuneFrom } from './board.js';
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
 * Sieges : [voisinGauche(flib), amiral, voisinDroit(med), loin1(flib2), loin2].
 * L'Amiral est en index 1 : ses voisins sont index 0 et index 2.
 * Les index 3 et 4 ne sont PAS voisins de l'Amiral.
 */
function roster(): PlayerState[] {
  return [
    P('left', 'flibustier'), //   index 0 : voisin gauche de l'Amiral
    P('amiral', 'amiral'), //     index 1 : l'Amiral
    P('right', 'medecin'), //     index 2 : voisin droit de l'Amiral
    P('far1', 'flibustier'), //   index 3 : NON voisin
    P('far2', 'oracle'), //       index 4 : NON voisin (et voisin de 'left' via le cercle)
  ];
}

describe('Amiral — helpers de voisinage/immunite', () => {
  it('areNeighbors reconnait les deux voisins de siege', () => {
    const s = gsWithAbility(roster(), 'left', 'flibustier');
    expect(areNeighbors(s, 'left', 'amiral')).toBe(true); // voisin gauche
    expect(areNeighbors(s, 'right', 'amiral')).toBe(true); // voisin droit
    expect(areNeighbors(s, 'far1', 'amiral')).toBe(false);
  });

  it('amiralImmuneFrom est directionnel : protege l Amiral de ses voisins seulement', () => {
    const s = gsWithAbility(roster(), 'left', 'flibustier');
    expect(amiralImmuneFrom(s, 'left', 'amiral')).toBe(true);
    expect(amiralImmuneFrom(s, 'far1', 'amiral')).toBe(false);
    // Sens inverse : l'Amiral ciblant un voisin n'est pas restreint.
    expect(amiralImmuneFrom(s, 'amiral', 'left')).toBe(false);
  });

  it('un Amiral mort n est plus immunise', () => {
    const players = roster();
    players[1]!.alive = false;
    const s = gsWithAbility(players, 'left', 'flibustier');
    expect(amiralImmuneFrom(s, 'left', 'amiral')).toBe(false);
  });
});

describe('Amiral — immunite aux capacites des voisins', () => {
  it('un voisin (Flibustier) ne peut pas cibler l Amiral : absent de l enumeration', () => {
    const s = gsWithAbility(roster(), 'left', 'flibustier');
    const acts = enumerateAbilityActions(s);
    const targets = acts.filter((a) => a.type === 'FLIBUSTIER_SHOOT').map((a) => (a as { targetId: string }).targetId);
    expect(targets).not.toContain('amiral');
    // mais peut cibler les autres
    expect(targets).toContain('right');
    expect(targets).toContain('far1');
  });

  it('un voisin (Flibustier) ne peut pas tirer sur l Amiral : applyAbility rejette', () => {
    const s = gsWithAbility(roster(), 'left', 'flibustier');
    expect(() => applyAbility(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'left', character: 'flibustier', targetId: 'amiral' })).toThrow();
  });

  it('un NON voisin (Flibustier) PEUT cibler l Amiral : present et applique', () => {
    const s = gsWithAbility(roster(), 'far1', 'flibustier');
    const acts = enumerateAbilityActions(s);
    const targets = acts.filter((a) => a.type === 'FLIBUSTIER_SHOOT').map((a) => (a as { targetId: string }).targetId);
    expect(targets).toContain('amiral');
    const before = s.players.find((p) => p.id === 'amiral')!.gold;
    applyAbility(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'far1', character: 'flibustier', targetId: 'amiral' });
    expect(s.players.find((p) => p.id === 'amiral')!.gold).toBe(Math.max(0, before - 3));
  });

  it('un voisin Medecin ne peut pas soigner l Amiral (decision #20 : meme les capacites benefiques)', () => {
    // 'right' (medecin, index 2) est voisin de l'Amiral.
    const s = gsWithAbility(roster(), 'right', 'medecin');
    const acts = enumerateAbilityActions(s);
    const targets = acts.filter((a) => a.type === 'MEDECIN_HEAL').map((a) => (a as { targetId: string }).targetId);
    expect(targets).not.toContain('amiral');
    expect(() => applyAbility(s, { type: 'MEDECIN_HEAL', playerId: 'right', character: 'medecin', targetId: 'amiral' })).toThrow();
  });

  it('la Canonniere voisine exclut les trios contenant l Amiral', () => {
    // Canonniere en index 4 (far2) -> voisine de 'left'(0) et 'far1'(3), PAS de l'Amiral.
    // On place plutot la Canonniere en 'right'(2), voisine de l'Amiral(1).
    const players = roster();
    players[2] = P('right', 'canonniere');
    const s = gsWithAbility(players, 'right', 'canonniere');
    const acts = enumerateAbilityActions(s).filter((a) => a.type === 'CANONNIERE_FIRE');
    for (const a of acts) {
      expect((a as { targetIds: string[] }).targetIds).not.toContain('amiral');
    }
    // Un trio contenant l'Amiral doit etre rejete par applyAbility.
    expect(() =>
      applyAbility(s, { type: 'CANONNIERE_FIRE', playerId: 'right', character: 'canonniere', targetIds: ['left', 'amiral', 'right'] }),
    ).toThrow();
  });
});

describe('Amiral — immunite aux votes des voisins', () => {
  function gsForVote(players: PlayerState[]): GameState {
    return {
      players, phase: 'PLANCHE', round: 2, awaiting: null, currentIsland: null,
      vote: { voters: [], ballots: {}, cost: 1 }, winner: null, rngSeed: 1, log: [],
      islandMods: defaultIslandMods(),
    };
  }

  it('un voisin ne peut pas voter l Amiral', () => {
    const s = gsForVote(roster());
    expect(isVotableTarget(s, 'left', 'amiral')).toBe(false);
    expect(isVotableTarget(s, 'right', 'amiral')).toBe(false);
  });

  it('un non-voisin peut voter l Amiral', () => {
    const s = gsForVote(roster());
    expect(isVotableTarget(s, 'far1', 'amiral')).toBe(true);
    expect(isVotableTarget(s, 'far2', 'amiral')).toBe(true);
  });

  it('l Amiral est ciblable/votable par tous SAUF ses 2 voisins', () => {
    const s = gsForVote(roster());
    const voters = s.players.filter((p) => p.id !== 'amiral');
    const canVote = voters.filter((v) => isVotableTarget(s, v.id, 'amiral')).map((v) => v.id);
    expect(canVote.sort()).toEqual(['far1', 'far2']); // seuls les non-voisins
  });
});
