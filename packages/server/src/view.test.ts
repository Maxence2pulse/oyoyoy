import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from '@oye/engine';
import type { GameState, PlayerState, GameEvent } from '@oye/engine';
import { RandomPolicy, HeuristicPolicy, playGame } from '@oye/ai';
import { playerView, redactEvent } from './view.js';

// ---------------------------------------------------------------------------
// Helpers de fabrication d'etat a la main (pour des assertions ciblees).
// ---------------------------------------------------------------------------

function mkPlayer(over: Partial<PlayerState> & { id: string }): PlayerState {
  return {
    name: over.id,
    isBot: false,
    faction: 'PIRATE',
    character: 'gouverneur',
    gold: 5,
    maxGold: 7,
    alive: true,
    ...over,
  };
}

function mkState(players: PlayerState[], over: Partial<GameState> = {}): GameState {
  return {
    players,
    phase: 'NUIT',
    round: 1,
    awaiting: null,
    currentIsland: null,
    vote: null,
    winner: null,
    rngSeed: 1,
    log: [],
    ...over,
  };
}

// Cree une vraie partie a 7 joueurs (factions/personnages mixtes garantis).
function realGame(seed: number): GameState {
  const players = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
  return advance(createGame({ seed, players }));
}

describe('playerView — secret de la Nuit (audience)', () => {
  const players = [
    mkPlayer({ id: 'sir', character: 'sirene' }),
    mkPlayer({ id: 'cible', character: 'cuistot' }),
    mkPlayer({ id: 'tiers', character: 'flibustier' }), // non-concerne
    mkPlayer({ id: 'somn', character: 'somnambule' }),
  ];
  const charmed: GameEvent = {
    type: 'CHARMED', targetId: 'cible', voteTargetId: 'tiers', byPlayerId: 'sir',
    audience: ['sir', 'cible', 'somn'],
  };
  const state = mkState(players, { log: [charmed] });

  it('un non-concerne ne voit pas l action de nuit', () => {
    const v = playerView(state, 'tiers');
    expect(v.log.some((e) => e.type === 'CHARMED')).toBe(false);
  });

  it('l acteur, la cible et le Somnambule la voient', () => {
    for (const id of ['sir', 'cible', 'somn']) {
      const v = playerView(state, id);
      expect(v.log.some((e) => e.type === 'CHARMED')).toBe(true);
    }
  });

  it('le champ audience n est jamais expose dans le log redige', () => {
    const v = playerView(state, 'sir');
    const e = v.log.find((x) => x.type === 'CHARMED')!;
    expect((e as { audience?: unknown }).audience).toBeUndefined();
  });

  it('redactEvent: null pour non-concerne, et retire audience pour concerne', () => {
    expect(redactEvent(charmed, 'tiers')).toBeNull();
    const r = redactEvent(charmed, 'somn');
    expect(r).not.toBeNull();
    expect((r as { audience?: unknown }).audience).toBeUndefined();
  });
});

describe('playerView — anti-fuite faction (groupe 1)', () => {
  it('ne revele JAMAIS la faction d un vivant != viewer', () => {
    const players = [
      mkPlayer({ id: 'a', faction: 'PIRATE', character: 'gouverneur' }),
      mkPlayer({ id: 'b', faction: 'NOBLE', character: 'oracle' }),
      mkPlayer({ id: 'c', faction: 'ECUME', character: 'sorciere' }),
    ];
    const state = mkState(players);
    const view = playerView(state, 'a');
    for (const p of view.players) {
      if (p.id !== 'a' && p.alive) expect(p.faction).toBeNull();
    }
    expect(view.players.find((p) => p.id === 'b')!.faction).toBeNull();
    expect(view.players.find((p) => p.id === 'c')!.faction).toBeNull();
  });
});

