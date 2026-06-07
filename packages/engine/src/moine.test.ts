// packages/engine/src/moine.test.ts
import { describe, it, expect } from 'vitest';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { defaultIslandMods } from './gold.js';
import type { GameState, PlayerState } from './types.js';

/** Construit un PlayerState minimal. */
function P(id: string, character: import('./types.js').CharacterId, gold: number, maxGold = 7, faction: import('./types.js').Faction = 'PIRATE'): PlayerState {
  return { id, name: id, isBot: false, faction, character, gold, maxGold, alive: true };
}

/**
 * Gouverneur (NOBLE) vivant et ENDORMI pour empecher une victoire immediate
 * (sinon "Gouverneur mort + Pirate vivant" => victoire Pirate des l entree).
 * Endormi => saute par le scan d appel du Jour, donc n interfere pas avec les
 * assertions sur la 1re requete ABILITY (le Flibustier).
 */
function noble(): PlayerState {
  return { ...P('g1', 'gouverneur', 10, 10, 'NOBLE'), asleep: true };
}

/** Construit un GameState minimal en phase DECOUVERTE, ile deja tiree (round 2). */
function gs(players: PlayerState[]): GameState {
  return {
    players,
    phase: 'DECOUVERTE',
    round: 2,
    awaiting: null,
    currentIsland: 'ile_deserte', // ile sans effet : la sous-machine DECOUVERTE l'applique (no-op)
    vote: null,
    winner: null,
    rngSeed: 1,
    log: [],
    islandMods: defaultIslandMods(),
    pendingInterrupts: [],
  };
}

describe('Moine des Recifs — fenetre de don a l entree de Navigation', () => {
  it('cas 1 : un Moine vivant recoit une requete MOINE_GIVE a l entree de Navigation', () => {
    const moine = P('mo', 'moine', 5);
    const autre = P('a1', 'flibustier', 4);
    const s = advance(gs([moine, autre, noble()]));

    expect(s.awaiting).toEqual({ type: 'MOINE_GIVE', playerId: 'mo' });
    expect(s.phase).toBe('NAVIGATION');
  });

  it('cas 2 : enumerate propose MOINE_SKIP + un MOINE_GIVE_ACTION par beneficiaire vivant != lui', () => {
    const moine = P('mo', 'moine', 5);
    const b1 = P('b1', 'flibustier', 4);
    const b2 = P('b2', 'oracle', 4);
    const s = advance(gs([moine, b1, b2, noble()]));

    const acts = enumerateLegalActions(s, 'mo');
    expect(acts).toContainEqual({ type: 'MOINE_SKIP', playerId: 'mo' });
    expect(acts).toContainEqual({ type: 'MOINE_GIVE_ACTION', playerId: 'mo', targetId: 'b1', amount: 5 });
    expect(acts).toContainEqual({ type: 'MOINE_GIVE_ACTION', playerId: 'mo', targetId: 'b2', amount: 5 });
    // Pas de don a lui-meme.
    expect(acts.some((a) => a.type === 'MOINE_GIVE_ACTION' && a.targetId === 'mo')).toBe(false);
  });

  it('cas 3 : MOINE_GIVE_ACTION amount=3 -> Moine -3, beneficiaire +3 (transfert NEUTRAL)', () => {
    const moine = P('mo', 'moine', 5);
    const b1 = P('b1', 'flibustier', 4);
    const s = advance(gs([moine, b1, noble()]));

    const { state, events } = applyAction(s, { type: 'MOINE_GIVE_ACTION', playerId: 'mo', targetId: 'b1', amount: 3 });
    expect(state.players.find((p) => p.id === 'mo')!.gold).toBe(2);
    expect(state.players.find((p) => p.id === 'b1')!.gold).toBe(7);
    expect(events).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'moine', playerId: 'mo' });
    expect(events).toContainEqual({ type: 'GOLD_CHANGED', playerId: 'mo', delta: -3, gold: 2 });
    expect(events).toContainEqual({ type: 'GOLD_CHANGED', playerId: 'b1', delta: 3, gold: 7, byPlayerId: 'mo' });
  });

  it('cas 4 : MOINE_SKIP -> rien, on passe a l appel du Jour', () => {
    const moine = P('mo', 'moine', 5);
    const b1 = P('b1', 'flibustier', 4); // actif Jour
    const s = advance(gs([moine, b1, noble()]));

    const { state } = applyAction(s, { type: 'MOINE_SKIP', playerId: 'mo' });
    // Aucun or echange.
    expect(state.players.find((p) => p.id === 'mo')!.gold).toBe(5);
    expect(state.players.find((p) => p.id === 'b1')!.gold).toBe(4);
    // La fenetre Moine est close ; on est passe au scan du Jour.
    expect(state.awaiting?.type).not.toBe('MOINE_GIVE');
  });

  it('cas 5 : montant > or du Moine -> rejete (throw)', () => {
    const moine = P('mo', 'moine', 5);
    const b1 = P('b1', 'flibustier', 4);
    const s = advance(gs([moine, b1, noble()]));

    expect(() =>
      applyAction(s, { type: 'MOINE_GIVE_ACTION', playerId: 'mo', targetId: 'b1', amount: 6 }),
    ).toThrow();
  });

  it('cas 6 : apres la fenetre Moine, la machine pose la 1re requete ABILITY du Jour', () => {
    const moine = P('mo', 'moine', 5);
    const flib = P('f1', 'flibustier', 4); // actif de Jour
    const s = advance(gs([moine, flib, noble()]));

    const { state } = applyAction(s, { type: 'MOINE_SKIP', playerId: 'mo' });
    expect(state.awaiting?.type).toBe('ABILITY');
    expect(state.awaiting).toMatchObject({ playerId: 'f1', character: 'flibustier' });
  });

  it('no-op : sans Moine present, la Navigation ne pose aucune fenetre (scan du Jour direct)', () => {
    const flib = P('f1', 'flibustier', 4);
    const autre = P('a1', 'oracle', 4);
    const s = advance(gs([flib, autre, noble()]));

    expect(s.awaiting?.type).not.toBe('MOINE_GIVE');
    expect(s.awaiting?.type).toBe('ABILITY');
  });

  it('amount=0 est accepte (equivaut a passer) et n emet pas PASSIVE_TRIGGERED', () => {
    const moine = P('mo', 'moine', 5);
    const b1 = P('b1', 'flibustier', 4);
    const s = advance(gs([moine, b1, noble()]));

    const { state, events } = applyAction(s, { type: 'MOINE_GIVE_ACTION', playerId: 'mo', targetId: 'b1', amount: 0 });
    expect(state.players.find((p) => p.id === 'mo')!.gold).toBe(5);
    expect(events.some((e) => e.type === 'PASSIVE_TRIGGERED')).toBe(false);
    expect(state.awaiting?.type).not.toBe('MOINE_GIVE');
  });
});
