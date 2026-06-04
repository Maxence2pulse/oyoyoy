// packages/engine/src/marchand.test.ts
import { describe, it, expect } from 'vitest';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { defaultIslandMods } from './gold.js';
import type { GameState, PlayerState, CharacterId, Faction } from './types.js';

/** Construit un PlayerState minimal. */
function P(id: string, character: CharacterId, gold: number, maxGold = 7, faction: Faction = 'PIRATE'): PlayerState {
  return { id, name: id, isBot: false, faction, character, gold, maxGold, alive: true };
}

/**
 * Gouverneur (NOBLE) vivant et ENDORMI pour empecher une victoire immediate et
 * ne pas interferer avec le scan d'appel du Jour.
 */
function noble(): PlayerState {
  return { ...P('g1', 'gouverneur', 10, 10, 'NOBLE'), asleep: true };
}

/** Construit un GameState minimal en phase DECOUVERTE, ile sans effet (round 2). */
function gs(players: PlayerState[]): GameState {
  return {
    players,
    phase: 'DECOUVERTE',
    round: 2,
    awaiting: null,
    currentIsland: 'ile_deserte',
    vote: null,
    winner: null,
    rngSeed: 1,
    log: [],
    islandMods: defaultIslandMods(),
    pendingInterrupts: [],
  };
}

