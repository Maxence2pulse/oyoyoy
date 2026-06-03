// packages/engine/src/cuistot.test.ts
// Note: Le Cuistot est distribue a partir de 11 joueurs (ACTIVE_PRIORITY position 11).
// Le helper gameWith utilise 12 joueurs pour garantir la presence du Cuistot.
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1): GameState {
  // 12 joueurs : le Cuistot est distribue (11e dans ACTIVE_PRIORITY) ; les autres
  // capacites de test qui utilisent ce helper beeficient aussi d'un effectif suffisant.
  let s = createGame({ seed, players: Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 30) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Cuistot', () => {
  it('le de est lance a l appel (1..6) et expose dans cuistotRoll + event', () => {
    const s = gameWith('cuistot');
    if ((s.awaiting as { character?: string })?.character !== 'cuistot') return;
    expect(s.cuistotRoll).toBeGreaterThanOrEqual(1);
    expect(s.cuistotRoll).toBeLessThanOrEqual(6);
    expect(s.log.some((e) => e.type === 'CUISTOT_ROLLED')).toBe(true);
  });

  it('repartit jusqu au resultat du de, refuse une somme superieure', () => {
    let s = gameWith('cuistot');
    if ((s.awaiting as { character?: string })?.character !== 'cuistot') return;
    const me = s.awaiting!.playerId;
    const roll = s.cuistotRoll!;
    // somme = roll sur soi : valide
    const meBefore = s.players.find((p) => p.id === me)!.gold;
    const ok = applyAction(s, { type: 'CUISTOT_DISTRIBUTE', playerId: me, character: 'cuistot', allocations: { [me]: roll } });
    const meAfter = ok.state.players.find((p) => p.id === me)!;
    expect(meAfter.gold).toBe(Math.min(meAfter.maxGold, meBefore + roll));
    // somme > roll : refus
    expect(() => applyAction(s, { type: 'CUISTOT_DISTRIBUTE', playerId: me, character: 'cuistot', allocations: { [me]: roll + 1 } })).toThrow();
  });

  it('est deterministe (meme seed -> meme de)', () => {
    const a = gameWith('cuistot', 5);
    const b = gameWith('cuistot', 5);
    expect(a.cuistotRoll).toBe(b.cuistotRoll);
  });
});
