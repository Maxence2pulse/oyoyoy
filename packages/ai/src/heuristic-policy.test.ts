import { describe, it, expect } from 'vitest';
import { enumerateLegalActions } from '@oye/engine';
import type { GameState, GameEvent, PlayerState, ActionRequest, PassiveOffer } from '@oye/engine';
import { Faction } from '@oye/content';
import type { CharacterId } from '@oye/content';
import { HeuristicPolicy } from './heuristic-policy.js';

// ---------------------------------------------------------------------------
// Helpers — construction d'etats cibles a la main.
// ---------------------------------------------------------------------------

function makePlayer(
  id: string,
  faction: typeof Faction[keyof typeof Faction],
  opts: Partial<PlayerState> = {},
): PlayerState {
  return {
    id,
    name: id,
    isBot: true,
    faction,
    character: 'flibustier',
    gold: 3,
    maxGold: 7,
    alive: true,
    ...opts,
  };
}

function makeState(
  players: PlayerState[],
  awaiting: ActionRequest | null,
  log: GameEvent[] = [],
  extra: Partial<GameState> = {},
): GameState {
  return {
    players,
    phase: 'NUIT',
    round: 1,
    awaiting,
    currentIsland: null,
    vote: null,
    winner: null,
    rngSeed: 0,
    log,
    ...extra,
  };
}

/** Revele a `me` la faction de `aboutId` via un ORACLE_RESULT legitime. */
function peek(me: string, aboutId: string, faction: typeof Faction[keyof typeof Faction]): GameEvent {
  return { type: 'ORACLE_RESULT', playerId: me, aboutId, faction };
}

// ---------------------------------------------------------------------------
// (1) decide renvoie TOUJOURS une action legale, sur divers types de requete.
// ---------------------------------------------------------------------------

describe('HeuristicPolicy.decide — legalite', () => {
  const requests: Array<{ name: string; state: GameState; me: string }> = [
    {
      name: 'ABILITY flibustier',
      me: 'p1',
      state: makeState(
        [makePlayer('p1', Faction.PIRATE, { character: 'flibustier' }), makePlayer('p2', Faction.NOBLE)],
        { type: 'ABILITY', playerId: 'p1', character: 'flibustier' },
      ),
    },
    {
      name: 'ABILITY oracle',
      me: 'p1',
      state: makeState(
        [makePlayer('p1', Faction.PIRATE, { character: 'oracle' }), makePlayer('p2', Faction.NOBLE)],
        { type: 'ABILITY', playerId: 'p1', character: 'oracle' },
      ),
    },
    {
      name: 'VOTE_DECLARE',
      me: 'p1',
      state: makeState(
        [makePlayer('p1', Faction.PIRATE, { gold: 5 }), makePlayer('p2', Faction.NOBLE)],
        { type: 'VOTE_DECLARE', playerId: 'p1' },
        [],
        { phase: 'PLANCHE', vote: { voters: [], ballots: {}, cost: 1 } },
      ),
    },
  ];

  for (const { name, state, me } of requests) {
    it(`(1) ${name} → action dans l'ensemble legal`, () => {
      const policy = new HeuristicPolicy(1);
      const legal = enumerateLegalActions(state, me);
      const action = policy.decide(state, me);
      expect(legal).toContainEqual(action);
    });
  }
});

// ---------------------------------------------------------------------------
// (2)(3) Flibustier offensif.
// ---------------------------------------------------------------------------

