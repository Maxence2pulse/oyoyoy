// packages/engine/src/phases.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function game(n = 7, seed = 1) {
  return createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
}

/**
 * Avance d'un cran puis passe systematiquement toutes les requetes ABILITY (Plan 2 :
 * les phases Navigation/Nuit appellent les capacites). S'arrete des qu'une autre
 * attente apparait (vote) ou qu'un nouveau tour est pret (awaiting null, round avance).
 */
function advanceSkippingAbilities(s: GameState): GameState {
  let cur = advance(s);
  let guard = 0;
  while (cur.awaiting?.type === 'ABILITY' && guard++ < 200) {
    const a = cur.awaiting;
    cur = applyAction(cur, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return cur;
}

describe('advance (sans capacites)', () => {
  it('tire une Carte Ile en Phase Decouverte', () => {
    const s = advance(game());
    expect(s.currentIsland).not.toBeNull();
    expect(s.log.some((e) => e.type === 'ISLAND_DRAWN')).toBe(true);
  });

  it('au tour 1, saute la Phase Planche et passe au tour 2', () => {
    // Tour 1 : pas de vote. En passant les appels de capacite (Plan 2), advance doit
    // traverser Decouverte->Navigation->Nuit puis demarrer le tour 2 en Decouverte.
    const s = advanceSkippingAbilities(game());
    expect(s.round).toBe(2);
    expect(s.phase).toBe('DECOUVERTE');
    expect(s.awaiting).toBeNull();
  });

  it('a partir du tour 2, s arrete pour le vote (awaiting VOTE_DECLARE)', () => {
    let s = advanceSkippingAbilities(game()); // -> tour 2, Decouverte (awaiting null)
    s = advanceSkippingAbilities(s); // tour 2 : Decouverte -> Navigation -> Nuit -> PLANCHE (attente vote)
    expect(s.phase).toBe('PLANCHE');
    expect(s.awaiting?.type).toBe('VOTE_DECLARE');
  });

  it('est deterministe', () => {
    const a = advance(game(7, 55));
    const b = advance(game(7, 55));
    expect(a.currentIsland).toBe(b.currentIsland);
    expect(a.round).toBe(b.round);
  });
});

describe('reset des drapeaux de vote au changement de tour', () => {
  it('cannotVote / forcedVoteTarget / protectedBy / _protectionUsed sont remis a zero', () => {
    let s = createGame({ seed: 1, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
    // poser des drapeaux a la main
    s.players[0]!.cannotVote = true;
    s.players[1]!.forcedVoteTarget = 'p2';
    s.players[2]!.protectedBy = 'p3';
    s._protectionUsed = true;
    // forcer un passage de tour via advance (tour 1 -> tour 2)
    s = advanceSkippingAbilities(s);
    expect(s.round).toBe(2);
    for (const p of s.players) {
      expect(p.cannotVote ?? false).toBe(false);
      expect(p.forcedVoteTarget ?? null).toBeNull();
      expect(p.protectedBy ?? null).toBeNull();
    }
    expect(s._protectionUsed ?? false).toBe(false);
  });
});

describe('advance — appel des capacites', () => {
  function gameAt(n = 7, seed = 1) {
    return createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  }

  it('en Navigation, s arrete sur une requete ABILITY pour un actif de jour vivant', () => {
    const s = advance(gameAt());
    // round 2, DECOUVERTE faite ; un 2e advance entre en NAVIGATION
    const s2 = advance(s);
    // s2 doit etre soit ABILITY (un actif de jour present) soit avoir traverse jusqu'au vote si aucun actif de jour
    // Pour 7 joueurs, le set inclut charmeur+gouverneur+flibustier+medecin -> il y a des actifs de jour.
    expect(s2.awaiting?.type).toBe('ABILITY');
    const reqChar = (s2.awaiting as { character: string }).character;
    // Le personnage appele appartient a l'ordre de jour
    expect(['charmeur', 'gouverneur', 'flibustier', 'medecin', 'canonniere', 'cuistot']).toContain(reqChar);
  });

  it('saute les personnages absents / morts (ne pose ABILITY que pour des porteurs vivants)', () => {
    let s = advance(gameAt());
    s = advance(s);
    if (s.awaiting?.type === 'ABILITY') {
      const holder = s.players.find((p) => p.character === (s.awaiting as { character: string }).character)!;
      expect(holder.alive).toBe(true);
      expect(holder.asleep ?? false).toBe(false);
    }
  });
});
