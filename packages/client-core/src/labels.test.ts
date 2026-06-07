import { describe, it, expect } from 'vitest';
import type { Action, GameEvent } from '@oye/engine';
import type { PlayerView, PublicEvent, PublicPlayer } from '@oye/server';
import {
  actionLabel,
  characterName,
  factionName,
  islandName,
  nameOf,
  eventText,
} from './labels.js';

function player(id: string, name: string): PublicPlayer {
  return {
    id,
    name,
    isBot: false,
    seatIndex: 0,
    gold: 5,
    maxGold: 10,
    alive: true,
    character: 'gouverneur',
    faction: null,
  };
}

function view(overrides: Partial<PlayerView> = {}): PlayerView {
  return {
    me: 'p1',
    phase: 'NAVIGATION',
    round: 2,
    currentIsland: 'caverne_doree',
    captainId: null,
    activeId: null,
    myFaction: 'PIRATE',
    myCharacter: 'flibustier',
    myInheritedCharacters: [],
    players: [
      player('p1', 'Alice'),
      player('p2', 'Bob'),
      player('p3', 'Carol'),
    ],
    vote: { cost: 1, voters: [], ballots: {} },
    winner: null,
    awaiting: null,
    legalActions: [],
    log: [],
    ...overrides,
  };
}

describe('tables de noms', () => {
  it('characterName retourne le nom FR du contenu', () => {
    expect(characterName('flibustier')).toBe('Le Flibustier');
  });
  it('factionName couvre les trois factions avec accents', () => {
    expect(factionName('PIRATE')).toBe('Pirates');
    expect(factionName('NOBLE')).toBe('Nobles');
    expect(factionName('ECUME')).toBe('Écume Sanglante');
  });
  it('islandName retourne le nom FR du contenu', () => {
    expect(islandName('caverne_doree')).toBe('Caverne dorée');
  });
});

describe('nameOf', () => {
  it('resout un id en pseudo', () => {
    expect(nameOf(view(), 'p2')).toBe('Bob');
  });
  it('repli sur l id si inconnu', () => {
    expect(nameOf(view(), 'inconnu')).toBe('inconnu');
  });
});

// Une instance representative de CHAQUE variante d'Action.
const ALL_ACTIONS: { action: Action; targetNames?: string[] }[] = [
  { action: { type: 'ABILITY_SKIP', playerId: 'p1', character: 'flibustier' } },
  { action: { type: 'CHARMEUR_SLEEP', playerId: 'p1', character: 'charmeur', targetId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'GOUVERNEUR_ACTION', playerId: 'p1', character: 'gouverneur', card: 'SOUSTRAIRE', targetId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'GOUVERNEUR_ACTION', playerId: 'p1', character: 'gouverneur', card: 'OFFRIR', targetId: 'p1' } },
  { action: { type: 'FLIBUSTIER_SHOOT', playerId: 'p1', character: 'flibustier', targetId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'MEDECIN_HEAL', playerId: 'p1', character: 'medecin', targetId: 'p3' }, targetNames: ['Carol'] },
  { action: { type: 'CANONNIERE_FIRE', playerId: 'p1', character: 'canonniere', targetIds: ['p2', 'p3'] }, targetNames: ['Bob', 'Carol'] },
  { action: { type: 'CUISTOT_DISTRIBUTE', playerId: 'p1', character: 'cuistot', allocations: { p2: 1, p3: 2 } }, targetNames: ['Bob', 'Carol'] },
  { action: { type: 'VOLEUSE_STEAL', playerId: 'p1', character: 'voleuse', fromId: 'p2', allocations: { p1: 1 } }, targetNames: ['Bob'] },
  { action: { type: 'ORACLE_INSPECT', playerId: 'p1', character: 'oracle', targetId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'SINGE_SWAP', playerId: 'p1', character: 'singe', targetId: 'p3' }, targetNames: ['Carol'] },
  { action: { type: 'SORCIERE_BEWITCH', playerId: 'p1', character: 'sorciere', targetId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'SIRENE_CHARM', playerId: 'p1', character: 'sirene', targetId: 'p2', voteTargetId: 'p3' }, targetNames: ['Bob', 'Carol'] },
  { action: { type: 'CACHE_SANG_PROTECT', playerId: 'p1', character: 'cache_sang', targetId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'VOTE_DECLARE', playerId: 'p1', willVote: true } },
  { action: { type: 'VOTE_DECLARE', playerId: 'p1', willVote: false } },
  { action: { type: 'VOTE_TARGET', playerId: 'p1', targetId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'GOUVERNEUR_TIEBREAK', playerId: 'p1', targetId: 'p3' }, targetNames: ['Carol'] },
  { action: { type: 'PASSIVE_SKIP', playerId: 'p1' } },
  { action: { type: 'VENGEUR_STRIKE', playerId: 'p1', targetId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'ANGE_ABYSSES_REVIVE', playerId: 'p1', deadId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'CROQUE_MORT_STRIKE', playerId: 'p1', targetId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'MAITRE_POUDRE_SPEND', playerId: 'p1', victimId: 'p2', amount: 2 }, targetNames: ['Bob'] },
  { action: { type: 'ASSASSIN_BRUMES_STRIKE', playerId: 'p1', victimId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'GARDIEN_ANCRE_ABSORB', playerId: 'p1', victimId: 'p3' }, targetNames: ['Carol'] },
  { action: { type: 'BANQUIER_GAIN', playerId: 'p1' } },
  { action: { type: 'HERITAGE_BEQUEST', playerId: 'p1', character: 'flibustier', receiverId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'HERITAGE_SKIP', playerId: 'p1', character: 'flibustier' } },
  { action: { type: 'MOINE_GIVE_ACTION', playerId: 'p1', targetId: 'p2', amount: 2 }, targetNames: ['Bob'] },
  { action: { type: 'MOINE_SKIP', playerId: 'p1' } },
  { action: { type: 'MARIONNETTISTE_SWAP', playerId: 'p1', aId: 'p2', bId: 'p3', stealFromId: 'p2' }, targetNames: ['Bob', 'Carol'] },
  { action: { type: 'MARIONNETTISTE_SKIP', playerId: 'p1' } },
  { action: { type: 'DEMOISELLE_STEAL_ACTION', playerId: 'p1', fromId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'DEMOISELLE_DECLINE', playerId: 'p1' } },
  { action: { type: 'CARTOGRAPHE_PICK', playerId: 'p1', islandId: 'volcan' } },
  { action: { type: 'NAVIGATEUR_DECISION', playerId: 'p1', redraw: true } },
  { action: { type: 'NAVIGATEUR_DECISION', playerId: 'p1', redraw: false } },
  { action: { type: 'EQUIPAGE_OFFRANDE', playerId: 'p1', targetId: 'p2' }, targetNames: ['Bob'] },
  { action: { type: 'EQUIPAGE_MARQUE', playerId: 'p1', targetId: 'p3' }, targetNames: ['Carol'] },
  { action: { type: 'EQUIPAGE_PASS', playerId: 'p1' } },
  { action: { type: 'EQUIPAGE_ECHANGE', playerId: 'p1', aId: 'p2', bId: 'p3' }, targetNames: ['Bob', 'Carol'] },
  { action: { type: 'EQUIPAGE_MURMURE', playerId: 'p1', viewerId: 'p2', aboutId: 'p3' }, targetNames: ['Bob', 'Carol'] },
];

