// packages/engine/src/game-abilities.golden.test.ts
import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from './index.js';
import type { GameState, Action } from './index.js';

function governorId(s: GameState): string | undefined {
  return s.players.find((p) => p.character === 'gouverneur' && p.alive)?.id;
}

/** Choisit une action de capacite qui cible le Gouverneur si possible, sinon skip. */
function abilityChoice(s: GameState, playerId: string): Action {
  const legal = enumerateLegalActions(s, playerId);
  const gov = governorId(s);
  // privilegier une action offensive sur le Gouverneur
  const offensiveOnGov = legal.find(
    (a) =>
      (a.type === 'FLIBUSTIER_SHOOT' && a.targetId === gov) ||
      (a.type === 'GOUVERNEUR_ACTION' && a.card === 'SOUSTRAIRE' && a.targetId === gov) ||
      (a.type === 'CANONNIERE_FIRE' && gov !== undefined && a.targetIds.includes(gov)),
  );
  if (offensiveOnGov) return offensiveOnGov;
  return legal.find((a) => a.type === 'ABILITY_SKIP')!;
}

describe('golden avec capacites — le Gouverneur devient tuable', () => {
  it('une partie pilotee termine sans violer les invariants d or', () => {
    let s: GameState = createGame({ seed: 99, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
    s = advance(s);
    let guard = 0;
    while (s.phase !== 'TERMINE' && guard++ < 20000) {
      if (!s.awaiting) { s = advance(s); continue; }
      const a = s.awaiting;
      let choice: Action;
      if (a.type === 'ABILITY') choice = abilityChoice(s, a.playerId);
      else if (a.type === 'VOTE_DECLARE') {
        const enemy = s.players.find((p) => p.alive && (p.faction === 'PIRATE' || p.faction === 'ECUME'));
        choice = { type: 'VOTE_DECLARE', playerId: a.playerId, willVote: enemy !== undefined };
      } else {
        const legal = enumerateLegalActions(s, a.playerId);
        choice = legal[0]!;
      }
      s = applyAction(s, choice).state;
      for (const p of s.players) {
        expect(p.gold).toBeGreaterThanOrEqual(0);
        expect(p.gold).toBeLessThanOrEqual(p.maxGold);
      }
    }
    expect(s.phase).toBe('TERMINE');
    expect(['PIRATE', 'NOBLE', 'ECUME']).toContain(s.winner);
  });
});
