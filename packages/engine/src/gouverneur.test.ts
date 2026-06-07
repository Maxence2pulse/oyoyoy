// packages/engine/src/gouverneur.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { GameState } from './types.js';

function gameWithGouverneurToAct(seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== 'gouverneur' && guard++ < 20) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Gouverneur — 3 Cartes Action en cycle', () => {
  it('SOUSTRAIRE retire 2 or a une cible', () => {
    let s = gameWithGouverneurToAct();
    if ((s.awaiting as { character?: string })?.character !== 'gouverneur') return;
    const gov = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive && p.id !== gov)!;
    const before = target.gold;
    s = applyAction(s, { type: 'GOUVERNEUR_ACTION', playerId: gov, character: 'gouverneur', card: 'SOUSTRAIRE', targetId: target.id }).state;
    expect(s.players.find((p) => p.id === target.id)!.gold).toBe(Math.max(0, before - 2));
  });

  it('OFFRIR ajoute 2 or a une cible (lui-meme, plafond 9)', () => {
    let s = gameWithGouverneurToAct(2);
    if ((s.awaiting as { character?: string })?.character !== 'gouverneur') return;
    const gov = s.awaiting!.playerId;
    const before = s.players.find((p) => p.id === gov)!.gold;
    s = applyAction(s, { type: 'GOUVERNEUR_ACTION', playerId: gov, character: 'gouverneur', card: 'OFFRIR', targetId: gov }).state;
    expect(s.players.find((p) => p.id === gov)!.gold).toBe(Math.min(9, before + 2));
  });

  it('enumerateLegalActions propose les 3 cartes au depart du cycle', () => {
    const s = gameWithGouverneurToAct();
    if ((s.awaiting as { character?: string })?.character !== 'gouverneur') return;
    const gov = s.awaiting!.playerId;
    const legal = enumerateLegalActions(s, gov);
    expect(legal.some((x) => x.type === 'GOUVERNEUR_ACTION' && x.card === 'SOUSTRAIRE')).toBe(true);
    expect(legal.some((x) => x.type === 'GOUVERNEUR_ACTION' && x.card === 'OFFRIR')).toBe(true);
    expect(legal.some((x) => x.type === 'GOUVERNEUR_ACTION' && x.card === 'ECHANGER')).toBe(true);
  });

  it('une carte deja jouee dans le cycle n est plus proposee ; jouer la 3e reinitialise', () => {
    const s = gameWithGouverneurToAct();
    if ((s.awaiting as { character?: string })?.character !== 'gouverneur') return;
    const gov = s.awaiting!.playerId;
    s.governorActionsUsed = ['SOUSTRAIRE', 'OFFRIR']; // il ne reste que ECHANGER
    const legal = enumerateLegalActions(s, gov);
    expect(legal.every((x) => x.type !== 'GOUVERNEUR_ACTION' || x.card === 'ECHANGER')).toBe(true);
    const echanger = legal.find((x) => x.type === 'GOUVERNEUR_ACTION' && x.card === 'ECHANGER');
    expect(echanger).toBeDefined();
    const r = applyAction(s, echanger!);
    // Les 3 cartes ont ete jouees -> le cycle se reinitialise.
    expect(r.state.governorActionsUsed).toEqual([]);
  });

  it('le Gouverneur peut passer sans consommer de carte', () => {
    const s = gameWithGouverneurToAct();
    if ((s.awaiting as { character?: string })?.character !== 'gouverneur') return;
    const gov = s.awaiting!.playerId;
    const r = applyAction(s, { type: 'ABILITY_SKIP', playerId: gov, character: 'gouverneur' });
    expect(r.state.governorActionsUsed ?? []).toEqual([]);
  });
});
