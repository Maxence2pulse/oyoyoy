// packages/engine/src/sorciere.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import { DAY_CALL_ORDER, NIGHT_CALL_ORDER } from '@oye/content';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1, n = 12): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 60) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}
const isActive = (c: string) => DAY_CALL_ORDER.includes(c as never) || NIGHT_CALL_ORDER.includes(c as never);

describe('Sorciere Vaudou', () => {
  it('ensorcelle : cannotVote + asleep + BEWITCHED', () => {
    let s = gameWith('sorciere');
    if ((s.awaiting as { character?: string })?.character !== 'sorciere') throw new Error('sorciere non appelee');
    const me = s.awaiting!.playerId;
    // choisir une cible PASSIVE pour eviter la chaine (test simple)
    const passiveTarget = s.players.find((p) => p.alive && p.id !== me && !isActive(p.character));
    const target = passiveTarget ?? s.players.find((p) => p.alive && p.id !== me)!;
    const r = applyAction(s, { type: 'SORCIERE_BEWITCH', playerId: me, character: 'sorciere', targetId: target.id });
    s = r.state;
    const t = s.players.find((p) => p.id === target.id)!;
    expect(t.cannotVote).toBe(true);
    expect(t.asleep).toBe(true);
    expect(r.events.some((e) => e.type === 'BEWITCHED' && e.targetId === target.id)).toBe(true);
  });

  it('si la cible est active, une requete ABILITY enchainee est posee (controller = sorciere)', () => {
    let s = gameWith('sorciere', 3);
    if ((s.awaiting as { character?: string })?.character !== 'sorciere') throw new Error('sorciere non appelee');
    const me = s.awaiting!.playerId;
    const activeTarget = s.players.find((p) => p.alive && p.id !== me && isActive(p.character) && p.character !== 'gouverneur');
    if (!activeTarget) return; // pas de cible active dispo dans cette distribution
    s = applyAction(s, { type: 'SORCIERE_BEWITCH', playerId: me, character: 'sorciere', targetId: activeTarget.id }).state;
    expect(s.awaiting?.type).toBe('ABILITY');
    const req = s.awaiting as { playerId: string; character: string; controller?: string };
    expect(req.playerId).toBe(activeTarget.id);
    expect(req.character).toBe(activeTarget.character);
    expect(req.controller).toBe(me);
  });

  it('l action enchainee de la cible active s applique puis le tour reprend', () => {
    let s = gameWith('sorciere', 3);
    if ((s.awaiting as { character?: string })?.character !== 'sorciere') throw new Error('sorciere non appelee');
    const me = s.awaiting!.playerId;
    const activeTarget = s.players.find((p) => p.alive && p.id !== me && isActive(p.character) && p.character !== 'gouverneur');
    if (!activeTarget) return;
    s = applyAction(s, { type: 'SORCIERE_BEWITCH', playerId: me, character: 'sorciere', targetId: activeTarget.id }).state;
    // L'ensorcellement endort la cible (elle ne rejouera pas a son propre tour ce
    // round) et lui interdit de voter : on l'observe ici, AVANT que la resolution
    // ne fasse eventuellement progresser jusqu'a un nouveau round (qui remet asleep a false).
    expect(s.players.find((p) => p.id === activeTarget.id)!.asleep).toBe(true);
    expect(s.players.find((p) => p.id === activeTarget.id)!.cannotVote).toBe(true);
    // Resoudre la requete enchainee par un skip de la capacite controlee
    const req = s.awaiting as { playerId: string; character: string };
    s = applyAction(s, { type: 'ABILITY_SKIP', playerId: req.playerId, character: req.character as never }).state;
    // Le jeu doit avoir progresse (la Sorciere et la cible ne sont plus a rejouer ce tour)
    expect(s.awaiting === null || s.awaiting.type === 'ABILITY' || s.awaiting.type === 'VOTE_DECLARE').toBe(true);
  });
});