describe('playerView — personnage PUBLIC (groupe 2)', () => {
  it('expose TOUJOURS le vrai personnage d un vivant != viewer (public)', () => {
    const players = [
      mkPlayer({ id: 'a', character: 'gouverneur' }),
      mkPlayer({ id: 'b', character: 'oracle' }),
      mkPlayer({ id: 'c', character: 'sorciere' }),
    ];
    const view = playerView(mkState(players), 'a');
    expect(view.players.find((p) => p.id === 'b')!.character).toBe('oracle');
    expect(view.players.find((p) => p.id === 'c')!.character).toBe('sorciere');
    // Le personnage n'est jamais null, meme pour un vivant != viewer.
    for (const p of view.players) expect(p.character).not.toBeNull();
  });
});

describe('playerView — revelation a la mort (groupe 3)', () => {
  it('un mort a une faction non-null (personnage deja public)', () => {
    const players = [
      mkPlayer({ id: 'a', faction: 'PIRATE', character: 'gouverneur' }),
      mkPlayer({ id: 'b', faction: 'NOBLE', character: 'oracle', alive: false }),
    ];
    const view = playerView(mkState(players), 'a');
    const b = view.players.find((p) => p.id === 'b')!;
    expect(b.alive).toBe(false);
    expect(b.faction).toBe('NOBLE');
    expect(b.character).toBe('oracle');
  });
});

describe('playerView — soi (groupe 4)', () => {
  it('expose ma faction, mon personnage et mes personnages herites', () => {
    const players = [
      mkPlayer({ id: 'a', faction: 'ECUME', character: 'sirene', inheritedCharacters: ['flibustier'] }),
      mkPlayer({ id: 'b', faction: 'NOBLE', character: 'oracle' }),
    ];
    const view = playerView(mkState(players), 'a');
    expect(view.myFaction).toBe('ECUME');
    expect(view.myCharacter).toBe('sirene');
    expect(view.myInheritedCharacters).toEqual(['flibustier']);
    const self = view.players.find((p) => p.id === 'a')!;
    expect(self.faction).toBe('ECUME');
    expect(self.character).toBe('sirene');
  });

  it('myInheritedCharacters vaut [] si non defini', () => {
    const view = playerView(mkState([mkPlayer({ id: 'a' }), mkPlayer({ id: 'b' })]), 'a');
    expect(view.myInheritedCharacters).toEqual([]);
  });
});

describe('playerView — awaiting/legalActions (groupe 5)', () => {
  it('expose awaiting + legalActions quand c est le tour du viewer', () => {
    const state = realGame(7);
    // On cherche un etat ou un humain est attendu : jouer jusqu a un awaiting.
    let s = state;
    let guard = 0;
    while (s.awaiting === null && s.winner === null && guard++ < 200) s = advance(s);
    if (s.awaiting === null) return; // pas d attente atteinte, skip defensif
    const viewer = s.awaiting.playerId;
    const view = playerView(s, viewer);
    expect(view.awaiting).not.toBeNull();
    expect(view.awaiting).toEqual(s.awaiting);
    expect(view.legalActions).toEqual(enumerateLegalActions(s, viewer));
    expect(view.legalActions.length).toBeGreaterThan(0);
    // Pour un autre joueur : awaiting null, legalActions vides.
    const other = s.players.find((p) => p.id !== viewer)!.id;
    const otherView = playerView(s, other);
    expect(otherView.awaiting).toBeNull();
    expect(otherView.legalActions).toEqual([]);
  });
});

