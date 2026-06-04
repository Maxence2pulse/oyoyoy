// packages/engine/src/equipage.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { GameState, PlayerState } from './types.js';
import type { CharacterId } from '@oye/content';

/**
 * Etat de base : partie 7 joueurs stabilisee, factions/persos deterministes
 * (Gouverneur NOBLE vivant + persos neutres) pour eviter un game-over premature.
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
  // Factions mixtes pour eviter un game-over (deriveWinner) quand un joueur meurt.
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
 * Place l'etat dans une Phase Planche dont le vote est resolu (_planche_done),
 * sans awaiting : `advance` y entre, `resolveVoteIfReady` est vrai, et l'etape
 * Equipage Maudit se declenche. `deadIds` (ordre chronologique) sont marques morts.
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

describe('Equipage Maudit — socle + Offrande + Marque', () => {
  it('(1) apres une Planche letale, advance pose EQUIPAGE_MAUDIT_ACTION au dernier mort', () => {
    let s = baseState();
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    expect(s.awaiting).toEqual({ type: 'EQUIPAGE_MAUDIT_ACTION', playerId: 'p4' });
    // Pas de nouveau tour : on attend l'action.
    expect(s.phase).toBe('PLANCHE');
  });

  it('(2) enumere PASS + OFFRANDE par vivant (!= derniere offrande) + MARQUE par vivant >=2 or', () => {
    let s = baseState();
    // p2 a 1 or (Marque interdite), une derniere offrande sur p3.
    s.players.find((p) => p.id === 'p2')!.gold = 1;
    s._equipageLastOffrande = 'p3';
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    const acts = enumerateLegalActions(s, 'p4');
    expect(acts).toContainEqual({ type: 'EQUIPAGE_PASS', playerId: 'p4' });
    // Vivants : p0,p1,p2,p3,p5,p6 (p4 mort). Offrande exclut p3 (derniere cible).
    const offr = acts.filter((a) => a.type === 'EQUIPAGE_OFFRANDE').map((a) => (a as { targetId: string }).targetId).sort();
    expect(offr).toEqual(['p0', 'p1', 'p2', 'p5', 'p6']);
    // Marque : vivants avec >=2 or -> p2 (1 or) exclu.
    const marq = acts.filter((a) => a.type === 'EQUIPAGE_MARQUE').map((a) => (a as { targetId: string }).targetId).sort();
    expect(marq).toEqual(['p0', 'p1', 'p3', 'p5', 'p6']);
  });

  it('(3) OFFRANDE -> cible +1 (NEUTRAL), _equipageLastOffrande=cible, puis nouveau tour', () => {
    let s = baseState();
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    const before = s.players.find((p) => p.id === 'p0')!.gold;
    const { state, events } = applyAction(s, { type: 'EQUIPAGE_OFFRANDE', playerId: 'p4', targetId: 'p0' });
    expect(state.players.find((p) => p.id === 'p0')!.gold).toBe(before + 1);
    expect(state._equipageLastOffrande).toBe('p0');
    expect(events).toContainEqual({ type: 'EQUIPAGE_ACTION', action: 'OFFRANDE', playerId: 'p4' });
    // Nouveau tour : round incremente, awaiting nul ou nouvelle requete de Decouverte.
    expect(state.round).toBe(4);
    expect(state._equipageDone).toBe(false); // reinitialise au nouveau tour
  });

  it('(4) OFFRANDE ne peut pas re-cibler _equipageLastOffrande (exclue de l enumeration)', () => {
    let s = baseState();
    s._equipageLastOffrande = 'p0';
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    const acts = enumerateLegalActions(s, 'p4');
    const offr = acts.filter((a) => a.type === 'EQUIPAGE_OFFRANDE').map((a) => (a as { targetId: string }).targetId);
    expect(offr).not.toContain('p0');
  });

  it('(5) MARQUE -> cible -1 (avait >=2, finit >=1, jamais 0)', () => {
    let s = baseState();
    s.players.find((p) => p.id === 'p0')!.gold = 2;
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    const { state, events } = applyAction(s, { type: 'EQUIPAGE_MARQUE', playerId: 'p4', targetId: 'p0' });
    const target = state.players.find((p) => p.id === 'p0')!;
    expect(target.gold).toBe(1);
    expect(target.alive).toBe(true);
    expect(events).toContainEqual({ type: 'EQUIPAGE_ACTION', action: 'MARQUE', playerId: 'p4' });
    expect(state.round).toBe(4);
  });

  it('(6) MARQUE interdite sur une cible a 1 or (ne peut pas tuer)', () => {
    let s = baseState();
    s.players.find((p) => p.id === 'p0')!.gold = 1;
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    const acts = enumerateLegalActions(s, 'p4');
    const marq = acts.filter((a) => a.type === 'EQUIPAGE_MARQUE').map((a) => (a as { targetId: string }).targetId);
    expect(marq).not.toContain('p0');
    // L'application directe est aussi refusee.
    expect(() => applyAction(s, { type: 'EQUIPAGE_MARQUE', playerId: 'p4', targetId: 'p0' })).toThrow();
  });

  it('(7) PASS -> rien ne change (or), nouveau tour', () => {
    let s = baseState();
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    const goldBefore = s.players.map((p) => p.gold);
    const { state, events } = applyAction(s, { type: 'EQUIPAGE_PASS', playerId: 'p4' });
    expect(state.players.map((p) => p.gold)).toEqual(goldBefore);
    expect(events).toContainEqual({ type: 'EQUIPAGE_ACTION', action: 'PASS', playerId: 'p4' });
    expect(state.round).toBe(4);
  });

  it('(8) aucun mort -> pas d etape Equipage (startNextRound direct)', () => {
    let s = baseState();
    s = plancheResolved(s, []); // personne ne meurt
    s = advance(s);
    expect(s.awaiting?.type).not.toBe('EQUIPAGE_MAUDIT_ACTION');
    expect(s.round).toBe(4);
  });

  it('(9) tour 1 (pas de Planche) -> pas d Equipage', () => {
    // Une partie fraiche : tour 1 saute la Planche (NUIT round===1 -> startNextRound).
    let s = createGame({ seed: 5, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
    let guard = 0;
    while (s.round === 1 && s.phase !== 'TERMINE' && guard++ < 200) {
      const a = s.awaiting;
      if (!a) { s = advance(s); continue; }
      const legal = enumerateLegalActions(s, a.playerId);
      if (legal.length === 0) break;
      s = applyAction(s, legal[0]!).state;
      // Aucune requete Equipage ne doit apparaitre au tour 1.
      expect(s.awaiting?.type).not.toBe('EQUIPAGE_MAUDIT_ACTION');
    }
    expect(true).toBe(true);
  });

  it('(extra) declenchement une seule fois par tour : apres l action, re-entree -> startNextRound', () => {
    let s = baseState();
    s = plancheResolved(s, ['p4']);
    s = advance(s);
    expect(s.awaiting).toEqual({ type: 'EQUIPAGE_MAUDIT_ACTION', playerId: 'p4' });
    const { state } = applyAction(s, { type: 'EQUIPAGE_PASS', playerId: 'p4' });
    // L'Equipage ne se redeclenche pas : on est passe au tour suivant.
    expect(state.round).toBe(4);
    expect(state.awaiting?.type).not.toBe('EQUIPAGE_MAUDIT_ACTION');
  });

  it('(extra) dernierMort correct apres resurrection (le revenu vivant est saute)', () => {
    let s = baseState();
    // p4 meurt, puis p5 meurt : dernier mort = p5. On simule une "resurrection" de p5.
    s = plancheResolved(s, ['p4', 'p5']);
    s.players.find((p) => p.id === 'p5')!.alive = true; // p5 ressuscite
    s = advance(s);
    // Le dernier mort encore mort est p4.
    expect(s.awaiting).toEqual({ type: 'EQUIPAGE_MAUDIT_ACTION', playerId: 'p4' });
  });
});