describe('HeuristicPolicy — Flibustier', () => {
  it('(2) cible l ennemi connu (le plus riche), pas l allie connu', () => {
    // p2 = allie mort (riche), p3 = ennemi mort... non : on veut des cibles VIVANTES.
    // On revele les factions par ORACLE_RESULT pour garder les cibles vivantes.
    const players = [
      makePlayer('p1', Faction.PIRATE, { character: 'flibustier' }),
      makePlayer('p2', Faction.PIRATE, { gold: 6 }), // allie connu, riche
      makePlayer('p3', Faction.NOBLE, { gold: 4 }), // ennemi connu
      makePlayer('p4', Faction.NOBLE, { gold: 6 }), // ennemi connu, le plus riche
    ];
    const log: GameEvent[] = [
      peek('p1', 'p2', Faction.PIRATE),
      peek('p1', 'p3', Faction.NOBLE),
      peek('p1', 'p4', Faction.NOBLE),
    ];
    const state = makeState(players, { type: 'ABILITY', playerId: 'p1', character: 'flibustier' }, log);
    const action = new HeuristicPolicy(1).decide(state, 'p1');
    expect(action).toEqual({ type: 'FLIBUSTIER_SHOOT', playerId: 'p1', character: 'flibustier', targetId: 'p4' });
  });

  it('(3) sans ennemi connu → SKIP (ne tire pas allie/inconnu)', () => {
    const players = [
      makePlayer('p1', Faction.PIRATE, { character: 'flibustier' }),
      makePlayer('p2', Faction.PIRATE, { gold: 6 }), // allie connu
      makePlayer('p3', Faction.NOBLE, { gold: 6 }), // inconnu (pas de peek)
    ];
    const log: GameEvent[] = [peek('p1', 'p2', Faction.PIRATE)];
    const state = makeState(players, { type: 'ABILITY', playerId: 'p1', character: 'flibustier' }, log);
    const action = new HeuristicPolicy(1).decide(state, 'p1');
    expect(action).toEqual({ type: 'ABILITY_SKIP', playerId: 'p1', character: 'flibustier' });
  });
});

// ---------------------------------------------------------------------------
// (4) Medecin.
// ---------------------------------------------------------------------------

describe('HeuristicPolicy — Medecin', () => {
  it('(4) soigne l allie connu le plus bas en or', () => {
    const players = [
      makePlayer('p1', Faction.PIRATE, { character: 'medecin', gold: 5 }),
      makePlayer('p2', Faction.PIRATE, { gold: 2 }), // allie connu, le plus bas
      makePlayer('p3', Faction.PIRATE, { gold: 4 }), // allie connu
      makePlayer('p4', Faction.NOBLE, { gold: 1 }), // ennemi connu (pas a soigner)
    ];
    const log: GameEvent[] = [
      peek('p1', 'p2', Faction.PIRATE),
      peek('p1', 'p3', Faction.PIRATE),
      peek('p1', 'p4', Faction.NOBLE),
    ];
    const state = makeState(players, { type: 'ABILITY', playerId: 'p1', character: 'medecin' }, log);
    const action = new HeuristicPolicy(1).decide(state, 'p1');
    expect(action).toEqual({ type: 'MEDECIN_HEAL', playerId: 'p1', character: 'medecin', targetId: 'p2' });
  });
});

// ---------------------------------------------------------------------------
// (5) Oracle.
// ---------------------------------------------------------------------------

describe('HeuristicPolicy — Oracle', () => {
  it('(5) inspecte un joueur INCONNU (pas un deja-connu)', () => {
    const players = [
      makePlayer('p1', Faction.PIRATE, { character: 'oracle' }),
      makePlayer('p2', Faction.NOBLE), // deja connu
      makePlayer('p3', Faction.NOBLE), // inconnu
    ];
    const log: GameEvent[] = [peek('p1', 'p2', Faction.NOBLE)];
    const state = makeState(players, { type: 'ABILITY', playerId: 'p1', character: 'oracle' }, log);
    const action = new HeuristicPolicy(1).decide(state, 'p1');
    expect(action).toEqual({ type: 'ORACLE_INSPECT', playerId: 'p1', character: 'oracle', targetId: 'p3' });
  });
});

// ---------------------------------------------------------------------------
// (6) VOTE_DECLARE.
// ---------------------------------------------------------------------------

