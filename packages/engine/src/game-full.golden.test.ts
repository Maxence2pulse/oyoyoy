// packages/engine/src/game-full.golden.test.ts
import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from './index.js';
import type { GameState, Action } from './index.js';

describe('golden complet — 12 joueurs, toutes capacites', () => {
  it('une partie pilotee (skip capacites Plan-2-suite, vote les ennemis) termine sans violer les invariants', () => {
    let s: GameState = createGame({ seed: 2026, players: Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
    s = advance(s);
    let guard = 0;
    while (s.phase !== 'TERMINE' && guard++ < 30000) {
      if (!s.awaiting) { s = advance(s); continue; }
      const a = s.awaiting;
      let choice: Action;
      if (a.type === 'ABILITY') {
        // Capacites Plan-2-suite (sorciere, sirene, cache_sang) : toujours skip,
        // y compris les requetes enchainees de la Sorciere.
        // Autres capacites : premier coup legal non-skip (maintient l'economie d'or).
        const newPlan2Abilities = ['sorciere', 'sirene', 'cache_sang'] as const;
        if ((newPlan2Abilities as readonly string[]).includes(a.character)) {
          choice = { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character };
        } else {
          const legal = enumerateLegalActions(s, a.playerId);
          const nonSkip = legal.find((x) => x.type !== 'ABILITY_SKIP');
          choice = nonSkip ?? legal[0]!;
        }
      } else if (a.type === 'VOTE_DECLARE') {
        const enemy = s.players.find((p) => p.alive && (p.faction === 'PIRATE' || p.faction === 'ECUME'));
        // Le moteur n'offre willVote:true que si le votant peut payer ET a une cible votable
        // (immunite Pecheur, sacrifie...). On s'aligne dessus pour ne jamais forcer un vote illegal.
        const canVoteTrue = enumerateLegalActions(s, a.playerId).some((x) => x.type === 'VOTE_DECLARE' && x.willVote === true);
        choice = { type: 'VOTE_DECLARE', playerId: a.playerId, willVote: enemy !== undefined && canVoteTrue };
      } else {
        const legal = enumerateLegalActions(s, a.playerId);
        // pour VOTE_TARGET : viser un ennemi des Nobles si possible
        const enemy = s.players.find((p) => p.alive && (p.faction === 'PIRATE' || p.faction === 'ECUME'));
        const wanted = legal.find((x) => x.type === 'VOTE_TARGET' && x.targetId === enemy?.id);
        choice = wanted ?? legal[0]!;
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
