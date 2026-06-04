import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from '@oye/engine';
import type { GameState, PlayerState, GameEvent } from '@oye/engine';
import type { Faction, CharacterId } from '@oye/content';
import { RandomPolicy, HeuristicPolicy, playGame } from '@oye/ai';
import { playerView, redactEvent } from './view.js';
import type { PublicEvent } from './view.js';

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

describe('playerView — anti-fuite personnage (groupe 2)', () => {
  it('ne revele JAMAIS le personnage d un vivant != viewer', () => {
    const players = [
      mkPlayer({ id: 'a', character: 'gouverneur' }),
      mkPlayer({ id: 'b', character: 'oracle' }),
      mkPlayer({ id: 'c', character: 'sorciere' }),
    ];
    const view = playerView(mkState(players), 'a');
    expect(view.players.find((p) => p.id === 'b')!.character).toBeNull();
    expect(view.players.find((p) => p.id === 'c')!.character).toBeNull();
  });
});

describe('playerView — revelation a la mort (groupe 3)', () => {
  it('un mort a faction ET personnage non-null (revele a tous)', () => {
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

describe('redactEvent — events prives (groupe 6)', () => {
  const privates: GameEvent[] = [
    { type: 'ORACLE_RESULT', playerId: 'a', aboutId: 'b', faction: 'NOBLE' },
    { type: 'FACTION_PEEKED', playerId: 'a', aboutId: 'b', faction: 'PIRATE' },
    { type: 'PERSONA_PEEKED', playerId: 'a', aboutId: 'b', character: 'oracle' },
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

describe('redactEvent — masquage d acteur (groupe 7)', () => {
  it('BEWITCHED : byPlayerId masque (null) pour un tiers, complet pour l acteur', () => {
    const ev: GameEvent = { type: 'BEWITCHED', targetId: 'b', byPlayerId: 'a' };
    expect(redactEvent(ev, 'a')).toEqual(ev); // l acteur voit tout
    const red = redactEvent(ev, 'c') as PublicEvent;
    expect(red).not.toBeNull();
    expect(red.type).toBe('BEWITCHED');
    if (red.type === 'BEWITCHED') {
      expect(red.targetId).toBe('b'); // effet conserve
      expect(red.byPlayerId).toBeNull(); // acteur masque
    }
  });

  it('les events a acteur secret masquent byPlayerId aux non-acteurs', () => {
    const evs: GameEvent[] = [
      { type: 'CHARACTER_SLEPT', targetId: 'b', byPlayerId: 'a' },
      { type: 'CHARMED', targetId: 'b', voteTargetId: 'c', byPlayerId: 'a' },
      { type: 'PROTECTED', targetId: 'b', byPlayerId: 'a' },
      { type: 'PROTECTION_REVEALED', targetId: 'b', byPlayerId: 'a' },
      { type: 'PLAYER_REVIVED', playerId: 'b', byPlayerId: 'a', gold: 3 },
    ];
    for (const ev of evs) {
      const red = redactEvent(ev, 'z') as Record<string, unknown>;
      expect(red.byPlayerId).toBeNull();
      // l acteur garde l info complete
      expect(redactEvent(ev, 'a')).toEqual(ev);
    }
  });
});

describe('redactEvent — events revelant un role (groupe 8)', () => {
  const roleEvents: GameEvent[] = [
    { type: 'PASSIVE_TRIGGERED', passive: 'capitaine', playerId: 'a' },
    { type: 'PASSIVE_SKIPPED', passive: 'capitaine', playerId: 'a' },
    { type: 'ABILITY_SKIPPED', playerId: 'a', character: 'oracle' },
    { type: 'CUISTOT_ROLLED', playerId: 'a', roll: 3 },
  ];
  for (const ev of roleEvents) {
    it(`${ev.type} : transmis a playerId, JAMAIS a un tiers`, () => {
      expect(redactEvent(ev, 'a')).toEqual(ev);
      expect(redactEvent(ev, 'b')).toBeNull();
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
      pendingInterrupts: [{ kind: 'PIRATE_VENGEUR', playerId: 'a' }],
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
  // Reconstruit, pour un viewer, l ensemble des faits faction/personnage des
  // VIVANTS != viewer qui NE DOIVENT PAS apparaitre dans la vue.
  function assertNoLivingLeak(state: GameState, viewerId: string): void {
    const livingOthers = state.players.filter((p) => p.alive && p.id !== viewerId);
    const view = playerView(state, viewerId);

    // 1) players[] : aucune faction/personnage d un vivant != viewer.
    for (const p of view.players) {
      if (p.id !== viewerId && p.alive) {
        expect(p.faction).toBeNull();
        expect(p.character).toBeNull();
      }
    }

    // 2) log : aucun event NE FUITE la faction/personnage d un vivant != viewer
    //    A MOINS que le viewer soit un destinataire LEGITIME de l info (l event
    //    lui etait adresse : il est l auteur/le peeker, ou un participant direct
    //    de l echange — il a appris l info par une mecanique de jeu legale).
    void livingOthers;
    for (const e of view.log) {
      const obj = e as Record<string, unknown>;

      // a) Aucun event vu ne doit porter une `faction` revelant un vivant != viewer.
      //    Les seuls events portant `faction` (ORACLE_RESULT/FACTION_PEEKED) sont
      //    prives au peeker => ils ne sont presents QUE si playerId === viewer.
      if ('faction' in obj) {
        expect(obj.playerId).toBe(viewerId);
      }

      // b) Aucun event vu ne doit porter un `character` revelant un vivant != viewer,
      //    sauf si le viewer est un destinataire legitime de cet event.
      if ('character' in obj) {
        const legitRecipient =
          obj.playerId === viewerId || // ABILITY_SKIPPED / PERSONA_PEEKED (peeker)
          obj.fromId === viewerId || // HERITAGE_BEQUEATHED (le mort qui legue)
          obj.toId === viewerId; // HERITAGE_BEQUEATHED (le receveur)
        expect(legitRecipient).toBe(true);
      }
    }
  }

  for (const seed of [1, 2, 3, 7, 11, 42]) {
    it(`seed ${seed} : aucune fuite pour aucun viewer, a plusieurs instants`, () => {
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
        for (const p of s.players) assertNoLivingLeak(s, p.id);
        const pid = s.awaiting.playerId;
        const action = policyFor(pid).decide(s, pid);
        s = applyAction(s, action).state;
      }
      // Etat final.
      for (const p of s.players) assertNoLivingLeak(s, p.id);
    });
  }

  it('via playGame (issue de partie) : aucune fuite pour aucun viewer', () => {
    for (const seed of [5, 9, 13]) {
      const players = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
      const result = playGame({ seed, players }, (id) => new RandomPolicy(seed + id.length), { maxSteps: 800 });
      for (const p of result.state.players) assertNoLivingLeak(result.state, p.id);
    }
  });
});
