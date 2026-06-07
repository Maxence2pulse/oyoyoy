// packages/engine/src/navigateur.test.ts
import { describe, it, expect } from 'vitest';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { defaultIslandMods } from './gold.js';
import { createRng, roundSeed, ISLAND_SALT } from './rng.js';
import { ISLANDS } from '@oye/content';
import type { GameState, PlayerState } from './types.js';

function P(id: string, character: import('./types.js').CharacterId, gold: number, maxGold = 7, faction: import('./types.js').Faction = 'PIRATE'): PlayerState {
  return { id, name: id, isBot: false, faction, character, gold, maxGold, alive: true };
}

function noble(): PlayerState {
  return { ...P('g1', 'gouverneur', 10, 10, 'NOBLE'), asleep: true };
}

function gs(players: PlayerState[], seed = 3, round = 2): GameState {
  return {
    players,
    phase: 'DECOUVERTE',
    round,
    awaiting: null,
    currentIsland: null,
    vote: null,
    winner: null,
    rngSeed: seed,
    log: [],
    islandMods: defaultIslandMods(),
    pendingInterrupts: [],
  };
}

/** N premiers candidats distincts deterministes (memes que le moteur). */
function expectedCandidates(seed: number, round: number, n: number): string[] {
  const rng = createRng(roundSeed(seed, round, ISLAND_SALT));
  const out: string[] = [];
  for (let guard = 0; guard < 1000 && out.length < n; guard++) {
    const id = ISLANDS[rng.int(ISLANDS.length)]!.id;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

describe('Navigateur — re-tirage payant de la Carte Ile (effet differe)', () => {
  it('cas 1 : Navigateur vivant >1 or -> advance pose NAVIGATEUR_REDRAW, effet non applique', () => {
    const nav = P('n1', 'navigateur', 5);
    const s = advance(gs([nav, noble()], 1304, 2));

    const [primary] = expectedCandidates(1304, 2, 1);
    expect(primary).toBe('mauvais_oeil');
    expect(s.awaiting).toEqual({ type: 'NAVIGATEUR_REDRAW', playerId: 'n1' });
    expect(s.phase).toBe('DECOUVERTE');
    expect(s.currentIsland).toBe('mauvais_oeil');
    // Effet (mauvais_oeil => islandMods.extraLossPerLoss) pas encore applique.
    expect(s.islandMods?.extraLossPerLoss).toBe(0);
  });

  it('cas 1b : enumerate propose redraw=false et redraw=true', () => {
    const s = advance(gs([P('n1', 'navigateur', 5), noble()], 1304, 2));
    const acts = enumerateLegalActions(s, 'n1');
    expect(acts).toEqual([
      { type: 'NAVIGATEUR_DECISION', playerId: 'n1', redraw: false },
      { type: 'NAVIGATEUR_DECISION', playerId: 'n1', redraw: true },
    ]);
  });

  it('cas 2 : redraw=true -> -1 or, currentIsland remplace (ISLAND_REDRAWN), puis effet applique', () => {
    const nav = P('n1', 'navigateur', 5);
    const flib = P('f1', 'flibustier', 4); // actif Jour : advance s arrete en NAVIGATION
    const s = advance(gs([nav, flib, noble()], 1304, 2));
    const [, second] = expectedCandidates(1304, 2, 2); // remplacant = kraken_affame

    const { state, events } = applyAction(s, { type: 'NAVIGATEUR_DECISION', playerId: 'n1', redraw: true });
    expect(state.players.find((p) => p.id === 'n1')!.gold).toBe(4); // -1
    expect(events).toContainEqual({ type: 'ISLAND_REDRAWN', islandId: second, byPlayerId: 'n1' });
    expect(state.currentIsland).toBe(second);
    expect(second).toBe('kraken_affame');
    // kraken_affame : islandMods.doublePlanche => effet applique.
    expect(state.islandMods?.doublePlanche).toBe(true);
    expect(state.phase).toBe('NAVIGATION');
  });

  it('cas 3 : redraw=false -> ile courante appliquee telle quelle', () => {
    const nav = P('n1', 'navigateur', 5);
    const flib = P('f1', 'flibustier', 4);
    const s = advance(gs([nav, flib, noble()], 1304, 2));

    const { state } = applyAction(s, { type: 'NAVIGATEUR_DECISION', playerId: 'n1', redraw: false });
    expect(state.players.find((p) => p.id === 'n1')!.gold).toBe(5); // pas de cout
    expect(state.currentIsland).toBe('mauvais_oeil');
    expect(state.islandMods?.extraLossPerLoss).toBe(1); // effet de mauvais_oeil applique
    expect(state.phase).toBe('NAVIGATION');
  });

  it('cas 4 : Navigateur a <=1 or -> pas de requete (ne peut payer), effet primaire applique', () => {
    const nav = P('n1', 'navigateur', 1);
    const flib = P('f1', 'flibustier', 4);
    const s = advance(gs([nav, flib, noble()], 1304, 2));

    expect(s.awaiting?.type).not.toBe('NAVIGATEUR_REDRAW');
    expect(s.phase).toBe('NAVIGATION');
    // L effet de l ile primaire est applique directement.
    expect(s.currentIsland).toBe('mauvais_oeil');
    expect(s.islandMods?.extraLossPerLoss).toBe(1);
  });

  it('cas 5 : sans Navigateur -> identique a l actuel (ile + effet, pas de requete)', () => {
    const flib = P('f1', 'flibustier', 4);
    const s = advance(gs([flib, noble()], 1304, 2));
    expect(s.awaiting?.type).not.toBe('NAVIGATEUR_REDRAW');
    expect(s.currentIsland).toBe('mauvais_oeil');
    expect(s.islandMods?.extraLossPerLoss).toBe(1);
  });

  it('throw : redraw=true alors que le Navigateur n a qu 1 or (garde de l application)', () => {
    // On force un etat directement sur la requete NAVIGATEUR_REDRAW avec 1 or
    // pour exercer la garde de applyNavigateur (advance ne pose jamais cette
    // requete a <=1 or, mais l application doit refuser un redraw illegal).
    const nav = P('n1', 'navigateur', 1);
    const forced: GameState = {
      ...gs([nav, noble()], 1304, 2),
      currentIsland: 'mauvais_oeil',
      _islandStage: 'NAV',
      _islandCandidates: ['mauvais_oeil'],
      awaiting: { type: 'NAVIGATEUR_REDRAW', playerId: 'n1' },
    };
    expect(() => applyAction(forced, { type: 'NAVIGATEUR_DECISION', playerId: 'n1', redraw: true })).toThrow();
  });
});

describe('Cartographe + Navigateur ensemble — ordre CARTO puis NAV', () => {
  it('CARTO d abord, puis NAV : le Navigateur peut re-tirer l ile choisie par le Cartographe', () => {
    const carto = P('c1', 'cartographe', 5);
    const nav = P('n1', 'navigateur', 5);
    const flib = P('f1', 'flibustier', 4);
    const s = advance(gs([carto, nav, flib, noble()], 7, 2));

    // 1) Etape Cartographe en premier.
    expect(s.awaiting?.type).toBe('CARTOGRAPHE_CHOOSE');
    const cands = expectedCandidates(7, 2, 2);
    const c1 = cands[0]!;
    const c2 = cands[1]!;

    // 2) Le Cartographe choisit le 2e candidat -> on passe a l etape Navigateur.
    const r1 = applyAction(s, { type: 'CARTOGRAPHE_PICK', playerId: 'c1', islandId: c2 });
    expect(r1.state.awaiting).toEqual({ type: 'NAVIGATEUR_REDRAW', playerId: 'n1' });
    expect(r1.state.currentIsland).toBe(c2);
    // Effet pas encore applique (toujours en DECOUVERTE).
    expect(r1.state.phase).toBe('DECOUVERTE');

    // 3) Le Navigateur conserve (redraw=false) -> effet de c2 applique.
    const r2 = applyAction(r1.state, { type: 'NAVIGATEUR_DECISION', playerId: 'n1', redraw: false });
    expect(r2.state.currentIsland).toBe(c2);
    expect(r2.state.phase).toBe('NAVIGATION');
    // Determinisme : c1 reste le primaire.
    expect(c1).toBe('coffre_tresor');
  });

  it('le Navigateur re-tire APRES le choix Cartographe : nouveau candidat distinct des 2 deja vus', () => {
    const carto = P('c1', 'cartographe', 5);
    const nav = P('n1', 'navigateur', 5);
    const flib = P('f1', 'flibustier', 4);
    const s = advance(gs([carto, nav, flib, noble()], 7, 2));
    const cands = expectedCandidates(7, 2, 3); // primaire, carto, navigateur

    const r1 = applyAction(s, { type: 'CARTOGRAPHE_PICK', playerId: 'c1', islandId: cands[1]! });
    const r2 = applyAction(r1.state, { type: 'NAVIGATEUR_DECISION', playerId: 'n1', redraw: true });
    expect(r2.state.currentIsland).toBe(cands[2]);
    expect(r2.events).toContainEqual({ type: 'ISLAND_REDRAWN', islandId: cands[2]!, byPlayerId: 'n1' });
    expect(r2.state.phase).toBe('NAVIGATION');
  });
});
