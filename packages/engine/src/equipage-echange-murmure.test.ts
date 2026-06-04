// packages/engine/src/equipage-echange-murmure.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { GameState, PlayerState } from './types.js';
import type { CharacterId } from '@oye/content';

/**
 * Etat de base : partie 7 joueurs stabilisee avec des persos et factions
 * deterministes. Le Gouverneur (p1) est un NOBLE pour eviter le game-over.
 */
function baseState(): GameState {
  let s = createGame({ seed: 1, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s);
  s.awaiting = null;
  s.pendingInterrupts = [];
  const set = (i: number, character: CharacterId, faction: PlayerState['faction']) => {
    const p = s.players[i]!;
    p.character = character;
    p.faction = faction;
    p.alive = true;
    p.gold = 5;
    p.maxGold = 10;
  };
  // Factions mixtes pour eviter un game-over quand un joueur meurt.
  set(0, 'medecin', 'NOBLE');
  set(1, 'gouverneur', 'NOBLE');
  set(2, 'cuistot', 'NOBLE');
  set(3, 'charmeur', 'NOBLE');
  set(4, 'oracle', 'PIRATE');
  set(5, 'banquier', 'PIRATE');
  set(6, 'moine', 'PIRATE');
  return s;
}

/**
 * Place l'etat dans une Phase Planche dont le vote est resolu, puis advance :
 * si des morts existent, `advance` pose EQUIPAGE_MAUDIT_ACTION au dernier mort.
 */
function plancheResolved(s: GameState, deadIds: string[]): GameState {
  s.round = 3;
  s.phase = 'PLANCHE';
  s.vote = { voters: [], ballots: {}, cost: 1 };
  s._planche_done = true;
  s._declined = [];
  s._plancheCount = 0;
  s.awaiting = null;
  s.deathOrder = [...(s.deathOrder ?? [])];
  for (const id of deadIds) {
    const p = s.players.find((q) => q.id === id)!;
    p.alive = false;
    s.deathOrder.push(id);
  }
  return s;
}

describe('Equipage Maudit — Echange Obscur + Murmure des Profondeurs', () => {
  it('(1) enumerate propose EQUIPAGE_ECHANGE par paire de vivants hors Gouverneur', () => {
    let s = baseState();
    // p4 mort -> dernier mort. Vivants hors Gouverneur (p1) : p0,p2,p3,p5,p6.
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    expect(s.awaiting).toEqual({ type: 'EQUIPAGE_MAUDIT_ACTION', playerId: 'p4' });
    const acts = enumerateLegalActions(s, 'p4');
    const echanges = acts.filter((a) => a.type === 'EQUIPAGE_ECHANGE');
    // 5 vivants hors Gouverneur -> C(5,2) = 10 paires
    expect(echanges.length).toBe(10);
    // Chaque paire contient uniquement des non-Gouverneurs.
    for (const e of echanges) {
      expect(e).toMatchObject({ type: 'EQUIPAGE_ECHANGE', playerId: 'p4' });
      const { aId, bId } = e as { aId: string; bId: string };
      expect(aId).not.toBe('p1');
      expect(bId).not.toBe('p1');
      expect(aId).not.toBe(bId);
    }
  });

  it('(2) EQUIPAGE_ECHANGE permute les Cartes Personnage de a et b (PERSONA_SWAPPED), nouveau tour', () => {
    let s = baseState();
    // p0=medecin, p2=cuistot avant l'echange.
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    const charA0 = s.players.find((p) => p.id === 'p0')!.character;
    const charB0 = s.players.find((p) => p.id === 'p2')!.character;
    const { state, events } = applyAction(s, { type: 'EQUIPAGE_ECHANGE', playerId: 'p4', aId: 'p0', bId: 'p2' });
    // Verification de l'echange.
    expect(state.players.find((p) => p.id === 'p0')!.character).toBe(charB0);
    expect(state.players.find((p) => p.id === 'p2')!.character).toBe(charA0);
    // Event PERSONA_SWAPPED emis.
    expect(events).toContainEqual({ type: 'PERSONA_SWAPPED', playerA: 'p0', playerB: 'p2' });
    // Event EQUIPAGE_ACTION emis.
    expect(events).toContainEqual({ type: 'EQUIPAGE_ACTION', action: 'ECHANGE', playerId: 'p4' });
    // Nouveau tour.
    expect(state.round).toBe(4);
    expect(state._equipageDone).toBe(false); // reinitialise au nouveau tour
  });

  it('(3) le Gouverneur n est jamais propose pour l Echange', () => {
    let s = baseState();
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    const acts = enumerateLegalActions(s, 'p4');
    const echanges = acts.filter((a) => a.type === 'EQUIPAGE_ECHANGE') as Array<{ aId: string; bId: string }>;
    for (const { aId, bId } of echanges) {
      // p1 est le Gouverneur, il ne doit jamais apparaitre.
      expect(aId).not.toBe('p1');
      expect(bId).not.toBe('p1');
    }
    // Et l'application directe avec le Gouverneur est refusee.
    expect(() =>
      applyAction(s, { type: 'EQUIPAGE_ECHANGE', playerId: 'p4', aId: 'p1', bId: 'p0' })
    ).toThrow();
  });

  it('(4) enumerate propose EQUIPAGE_MURMURE par (viewer vivant, about vivant != viewer)', () => {
    let s = baseState();
    // p4 mort -> dernier mort. Vivants : p0,p1,p2,p3,p5,p6 (6 joueurs).
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    const acts = enumerateLegalActions(s, 'p4');
    const murmures = acts.filter((a) => a.type === 'EQUIPAGE_MURMURE');
    // 6 vivants × 5 autres vivants = 30 combinaisons (viewer,about)
    expect(murmures.length).toBe(30);
    for (const m of murmures) {
      const { viewerId, aboutId } = m as { viewerId: string; aboutId: string };
      expect(viewerId).not.toBe(aboutId);
      // Viewer et about doivent etre parmi les vivants.
      const viewer = s.players.find((p) => p.id === viewerId);
      const about = s.players.find((p) => p.id === aboutId);
      expect(viewer?.alive).toBe(true);
      expect(about?.alive).toBe(true);
    }
  });

  it('(5) EQUIPAGE_MURMURE emet un event prive FACTION_PEEKED {playerId: viewer, aboutId, faction}', () => {
    let s = baseState();
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    // p0 (viewer=NOBLE) consulte la faction de p5 (banquier PIRATE).
    const aboutFaction = s.players.find((p) => p.id === 'p5')!.faction;
    const { events } = applyAction(s, { type: 'EQUIPAGE_MURMURE', playerId: 'p4', viewerId: 'p0', aboutId: 'p5' });
    expect(events).toContainEqual({ type: 'FACTION_PEEKED', playerId: 'p0', aboutId: 'p5', faction: aboutFaction });
    expect(events).toContainEqual({ type: 'EQUIPAGE_ACTION', action: 'MURMURE', playerId: 'p4' });
  });

  it('(6) Echange impossible (<2 vivants hors Gouverneur) : non propose mais PASS et autres actions restent', () => {
    let s = baseState();
    // On veut exactement 1 vivant non-Gouverneur + le Gouverneur vivant, et p4 mort.
    // Pour eviter un game-over, il faut au moins 1 NOBLE et 1 PIRATE vivant.
    // p0=medecin NOBLE, p1=gouverneur NOBLE -> modifier p0 en PIRATE pour garder les 2 factions.
    s.players.find((p) => p.id === 'p0')!.faction = 'PIRATE';
    // Marquer p2,p3,p5,p6 morts (dans deathOrder) avant p4 -> dernier mort = p4.
    s.deathOrder = ['p2', 'p3', 'p5', 'p6'];
    for (const id of ['p2', 'p3', 'p5', 'p6']) {
      s.players.find((p) => p.id === id)!.alive = false;
    }
    // plancheResolved marque p4 mort et l'ajoute en dernier dans deathOrder.
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    expect(s.awaiting).toEqual({ type: 'EQUIPAGE_MAUDIT_ACTION', playerId: 'p4' });
    const acts = enumerateLegalActions(s, 'p4');
    // Aucun EQUIPAGE_ECHANGE (1 seul vivant non-Gouverneur = p0).
    expect(acts.filter((a) => a.type === 'EQUIPAGE_ECHANGE')).toHaveLength(0);
    // PASS toujours present.
    expect(acts).toContainEqual({ type: 'EQUIPAGE_PASS', playerId: 'p4' });
    // p0 et p1 sont vivants : 2 vivants -> 2 Murmures (viewer=p0 about=p1, viewer=p1 about=p0).
    const murmures = acts.filter((a) => a.type === 'EQUIPAGE_MURMURE');
    expect(murmures.length).toBe(2);
  });

  it('Murmure : une cible (about) morte est rejetee (garde apply)', () => {
    let s = baseState();
    s = plancheResolved(s, ['p4']); // p4 mort = dernier mort (le decideur)
    s = advance(s);
    expect(s.awaiting).toEqual({ type: 'EQUIPAGE_MAUDIT_ACTION', playerId: 'p4' });
    // Murmurer sur un mort (p4) doit lever une erreur : about doit etre vivant.
    expect(() =>
      applyAction(s, { type: 'EQUIPAGE_MURMURE', playerId: 'p4', viewerId: 'p0', aboutId: 'p4' }),
    ).toThrow('Murmure : cible invalide');
  });
});