describe('redactEvent — events revelant une FACTION sont prives (groupe 6)', () => {
  const privates: GameEvent[] = [
    { type: 'ORACLE_RESULT', playerId: 'a', aboutId: 'b', faction: 'NOBLE' },
    { type: 'FACTION_PEEKED', playerId: 'a', aboutId: 'b', faction: 'PIRATE' },
  ];
  for (const ev of privates) {
    it(`${ev.type} : visible par le destinataire, jamais par un tiers`, () => {
      expect(redactEvent(ev, 'a')).toEqual(ev);
      expect(redactEvent(ev, 'b')).toBeNull();
      expect(redactEvent(ev, 'c')).toBeNull();
    });
  }

  it('le journal n inclut pas un ORACLE_RESULT d autrui', () => {
    const ev: GameEvent = { type: 'ORACLE_RESULT', playerId: 'a', aboutId: 'b', faction: 'NOBLE' };
    const state = mkState([mkPlayer({ id: 'a' }), mkPlayer({ id: 'b' }), mkPlayer({ id: 'c' })], { log: [ev] });
    expect(playerView(state, 'a').log).toContainEqual(ev);
    expect(playerView(state, 'b').log).toEqual([]);
    expect(playerView(state, 'c').log).toEqual([]);
  });
});

describe('redactEvent — events desormais PUBLICS (groupe 7)', () => {
  it('les events a acteur (BEWITCHED, etc.) sont transmis a tous SANS masquage de byPlayerId', () => {
    const evs: GameEvent[] = [
      { type: 'BEWITCHED', targetId: 'b', byPlayerId: 'a' },
      { type: 'CHARACTER_SLEPT', targetId: 'b', byPlayerId: 'a' },
      { type: 'CHARMED', targetId: 'b', voteTargetId: 'c', byPlayerId: 'a' },
      { type: 'PROTECTED', targetId: 'b', byPlayerId: 'a' },
      { type: 'PROTECTION_REVEALED', targetId: 'b', byPlayerId: 'a' },
      { type: 'PLAYER_REVIVED', playerId: 'b', byPlayerId: 'a', gold: 3 },
    ];
    for (const ev of evs) {
      // Transmis tel quel a tous : l acteur, comme un tiers.
      expect(redactEvent(ev, 'a')).toEqual(ev);
      expect(redactEvent(ev, 'z')).toEqual(ev);
      // byPlayerId n est PAS masque.
      const red = redactEvent(ev, 'z') as Record<string, unknown>;
      expect(red.byPlayerId).toBe('a');
    }
  });

  it('les events prive-aux-participants sont desormais publics', () => {
    const evs: GameEvent[] = [
      { type: 'HERITAGE_BEQUEATHED', fromId: 'a', toId: 'b', character: 'oracle' },
      { type: 'PERSONA_TRADED', marchandId: 'a', targetId: 'b', amount: 2 },
      { type: 'TRADE_REFUSED', marchandId: 'a', targetId: 'b' },
      { type: 'PERSONA_GIVEN', fromId: 'a', toId: 'b' },
      { type: 'PERSONA_SWAPPED', playerA: 'a', playerB: 'b' },
      { type: 'ISLAND_CHOSEN', islandId: 'ile', byPlayerId: 'a' },
      { type: 'ISLAND_REDRAWN', islandId: 'ile', byPlayerId: 'a' },
    ];
    for (const ev of evs) {
      expect(redactEvent(ev, 'a')).toEqual(ev);
      expect(redactEvent(ev, 'b')).toEqual(ev);
      expect(redactEvent(ev, 'z')).toEqual(ev); // un tiers les voit aussi
    }
  });
});

describe('redactEvent — events revelant un personnage sont PUBLICS (groupe 8)', () => {
  const roleEvents: GameEvent[] = [
    { type: 'PASSIVE_TRIGGERED', passive: 'banquier', playerId: 'a' },
    { type: 'PASSIVE_SKIPPED', passive: 'banquier', playerId: 'a' },
    { type: 'ABILITY_SKIPPED', playerId: 'a', character: 'oracle' },
    { type: 'CUISTOT_ROLLED', playerId: 'a', roll: 3 },
    { type: 'PERSONA_PEEKED', playerId: 'a', aboutId: 'b', character: 'oracle' },
  ];
  for (const ev of roleEvents) {
    it(`${ev.type} : transmis a TOUS (personnage public)`, () => {
      expect(redactEvent(ev, 'a')).toEqual(ev);
      expect(redactEvent(ev, 'b')).toEqual(ev);
      expect(redactEvent(ev, 'z')).toEqual(ev);
    });
  }
});