describe('actionLabel', () => {
  const v = view();
  for (const { action, targetNames } of ALL_ACTIONS) {
    it(`${action.type} : libelle non vide et resout les noms`, () => {
      const label = actionLabel(action, v);
      expect(label).toBeTruthy();
      expect(label.length).toBeGreaterThan(0);
      // Aucun id brut de joueur ne doit apparaitre (resolu en nom).
      expect(label).not.toMatch(/\bp[123]\b/);
      for (const name of targetNames ?? []) {
        expect(label).toContain(name);
      }
    });
  }

  it('couvre tous les types d Action distincts presents dans ALL_ACTIONS', () => {
    const covered = new Set(ALL_ACTIONS.map((a) => a.action.type));
    // 39 types distincts dans l'union Action (certains testes avec plusieurs variantes de champs).
    expect(covered.size).toBe(39);
  });

  it('VOTE_DECLARE willVote utilise le cout du vote courant', () => {
    const v2 = view({ vote: { cost: 2, voters: [], ballots: {} } });
    expect(actionLabel({ type: 'VOTE_DECLARE', playerId: 'p1', willVote: true }, v2)).toContain('2 or');
  });

  it('repli sur l id pour une cible inconnue', () => {
    const label = actionLabel({ type: 'FLIBUSTIER_SHOOT', playerId: 'p1', character: 'flibustier', targetId: 'ghost' }, v);
    expect(label).toContain('ghost');
  });
});