describe('HeuristicPolicy — VOTE_DECLARE', () => {
  it('(6a) willVote=true s il existe une cible ennemie connue votable', () => {
    const players = [
      makePlayer('p1', Faction.PIRATE, { gold: 5 }),
      makePlayer('p2', Faction.NOBLE), // ennemi connu (vivant, votable)
    ];
    const log: GameEvent[] = [peek('p1', 'p2', Faction.NOBLE)];
    const state = makeState(players, { type: 'VOTE_DECLARE', playerId: 'p1' }, log, {
      phase: 'PLANCHE',
      vote: { voters: [], ballots: {}, cost: 1 },
    });
    const action = new HeuristicPolicy(1).decide(state, 'p1');
    expect(action).toEqual({ type: 'VOTE_DECLARE', playerId: 'p1', willVote: true });
  });

  it('(6b) decline si aucune cible ennemie connue', () => {
    const players = [
      makePlayer('p1', Faction.PIRATE, { gold: 5 }),
      makePlayer('p2', Faction.NOBLE), // inconnu (pas de peek)
    ];
    const state = makeState(players, { type: 'VOTE_DECLARE', playerId: 'p1' }, [], {
      phase: 'PLANCHE',
      vote: { voters: [], ballots: {}, cost: 1 },
    });
    const action = new HeuristicPolicy(1).decide(state, 'p1');
    expect(action).toEqual({ type: 'VOTE_DECLARE', playerId: 'p1', willVote: false });
  });
});

// ---------------------------------------------------------------------------
// (7) VOTE_TARGET.
// ---------------------------------------------------------------------------

describe('HeuristicPolicy — VOTE_TARGET', () => {
  it('(7) cible un ennemi connu (le plus riche)', () => {
    const players = [
      makePlayer('p1', Faction.PIRATE, { gold: 5 }),
      makePlayer('p2', Faction.PIRATE, { gold: 6 }), // allie connu
      makePlayer('p3', Faction.NOBLE, { gold: 2 }), // ennemi connu
      makePlayer('p4', Faction.NOBLE, { gold: 6 }), // ennemi connu, le plus riche
    ];
    const log: GameEvent[] = [
      peek('p1', 'p2', Faction.PIRATE),
      peek('p1', 'p3', Faction.NOBLE),
      peek('p1', 'p4', Faction.NOBLE),
    ];
    const state = makeState(players, { type: 'VOTE_TARGET', playerId: 'p1' }, log, {
      phase: 'PLANCHE',
      vote: { voters: ['p1'], ballots: {}, cost: 1 },
    });
    const action = new HeuristicPolicy(1).decide(state, 'p1');
    expect(action).toEqual({ type: 'VOTE_TARGET', playerId: 'p1', targetId: 'p4' });
  });
});

// ---------------------------------------------------------------------------
// (8) Offres passives reactives.
// ---------------------------------------------------------------------------

describe('HeuristicPolicy — passifs reactifs', () => {
  it('(8a) Ange Gardien ressuscite un allie connu (mort)', () => {
    const dead = makePlayer('p2', Faction.PIRATE, { alive: false, gold: 0 });
    const offer: PassiveOffer = { kind: 'ANGE_GARDIEN', playerId: 'p1', deadId: 'p2' };
    const players = [makePlayer('p1', Faction.PIRATE, { character: 'ange_gardien', gold: 6 }), dead];
    const state = makeState(players, { type: 'PASSIVE', playerId: 'p1', offer }, [], {
      pendingInterrupts: [offer],
    });
    const legal = enumerateLegalActions(state, 'p1');
    const action = new HeuristicPolicy(1).decide(state, 'p1');
    expect(legal).toContainEqual(action);
    // p2 est mort donc allie connu (faction revelee) -> revive.
    expect(action).toEqual({ type: 'ANGE_GARDIEN_REVIVE', playerId: 'p1', deadId: 'p2' });
  });

  it('(8b) Capitaine prend au tueur', () => {
    const offer: PassiveOffer = { kind: 'CAPITAINE', playerId: 'p1', killerId: 'p3', victimId: 'p2' };
    const players = [
      makePlayer('p1', Faction.PIRATE, { character: 'capitaine' }),
      makePlayer('p2', Faction.PIRATE, { alive: false }),
      makePlayer('p3', Faction.NOBLE, { gold: 5 }),
    ];
    const state = makeState(players, { type: 'PASSIVE', playerId: 'p1', offer }, [], {
      pendingInterrupts: [offer],
    });
    const action = new HeuristicPolicy(1).decide(state, 'p1');
    expect(action).toEqual({ type: 'CAPITAINE_TAKE', playerId: 'p1', killerId: 'p3' });
  });

  it('(8c) Pirate Vengeur frappe l ennemi connu', () => {
    const offer: PassiveOffer = { kind: 'PIRATE_VENGEUR', playerId: 'p1' };
    const players = [
      makePlayer('p1', Faction.PIRATE, { character: 'pirate_vengeur', gold: 3 }),
      makePlayer('p2', Faction.PIRATE, { gold: 6 }), // allie connu
      makePlayer('p3', Faction.NOBLE, { gold: 4 }), // ennemi connu
    ];
    const log: GameEvent[] = [peek('p1', 'p2', Faction.PIRATE), peek('p1', 'p3', Faction.NOBLE)];
    const state = makeState(players, { type: 'PASSIVE', playerId: 'p1', offer }, log, {
      pendingInterrupts: [offer],
    });
    const legal = enumerateLegalActions(state, 'p1');
    const action = new HeuristicPolicy(1).decide(state, 'p1');
    expect(legal).toContainEqual(action);
    expect(action).toEqual({ type: 'PIRATE_VENGEUR_STRIKE', playerId: 'p1', targetId: 'p3' });
  });
});