describe('playerView — aucun champ interne (groupe 9)', () => {
  it('la vue ne contient pas rngSeed, _*, pendingInterrupts, lastTargets, cuistotRoll, deathOrder', () => {
    const state = mkState([mkPlayer({ id: 'a' }), mkPlayer({ id: 'b' })], {
      rngSeed: 42,
      lastTargets: { oracle: 'b' },
      cuistotRoll: 4,
      deathOrder: ['x'],
      pendingInterrupts: [{ kind: 'VENGEUR', playerId: 'a' }],
      _planche_done: true,
      _declined: ['b'],
    });
    const view = playerView(state, 'a') as unknown as Record<string, unknown>;
    const forbidden = [
      'rngSeed',
      'pendingInterrupts',
      'lastTargets',
      'cuistotRoll',
      'deathOrder',
      'islandMods',
    ];
    for (const key of forbidden) expect(view).not.toHaveProperty(key);
    for (const key of Object.keys(view)) expect(key.startsWith('_')).toBe(false);
    // Les PublicPlayer ne portent pas non plus de champs internes/etat de tour.
    for (const p of view.players as Record<string, unknown>[]) {
      for (const key of ['asleep', 'cannotVote', 'forcedVoteTarget', 'protectedBy', 'inheritedCharacters']) {
        expect(p).not.toHaveProperty(key);
      }
    }
  });
});

describe('playerView — invariant balaye sur partie reelle (groupe 10)', () => {
  // Verifie qu aucune FACTION d un vivant != viewer ne fuite (le personnage est
  // PUBLIC, donc autorise).
  function assertNoLivingFactionLeak(state: GameState, viewerId: string): void {
    const view = playerView(state, viewerId);

    // 1) players[] : aucune faction d un vivant != viewer ; mais le personnage
    //    est public (toujours present, jamais null).
    for (const p of view.players) {
      if (p.id !== viewerId && p.alive) {
        expect(p.faction).toBeNull();
      }
      expect(p.character).not.toBeNull();
    }

    // 2) log : aucun event vu ne porte une `faction` revelant un vivant != viewer.
    //    Les seuls events portant `faction` (ORACLE_RESULT/FACTION_PEEKED) sont
    //    prives au peeker => ils ne sont presents QUE si playerId === viewer.
    for (const e of view.log) {
      const obj = e as Record<string, unknown>;
      if ('faction' in obj) {
        expect(obj.playerId).toBe(viewerId);
      }
    }
  }

  for (const seed of [1, 2, 3, 7, 11, 42]) {
    it(`seed ${seed} : aucune fuite de faction pour aucun viewer, a plusieurs instants`, () => {
      const players = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
      const policyFor = (id: string): { decide: typeof HeuristicPolicy.prototype.decide } => {
        const h = new HeuristicPolicy(seed * 31 + id.length);
        return h;
      };
      // Jouer pas a pas et controler a chaque arret interactif.
      let s = advance(createGame({ seed, players }));
      let guard = 0;
      while (s.winner === null && guard++ < 600) {
        if (s.awaiting === null) {
          s = advance(s);
          continue;
        }
        // Verifier l invariant pour TOUS les viewers a cet instant.
        for (const p of s.players) assertNoLivingFactionLeak(s, p.id);
        const pid = s.awaiting.playerId;
        const action = policyFor(pid).decide(s, pid);
        s = applyAction(s, action).state;
      }
      // Etat final.
      for (const p of s.players) assertNoLivingFactionLeak(s, p.id);
    });
  }

  it('via playGame (issue de partie) : aucune fuite de faction pour aucun viewer', () => {
    for (const seed of [5, 9, 13]) {
      const players = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
      const result = playGame({ seed, players }, (id) => new RandomPolicy(seed + id.length), { maxSteps: 800 });
      for (const p of result.state.players) assertNoLivingFactionLeak(result.state, p.id);
    }
  });
});