// Une instance representative de chaque PublicEvent (GameEvent redacted).
const ALL_EVENTS: PublicEvent[] = [
  { type: 'GAME_CREATED', round: 1 },
  { type: 'PHASE_ENTERED', phase: 'NUIT', round: 2 },
  { type: 'ISLAND_DRAWN', islandId: 'volcan' },
  { type: 'ISLAND_EFFECT_APPLIED', islandId: 'volcan' },
  { type: 'GOLD_CHANGED', playerId: 'p2', delta: -3, gold: 2 },
  { type: 'PLAYER_DIED', playerId: 'p2', cause: 'PLANCHE' },
  { type: 'GAME_OVER', winner: 'PIRATE' },
  { type: 'ABILITY_SKIPPED', playerId: 'p1', character: 'flibustier' },
  { type: 'CHARACTER_SLEPT', targetId: 'p2', byPlayerId: 'p1' },
  { type: 'CUISTOT_ROLLED', playerId: 'p1', roll: 4 },
  { type: 'PERSONA_SWAPPED', playerA: 'p1', playerB: 'p2' },
  { type: 'ORACLE_RESULT', playerId: 'p1', aboutId: 'p2', faction: 'NOBLE' },
  { type: 'BEWITCHED', targetId: 'p2', byPlayerId: 'p1' },
  { type: 'CHARMED', targetId: 'p2', voteTargetId: 'p3', byPlayerId: 'p1' },
  { type: 'PROTECTED', targetId: 'p2', byPlayerId: 'p1' },
  { type: 'PROTECTION_REVEALED', targetId: 'p2', byPlayerId: 'p1' },
  { type: 'FORCED_VOTE', voterId: 'p2', targetId: 'p3' },
  { type: 'REVOTE', reason: 'PROTECTION' },
  { type: 'PERSONA_GIVEN', fromId: 'p1', toId: 'p2' },
  { type: 'PERSONAS_SHUFFLED' },
  { type: 'GOLD_SWAPPED', playerA: 'p1', playerB: 'p2' },
  { type: 'SACRIFICED', targetId: 'p2' },
  { type: 'PERSONA_PEEKED', playerId: 'p1', aboutId: 'p2', character: 'oracle' },
  { type: 'PASSIVE_TRIGGERED', passive: 'banquier', playerId: 'p1' },
  { type: 'PASSIVE_SKIPPED', passive: 'banquier', playerId: 'p1' },
  { type: 'PLAYER_REVIVED', playerId: 'p2', byPlayerId: 'p1', gold: 5 },
  { type: 'HERITAGE_BEQUEATHED', fromId: 'p2', toId: 'p1', character: 'flibustier' },
  { type: 'EQUIPAGE_ACTION', action: 'OFFRANDE', playerId: 'p2' },
  { type: 'FACTION_PEEKED', playerId: 'p1', aboutId: 'p2', faction: 'ECUME' },
  { type: 'ISLAND_CHOSEN', islandId: 'volcan', byPlayerId: 'p1' },
  { type: 'ISLAND_REDRAWN', islandId: 'volcan', byPlayerId: 'p1' },
  { type: 'PERSONA_TRADED', marchandId: 'p1', targetId: 'p2', amount: 1 },
  { type: 'TRADE_REFUSED', marchandId: 'p1', targetId: 'p2' },
];

describe('eventText', () => {
  const v = view();
  for (const event of ALL_EVENTS) {
    it(`${event.type} : texte non vide`, () => {
      const text = eventText(event, v);
      expect(text).toBeTruthy();
      expect(text.length).toBeGreaterThan(0);
    });
  }

  it('acteur secret (byPlayerId null) affiche un acteur anonyme (rendu defensif)', () => {
    // Le serveur ne masque plus `byPlayerId` (acteur public), mais le rendu
    // garde une branche defensive pour un acteur null : on la couvre via cast.
    const ev = { type: 'CHARACTER_SLEPT', targetId: 'p2', byPlayerId: null } as unknown as GameEvent;
    const text = eventText(ev, v);
    expect(text).toContain('Quelqu');
    expect(text).toContain('Bob');
  });

  it('couvre tous les types de GameEvent', () => {
    const covered = new Set(ALL_EVENTS.map((e) => e.type));
    const allTypes: GameEvent['type'][] = [
      'GAME_CREATED', 'PHASE_ENTERED', 'ISLAND_DRAWN', 'GOLD_CHANGED', 'PLAYER_DIED',
      'GAME_OVER', 'ABILITY_SKIPPED', 'CHARACTER_SLEPT', 'CUISTOT_ROLLED', 'PERSONA_SWAPPED',
      'ORACLE_RESULT', 'BEWITCHED', 'CHARMED', 'PROTECTED', 'PROTECTION_REVEALED',
      'FORCED_VOTE', 'REVOTE', 'ISLAND_EFFECT_APPLIED', 'PERSONA_GIVEN', 'PERSONAS_SHUFFLED',
      'GOLD_SWAPPED', 'SACRIFICED', 'PERSONA_PEEKED', 'PASSIVE_TRIGGERED', 'PASSIVE_SKIPPED',
      'PLAYER_REVIVED', 'HERITAGE_BEQUEATHED', 'EQUIPAGE_ACTION', 'FACTION_PEEKED',
      'ISLAND_CHOSEN', 'ISLAND_REDRAWN', 'PERSONA_TRADED', 'TRADE_REFUSED',
    ];
    for (const t of allTypes) {
      expect(covered.has(t)).toBe(true);
    }
  });
});
