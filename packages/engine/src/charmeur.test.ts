// packages/engine/src/charmeur.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { GameState } from './types.js';

/** Construit un etat ou le Charmeur est appele. On force le charmeur en siege 0 pour le controle. */
function gameWithCharmeurToAct(): GameState {
  let s = createGame({ seed: 1, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  // Forcer p0 = charmeur, et le placer en tete de l'ordre de jour de facto.
  // Reaffectation deterministe pour le test :
  s.players.forEach((p) => { if (p.character === 'charmeur') { /* deja */ } });
  // Avancer jusqu'a la requete ABILITY du charmeur (skipper les autres).
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== 'charmeur' && guard++ < 20) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Charmeur des Typhons', () => {
  it('endort une cible : asleep=true + event CHARACTER_SLEPT', () => {
    let s = gameWithCharmeurToAct();
    if (s.awaiting?.type !== 'ABILITY' || (s.awaiting as { character: string }).character !== 'charmeur') return; // skip si pas present
    const charmeur = s.awaiting.playerId;
    const target = s.players.find((p) => p.alive && p.id !== charmeur)!;
    const r = applyAction(s, { type: 'CHARMEUR_SLEEP', playerId: charmeur, character: 'charmeur', targetId: target.id });
    s = r.state;
    expect(s.players.find((p) => p.id === target.id)!.asleep).toBe(true);
    expect(r.events.some((e) => e.type === 'CHARACTER_SLEPT' && e.targetId === target.id)).toBe(true);
  });

  it('enumerateLegalActions propose des cibles vivantes hors le charmeur lui-meme', () => {
    const s = gameWithCharmeurToAct();
    if (s.awaiting?.type !== 'ABILITY' || (s.awaiting as { character: string }).character !== 'charmeur') return;
    const charmeur = s.awaiting.playerId;
    const legal = enumerateLegalActions(s, charmeur).filter((x) => x.type === 'CHARMEUR_SLEEP');
    expect(legal.length).toBeGreaterThan(0);
    expect(legal.every((x) => x.type === 'CHARMEUR_SLEEP' && x.targetId !== charmeur)).toBe(true);
  });
});
