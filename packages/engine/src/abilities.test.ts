// packages/engine/src/abilities.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { GameState } from './types.js';

/**
 * Avance jusqu'a la premiere requete ABILITY de la Navigation du round 2.
 *
 * Note (ecart vs code litteral du plan) : avec la machine d'appel (Task 3), un seul
 * `advance` ne traverse plus le round 1 d'un coup — il s'arrete sur la 1ere requete
 * ABILITY de la Navigation du round 1. On passe donc explicitement toutes les
 * capacites du round 1 (Navigation + Nuit) pour atteindre le round 2, puis on
 * s'arrete sur sa 1ere requete ABILITY (round 2 = il y a une Phase Planche ensuite).
 */
function gameAtFirstAbility(n = 7, seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); // -> round 1 NAVIGATION, 1ere requete ABILITY
  // Passer toutes les capacites du round 1 -> arrive en round 2 DECOUVERTE (awaiting null).
  let guard = 0;
  while (s.round === 1 && s.awaiting?.type === 'ABILITY' && guard++ < 50) {
    const a = s.awaiting;
    s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  // round 2 DECOUVERTE (awaiting null) -> NAVIGATION, 1ere requete ABILITY.
  s = advance(s);
  return s;
}

describe('cadre des capacites (ABILITY_SKIP)', () => {
  it('la premiere chose attendue en Navigation est une requete ABILITY', () => {
    const s = gameAtFirstAbility();
    expect(s.awaiting?.type).toBe('ABILITY');
  });

  it('ABILITY_SKIP passe au personnage suivant et journalise', () => {
    let s = gameAtFirstAbility();
    const a = s.awaiting as { playerId: string; character: string };
    const r = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character as never });
    s = r.state;
    expect(r.events.some((e) => e.type === 'ABILITY_SKIPPED')).toBe(true);
    // soit une autre requete ABILITY, soit on a progresse (callIndex avance)
    expect(s.awaiting === null || s.awaiting.type === 'ABILITY' || s.awaiting.type === 'VOTE_DECLARE').toBe(true);
  });

  it('skipper toutes les capacites mene jusqu au vote (round >= 2) puis au tour suivant', () => {
    let s = gameAtFirstAbility(7, 1);
    let guard = 0;
    while (s.awaiting?.type === 'ABILITY' && guard++ < 50) {
      const a = s.awaiting;
      s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
    }
    // apres avoir tout skippe en Navigation ET Nuit, on atteint la Phase Planche (round 2)
    expect(['VOTE_DECLARE']).toContain(s.awaiting?.type);
    expect(s.phase).toBe('PLANCHE');
  });

  it('rejette une action de capacite d un joueur non appele', () => {
    const s = gameAtFirstAbility();
    const a = s.awaiting as { playerId: string };
    const other = s.players.find((p) => p.id !== a.playerId)!;
    expect(() => applyAction(s, { type: 'ABILITY_SKIP', playerId: other.id, character: 'charmeur' })).toThrow();
  });

  it('enumerateLegalActions propose au moins ABILITY_SKIP au joueur appele', () => {
    const s = gameAtFirstAbility();
    const a = s.awaiting as { playerId: string; character: string };
    const legal = enumerateLegalActions(s, a.playerId);
    expect(legal.some((x) => x.type === 'ABILITY_SKIP')).toBe(true);
  });
});