// ---------------------------------------------------------------------------
// (9) Equipage Maudit.
// ---------------------------------------------------------------------------

describe('HeuristicPolicy — Equipage Maudit', () => {
  function equipageState(log: GameEvent[]): GameState {
    const players = [
      makePlayer('p1', Faction.PIRATE, { alive: false }), // le mort qui joue
      makePlayer('p2', Faction.PIRATE, { gold: 4 }), // allie connu
      makePlayer('p3', Faction.NOBLE, { gold: 5 }), // ennemi connu (>= 2 or pour Marque)
    ];
    return makeState(players, { type: 'EQUIPAGE_MAUDIT_ACTION', playerId: 'p1' }, log, {
      phase: 'PLANCHE',
    });
  }

  it('(9a) Marque un ennemi connu en priorite', () => {
    const log: GameEvent[] = [peek('p1', 'p2', Faction.PIRATE), peek('p1', 'p3', Faction.NOBLE)];
    const state = equipageState(log);
    const legal = enumerateLegalActions(state, 'p1');
    const action = new HeuristicPolicy(1).decide(state, 'p1');
    expect(legal).toContainEqual(action);
    expect(action).toEqual({ type: 'EQUIPAGE_MARQUE', playerId: 'p1', targetId: 'p3' });
  });

  it('(9b) Offrande a un allie connu si pas d ennemi connu', () => {
    const log: GameEvent[] = [peek('p1', 'p2', Faction.PIRATE)]; // p3 reste inconnu
    const state = equipageState(log);
    const legal = enumerateLegalActions(state, 'p1');
    const action = new HeuristicPolicy(1).decide(state, 'p1');
    expect(legal).toContainEqual(action);
    expect(action).toEqual({ type: 'EQUIPAGE_OFFRANDE', playerId: 'p1', targetId: 'p2' });
  });

  it('(9c) PASS si ni ennemi ni allie connu', () => {
    const state = equipageState([]); // aucune info
    const action = new HeuristicPolicy(1).decide(state, 'p1');
    expect(action).toEqual({ type: 'EQUIPAGE_PASS', playerId: 'p1' });
  });
});

// ---------------------------------------------------------------------------
// (10) Determinisme.
// ---------------------------------------------------------------------------

describe('HeuristicPolicy — determinisme', () => {
  it('(10) meme graine ⇒ memes choix (y compris le repli aleatoire)', () => {
    // Etat ou seul le repli s'applique (Demoiselle : plusieurs cibles, aucune info de faction)
    // -> tie-break via rng. On verifie la reproductibilite.
    const players = [
      makePlayer('p1', Faction.PIRATE, { character: 'demoiselle' }),
      makePlayer('p2', Faction.NOBLE, { gold: 5 }),
      makePlayer('p3', Faction.NOBLE, { gold: 5 }),
    ];
    const state = makeState(players, { type: 'DEMOISELLE_STEAL', playerId: 'p1' }, [], {
      phase: 'NAVIGATION',
    });
    const legal = enumerateLegalActions(state, 'p1');
    const a1 = new HeuristicPolicy(42).decide(state, 'p1');
    const a2 = new HeuristicPolicy(42).decide(state, 'p1');
    expect(legal).toContainEqual(a1);
    expect(a1).toEqual(a2);
  });
});