describe('Marchand — echange de Carte Personnage negocie en Navigation', () => {
  it('cas 1 : un Marchand vivant recoit une requete MARCHAND_OFFER a l entree de Navigation', () => {
    const m = P('mar', 'marchand', 5);
    const a1 = P('a1', 'oracle', 4);
    const s = advance(gs([m, a1, noble()]));

    expect(s.phase).toBe('NAVIGATION');
    expect(s.awaiting).toEqual({ type: 'MARCHAND_OFFER', playerId: 'mar' });
  });

  it('cas 1bis : apres la fenetre Moine (SKIP), on atteint la fenetre Marchand', () => {
    const moine = P('mo', 'moine', 5);
    const m = P('mar', 'marchand', 5);
    const a1 = P('a1', 'oracle', 4);
    const s = advance(gs([moine, m, a1, noble()]));

    expect(s.awaiting).toEqual({ type: 'MOINE_GIVE', playerId: 'mo' });
    const { state } = applyAction(s, { type: 'MOINE_SKIP', playerId: 'mo' });
    expect(state.awaiting).toEqual({ type: 'MARCHAND_OFFER', playerId: 'mar' });
  });

  it('cas 2 : enumerate propose MARCHAND_SKIP + un MARCHAND_PROPOSE par cible vivante != lui, != Gouverneur', () => {
    const m = P('mar', 'marchand', 5);
    const t1 = P('t1', 'oracle', 4);
    const t2 = P('t2', 'sirene', 4);
    const s = advance(gs([m, t1, t2, noble()]));

    const acts = enumerateLegalActions(s, 'mar');
    expect(acts).toContainEqual({ type: 'MARCHAND_SKIP', playerId: 'mar' });
    expect(acts).toContainEqual({ type: 'MARCHAND_PROPOSE', playerId: 'mar', targetId: 't1', amount: 1 });
    expect(acts).toContainEqual({ type: 'MARCHAND_PROPOSE', playerId: 'mar', targetId: 't2', amount: 1 });
    // Pas a lui-meme, pas au Gouverneur.
    expect(acts.some((a) => a.type === 'MARCHAND_PROPOSE' && a.targetId === 'mar')).toBe(false);
    expect(acts.some((a) => a.type === 'MARCHAND_PROPOSE' && a.targetId === 'g1')).toBe(false);
  });

  it('cas 3 : MARCHAND_PROPOSE pose MARCHAND_RESPOND a la CIBLE (enumerate : ACCEPT/REFUSE)', () => {
    const m = P('mar', 'marchand', 5);
    const t1 = P('t1', 'oracle', 4);
    const s = advance(gs([m, t1, noble()]));

    const { state } = applyAction(s, { type: 'MARCHAND_PROPOSE', playerId: 'mar', targetId: 't1', amount: 2 });
    expect(state.awaiting).toEqual({ type: 'MARCHAND_RESPOND', playerId: 't1', fromId: 'mar', amount: 2 });

    // L'enumeration est faite pour la CIBLE.
    const acts = enumerateLegalActions(state, 't1');
    expect(acts).toContainEqual({ type: 'MARCHAND_ANSWER', playerId: 't1', accept: true });
    expect(acts).toContainEqual({ type: 'MARCHAND_ANSWER', playerId: 't1', accept: false });
    // Le Marchand n'a aucune action a ce stade.
    expect(enumerateLegalActions(state, 'mar')).toEqual([]);
  });

  it('cas 4 : ACCEPT -> or transfere, Cartes echangees, et le Marchand portant un actif Jour est appele', () => {
    const m = P('mar', 'marchand', 5);
    // La cible detient un actif de Jour (flibustier) : apres echange, le Marchand le porte.
    const t1 = P('t1', 'flibustier', 4);
    const s = advance(gs([m, t1, noble()]));

    const offered = applyAction(s, { type: 'MARCHAND_PROPOSE', playerId: 'mar', targetId: 't1', amount: 2 });
    const { state, events } = applyAction(offered.state, { type: 'MARCHAND_ANSWER', playerId: 't1', accept: true });

    // Or transfere (Marchand -2, cible +2).
    expect(state.players.find((p) => p.id === 'mar')!.gold).toBe(3);
    expect(state.players.find((p) => p.id === 't1')!.gold).toBe(6);
    // Cartes echangees.
    expect(state.players.find((p) => p.id === 'mar')!.character).toBe('flibustier');
    expect(state.players.find((p) => p.id === 't1')!.character).toBe('marchand');
    expect(events).toContainEqual({ type: 'PERSONA_TRADED', marchandId: 'mar', targetId: 't1', amount: 2 });
    // Fenetre Marchand close, scan du Jour : le Marchand (flibustier) est appele.
    expect(state.awaiting).toMatchObject({ type: 'ABILITY', playerId: 'mar', character: 'flibustier' });
  });

  it('cas 5 : REFUSE -> TRADE_REFUSED, aucun echange, fenetre close', () => {
    const m = P('mar', 'marchand', 5);
    const t1 = P('t1', 'flibustier', 4);
    const s = advance(gs([m, t1, noble()]));

    const offered = applyAction(s, { type: 'MARCHAND_PROPOSE', playerId: 'mar', targetId: 't1', amount: 2 });
    const { state, events } = applyAction(offered.state, { type: 'MARCHAND_ANSWER', playerId: 't1', accept: false });

    // Aucun or ni Carte echange.
    expect(state.players.find((p) => p.id === 'mar')!.gold).toBe(5);
    expect(state.players.find((p) => p.id === 't1')!.gold).toBe(4);
    expect(state.players.find((p) => p.id === 'mar')!.character).toBe('marchand');
    expect(state.players.find((p) => p.id === 't1')!.character).toBe('flibustier');
    expect(events).toContainEqual({ type: 'TRADE_REFUSED', marchandId: 'mar', targetId: 't1' });
    // Fenetre close : le Jour reprend (la cible flibustier est appelee).
    expect(state.awaiting?.type).not.toBe('MARCHAND_OFFER');
    expect(state.awaiting?.type).not.toBe('MARCHAND_RESPOND');
    expect(state.awaiting).toMatchObject({ type: 'ABILITY', character: 'flibustier' });
  });

  it('cas 6 : MARCHAND_SKIP -> rien, on passe au scan du Jour', () => {
    const m = P('mar', 'marchand', 5);
    const t1 = P('t1', 'flibustier', 4);
    const s = advance(gs([m, t1, noble()]));

    const { state } = applyAction(s, { type: 'MARCHAND_SKIP', playerId: 'mar' });
    expect(state.players.find((p) => p.id === 'mar')!.gold).toBe(5);
    expect(state.players.find((p) => p.id === 'mar')!.character).toBe('marchand');
    expect(state.awaiting?.type).not.toBe('MARCHAND_OFFER');
    expect(state.awaiting).toMatchObject({ type: 'ABILITY', playerId: 't1', character: 'flibustier' });
  });

  it('cas 7 : le Gouverneur n est pas proposable (PROPOSE rejete)', () => {
    const m = P('mar', 'marchand', 5);
    const t1 = P('t1', 'oracle', 4);
    // Gouverneur reveille pour qu'il soit une cible vivante candidate, mais interdit.
    const gov = { ...P('g1', 'gouverneur', 10, 10, 'NOBLE' as Faction), asleep: false };
    // Ajout d'un Pirate vivant pour eviter une victoire (Gouverneur seul Noble vivant + ...).
    const s = advance(gs([m, t1, gov]));

    expect(() =>
      applyAction(s, { type: 'MARCHAND_PROPOSE', playerId: 'mar', targetId: 'g1', amount: 1 }),
    ).toThrow();
  });

  it('cas 8 : montant > or du Marchand rejete (throw)', () => {
    const m = P('mar', 'marchand', 5);
    const t1 = P('t1', 'oracle', 4);
    const s = advance(gs([m, t1, noble()]));

    expect(() =>
      applyAction(s, { type: 'MARCHAND_PROPOSE', playerId: 'mar', targetId: 't1', amount: 6 }),
    ).toThrow();
  });

  it('no-op : sans Marchand present, la Navigation ne pose aucune fenetre Marchand', () => {
    const a1 = P('a1', 'oracle', 4);
    const flib = P('f1', 'flibustier', 4);
    const s = advance(gs([a1, flib, noble()]));

    expect(s.awaiting?.type).not.toBe('MARCHAND_OFFER');
    expect(s.awaiting?.type).toBe('ABILITY');
  });

  it('amount=0 est accepte (echange gratuit propose) ; la cible peut accepter', () => {
    const m = P('mar', 'marchand', 5);
    const t1 = P('t1', 'oracle', 4);
    const s = advance(gs([m, t1, noble()]));

    const offered = applyAction(s, { type: 'MARCHAND_PROPOSE', playerId: 'mar', targetId: 't1', amount: 0 });
    expect(offered.state.awaiting).toEqual({ type: 'MARCHAND_RESPOND', playerId: 't1', fromId: 'mar', amount: 0 });
    const { state, events } = applyAction(offered.state, { type: 'MARCHAND_ANSWER', playerId: 't1', accept: true });
    expect(state.players.find((p) => p.id === 'mar')!.gold).toBe(5);
    expect(state.players.find((p) => p.id === 't1')!.gold).toBe(4);
    expect(state.players.find((p) => p.id === 'mar')!.character).toBe('oracle');
    expect(events).toContainEqual({ type: 'PERSONA_TRADED', marchandId: 'mar', targetId: 't1', amount: 0 });
  });
});
