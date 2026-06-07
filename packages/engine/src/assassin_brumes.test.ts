// packages/engine/src/assassin_brumes.test.ts
import { describe, it, expect } from 'vitest';
import { defaultIslandMods } from './gold.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { PlayerState, GameState, CharacterId } from './types.js';

function P(id: string, character: CharacterId, gold = 5, maxGold = 7): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character, gold, maxGold, alive: true };
}

/** NUIT avec une requete ABILITY pour le Flibustier `shooterId`. */
function gsFlibustier(players: PlayerState[], shooterId: string): GameState {
  return {
    players, phase: 'NUIT', round: 2,
    awaiting: { type: 'ABILITY', playerId: shooterId, character: 'flibustier' },
    currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [],
    islandMods: defaultIslandMods(), pendingInterrupts: [],
  };
}

// Sieges : [flib(0), vL(1), victime(2), vR(3), assassin(4)].
// Les voisins de 'victime' sont 'vL' et 'vR'.
function roster(): PlayerState[] {
  return [
    P('flib', 'flibustier', 5),
    P('vL', 'medecin', 5),
    P('victime', 'cuistot', 5),
    P('vR', 'oracle', 5),
    P('assassin', 'assassin_brumes', 5),
  ];
}

describe("L'Assassin des Brumes", () => {
  it('une perte subie -> offre ASSASSIN_BRUMES, puis -2 aux deux voisins de la victime', () => {
    let s = gsFlibustier(roster(), 'flib');
    s = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'victime' }).state;
    // La victime perd 3 (5->2) et survit ; une offre ASSASSIN_BRUMES est en file.
    expect(s.players.find((p) => p.id === 'victime')!.gold).toBe(2);
    expect((s.pendingInterrupts ?? []).some((o) => o.kind === 'ASSASSIN_BRUMES')).toBe(true);

    s = advance(s);
    expect(s.awaiting).toMatchObject({ type: 'PASSIVE', playerId: 'assassin', offer: { kind: 'ASSASSIN_BRUMES', victimId: 'victime' } });
    const acts = enumerateLegalActions(s, 'assassin');
    expect(acts).toContainEqual({ type: 'ASSASSIN_BRUMES_STRIKE', playerId: 'assassin', victimId: 'victime' });

    const { state, events } = applyAction(s, { type: 'ASSASSIN_BRUMES_STRIKE', playerId: 'assassin', victimId: 'victime' });
    expect(state.players.find((p) => p.id === 'vL')!.gold).toBe(3); // 5 - 2
    expect(state.players.find((p) => p.id === 'vR')!.gold).toBe(3); // 5 - 2
    expect(events).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'assassin_brumes', playerId: 'assassin' });
    expect(state._assassinUsed).toBe(true);
  });

  it('SKIP -> rien, et pas d offre une 2e fois le meme tour', () => {
    let s = gsFlibustier(roster(), 'flib');
    s = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: 'flib', character: 'flibustier', targetId: 'victime' }).state;
    s = advance(s);
    expect(s.awaiting?.type).toBe('PASSIVE');
    const { state } = applyAction(s, { type: 'PASSIVE_SKIP', playerId: 'assassin' });
    expect(state.players.find((p) => p.id === 'vL')!.gold).toBe(5);
    expect(state.players.find((p) => p.id === 'vR')!.gold).toBe(5);
  });
});
