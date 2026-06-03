// packages/engine/src/banquier.test.ts
import { describe, it, expect } from 'vitest';
import { changeGold, defaultIslandMods } from './gold.js';
import { offerValid, enumeratePassiveActions, applyPassive } from './passives.js';
import { applyIslandEffect } from './island-effects.js';
import type { PlayerState, GameEvent, GameState, PassiveOffer } from './types.js';

/** Construit un PlayerState minimal. */
function P(id: string, character: import('./types.js').CharacterId, gold: number, maxGold = 7): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character, gold, maxGold, alive: true };
}

/**
 * Construit un GameState minimal. islandMods est reinitialise a defaultIslandMods()
 * pour isoler des effets d'Ile parasites.
 */
function gs(players: PlayerState[]): GameState {
  return {
    players,
    phase: 'NUIT',
    round: 2,
    awaiting: null,
    currentIsland: null,
    vote: null,
    winner: null,
    rngSeed: 1,
    log: [],
    islandMods: defaultIslandMods(),
  };
}

/** Pose awaiting = PASSIVE et depile l'offre en tete comme le fait `advance` -> applyPassive. */
function expectOffer(s: GameState, kind: PassiveOffer['kind']): PassiveOffer {
  const offer = s.pendingInterrupts?.[0];
  expect(offer?.kind).toBe(kind);
  return offer!;
}

describe('Banquier', () => {
  // Geometrie de table : [medecin, soigne, banquier] -> le soigne (index 1) a pour
  // voisins le medecin (gauche) et le banquier (droite). Un autre joueur ferme la table.
  it('un gain (soin) chez un voisin direct empile une offre BANQUIER avec neighborId = le soigne', () => {
    const medecin = P('medecin', 'medecin', 4);
    const soigne = P('soigne', 'flibustier', 2);
    const banquier = P('banquier', 'banquier', 3);
    const autre = P('autre', 'gouverneur', 4);
    const s = gs([medecin, soigne, banquier, autre]);
    const events: GameEvent[] = [];

    // Le Medecin soigne le voisin (gain via capacite, PAS un effet d'Ile).
    changeGold(s, soigne, +3, events, 'GAIN');

    const offer = expectOffer(s, 'BANQUIER');
    expect(offer).toEqual({ kind: 'BANQUIER', playerId: 'banquier', neighborId: 'soigne' });
    expect(soigne.gold).toBe(5);
  });

  it('BANQUIER_GAIN credite +1 le Banquier et pose cannotVote = true', () => {
    const medecin = P('medecin', 'medecin', 4);
    const soigne = P('soigne', 'flibustier', 2);
    const banquier = P('banquier', 'banquier', 3);
    const autre = P('autre', 'gouverneur', 4);
    const s = gs([medecin, soigne, banquier, autre]);
    const events: GameEvent[] = [];
    changeGold(s, soigne, +3, events, 'GAIN');

    const offer = expectOffer(s, 'BANQUIER');
    expect(offerValid(s, offer)).toBe(true);
    // Pose awaiting et enumere les actions legales : SKIP + BANQUIER_GAIN.
    s.awaiting = { type: 'PASSIVE', playerId: offer.playerId, offer };
    const actions = enumeratePassiveActions(s);
    expect(actions).toContainEqual({ type: 'BANQUIER_GAIN', playerId: 'banquier' });

    const ev = applyPassive(s, { type: 'BANQUIER_GAIN', playerId: 'banquier' });
    expect(banquier.gold).toBe(4);
    expect(banquier.cannotVote).toBe(true);
    expect(ev).toContainEqual({ type: 'PASSIVE_TRIGGERED', passive: 'banquier', playerId: 'banquier' });
  });

  it('aucune 2e offre pour un Banquier ayant deja opte (cannotVote) le meme tour', () => {
    const medecin = P('medecin', 'medecin', 4);
    const soigne = P('soigne', 'flibustier', 2);
    const banquier = P('banquier', 'banquier', 3);
    const autre = P('autre', 'gouverneur', 4);
    const s = gs([medecin, soigne, banquier, autre]);
    const events: GameEvent[] = [];

    // 1er gain -> offre, le Banquier opte (cannotVote).
    changeGold(s, soigne, +1, events, 'GAIN');
    const offer = expectOffer(s, 'BANQUIER');
    s.awaiting = { type: 'PASSIVE', playerId: offer.playerId, offer };
    applyPassive(s, { type: 'BANQUIER_GAIN', playerId: 'banquier' });
    expect(s.pendingInterrupts?.length ?? 0).toBe(0);
    expect(banquier.cannotVote).toBe(true);

    // 2e gain chez le meme voisin : aucune nouvelle offre (cannotVote).
    changeGold(s, soigne, +1, events, 'GAIN');
    expect(s.pendingInterrupts?.length ?? 0).toBe(0);
  });

  it("un gain via effet d'Ile (coffre_tresor +1 a tous) ne declenche aucune offre Banquier", () => {
    const medecin = P('medecin', 'medecin', 4);
    const soigne = P('soigne', 'flibustier', 2);
    const banquier = P('banquier', 'banquier', 3);
    const autre = P('autre', 'gouverneur', 4);
    const s = gs([medecin, soigne, banquier, autre]);
    const events: GameEvent[] = [];

    applyIslandEffect(s, 'coffre_tresor', events);

    // Tous ont gagne +1 mais le drapeau _applyingIsland a gele le hook Banquier.
    expect(soigne.gold).toBe(3);
    expect(banquier.gold).toBe(4);
    expect(s.pendingInterrupts?.length ?? 0).toBe(0);
    // Le drapeau est bien retombe a la fin de l'effet.
    expect(s._applyingIsland).toBe(false);
  });

  it('PASSIVE_SKIP : le Banquier ne gagne rien et garde son vote (pas de cannotVote)', () => {
    const medecin = P('medecin', 'medecin', 4);
    const soigne = P('soigne', 'flibustier', 2);
    const banquier = P('banquier', 'banquier', 3);
    const autre = P('autre', 'gouverneur', 4);
    const s = gs([medecin, soigne, banquier, autre]);
    const events: GameEvent[] = [];
    changeGold(s, soigne, +1, events, 'GAIN');
    const offer = expectOffer(s, 'BANQUIER');
    s.awaiting = { type: 'PASSIVE', playerId: offer.playerId, offer };

    applyPassive(s, { type: 'PASSIVE_SKIP', playerId: 'banquier' });
    expect(banquier.gold).toBe(3);
    expect(banquier.cannotVote).toBeUndefined();
    expect(s.pendingInterrupts?.length ?? 0).toBe(0);
  });

  it('le gagnant non voisin du Banquier ne declenche pas d\'offre', () => {
    // Geometrie : [gagnant, autre, banquier, encore] -> gagnant (idx 0) a pour
    // voisins encore (idx 3) et autre (idx 1) ; le Banquier (idx 2) n'est PAS voisin.
    const gagnant = P('gagnant', 'flibustier', 2);
    const autre = P('autre', 'gouverneur', 4);
    const banquier = P('banquier', 'banquier', 3);
    const encore = P('encore', 'medecin', 4);
    const s = gs([gagnant, autre, banquier, encore]);
    const events: GameEvent[] = [];

    changeGold(s, gagnant, +2, events, 'GAIN');
    expect(s.pendingInterrupts?.length ?? 0).toBe(0);
  });
});
