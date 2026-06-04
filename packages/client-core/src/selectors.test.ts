import { describe, it, expect } from 'vitest';
import type { PlayerView, PublicPlayer } from '@oye/server';
import type { ActionRequest } from '@oye/engine';
import {
  isMyTurn,
  promptText,
  seats,
  deadList,
  actionButtons,
  actionGroups,
  votePanel,
} from './selectors.js';

function player(overrides: Partial<PublicPlayer> & { id: string; name: string }): PublicPlayer {
  return {
    isBot: false,
    seatIndex: 0,
    gold: 5,
    maxGold: 10,
    alive: true,
    character: 'gouverneur',
    faction: null,
    ...overrides,
  };
}

function view(overrides: Partial<PlayerView> = {}): PlayerView {
  return {
    me: 'p1',
    phase: 'NAVIGATION',
    round: 1,
    currentIsland: null,
    myFaction: 'PIRATE',
    myCharacter: 'flibustier',
    myInheritedCharacters: [],
    players: [
      // Moi : revele.
      player({ id: 'p1', name: 'Alice', character: 'flibustier', faction: 'PIRATE' }),
      // Vivant != moi : personnage PUBLIC, faction redacted (null).
      player({ id: 'p2', name: 'Bob', character: 'sorciere' }),
      // Mort : revele.
      player({ id: 'p3', name: 'Carol', alive: false, character: 'oracle', faction: 'NOBLE' }),
    ],
    vote: null,
    winner: null,
    awaiting: null,
    legalActions: [],
    log: [],
    ...overrides,
  };
}

describe('isMyTurn', () => {
  it('faux si awaiting null', () => {
    expect(isMyTurn(view())).toBe(false);
  });
  it('vrai si awaiting non-null', () => {
    const a: ActionRequest = { type: 'VOTE_DECLARE', playerId: 'p1' };
    expect(isMyTurn(view({ awaiting: a }))).toBe(true);
  });
});

describe('promptText', () => {
  it('vide hors de mon tour', () => {
    expect(promptText(view())).toBe('');
  });
  it('coherent pour ABILITY (mentionne le personnage)', () => {
    const a: ActionRequest = { type: 'ABILITY', playerId: 'p1', character: 'flibustier' };
    expect(promptText(view({ awaiting: a }))).toContain('Le Flibustier');
  });
  it('coherent pour MARCHAND_RESPOND (mentionne le proposeur)', () => {
    const a: ActionRequest = { type: 'MARCHAND_RESPOND', playerId: 'p1', fromId: 'p2', amount: 2 };
    const text = promptText(view({ awaiting: a }));
    expect(text).toContain('Bob');
    expect(text).toContain('2 or');
  });
  it('coherent pour VOTE_TARGET', () => {
    const a: ActionRequest = { type: 'VOTE_TARGET', playerId: 'p1' };
    expect(promptText(view({ awaiting: a }))).toMatch(/Planche/);
  });
});

describe('seats', () => {
  it('reflete la redaction : personnage PUBLIC, faction null pour un vivant qui n est pas moi', () => {
    const s = seats(view());
    const bob = s.find((x) => x.id === 'p2')!;
    expect(bob.characterName).toBe('La Sorciere Vaudou');
    expect(bob.factionName).toBeNull();
    expect(bob.isMe).toBe(false);
  });
  it('expose mon personnage/faction (revele)', () => {
    const me = seats(view()).find((x) => x.id === 'p1')!;
    expect(me.isMe).toBe(true);
    expect(me.characterName).toBe('Le Flibustier');
    expect(me.factionName).toBe('Pirates');
  });
  it('expose le personnage/faction d un mort (revele)', () => {
    const dead = seats(view()).find((x) => x.id === 'p3')!;
    expect(dead.alive).toBe(false);
    expect(dead.characterName).toBe("L'Oracle des Mers");
    expect(dead.factionName).toBe('Nobles');
  });
});

describe('deadList', () => {
  it('ne contient que les morts', () => {
    const d = deadList(view());
    expect(d.map((x) => x.id)).toEqual(['p3']);
  });
});

describe('actionButtons', () => {
  it('une entree par action legale, avec libelle', () => {
    const v = view({
      legalActions: [
        { type: 'ABILITY_SKIP', playerId: 'p1', character: 'flibustier' },
        { type: 'FLIBUSTIER_SHOOT', playerId: 'p1', character: 'flibustier', targetId: 'p2' },
      ],
    });
    const btns = actionButtons(v);
    expect(btns).toHaveLength(2);
    expect(btns[0]!.label).toBeTruthy();
    expect(btns[1]!.label).toContain('Bob');
  });
  it('vide si aucune action legale', () => {
    expect(actionButtons(view())).toEqual([]);
  });
});

describe('actionGroups', () => {
  it('collapse plusieurs SIRENE_CHARM (cibles differentes) en UN groupe « Charmer » avec N options', () => {
    const v = view({
      legalActions: [
        { type: 'SIRENE_CHARM', playerId: 'p1', character: 'sirene', targetId: 'p2', voteTargetId: 'p3' },
        { type: 'SIRENE_CHARM', playerId: 'p1', character: 'sirene', targetId: 'p3', voteTargetId: 'p2' },
      ],
    });
    const g = actionGroups(v);
    expect(g).toHaveLength(1);
    expect(g[0]!.verb).toBe('Charmer');
    expect(g[0]!.options).toHaveLength(2);
    expect(g[0]!.options.map((o) => o.targetLabel)).toEqual(['Bob', 'Carol']);
    expect(g[0]!.options[0]!.targetId).toBe('p2');
  });

  it('ABILITY_SKIP → groupe « Passer » à une seule option, targetId null', () => {
    const v = view({
      legalActions: [{ type: 'ABILITY_SKIP', playerId: 'p1', character: 'flibustier' }],
    });
    const g = actionGroups(v);
    expect(g).toHaveLength(1);
    expect(g[0]!.verb).toBe('Passer');
    expect(g[0]!.options).toHaveLength(1);
    expect(g[0]!.options[0]!.targetId).toBeNull();
    expect(g[0]!.options[0]!.targetLabel).toBeNull();
  });

  it('GOUVERNEUR GAIN + DRAINs → deux groupes (« Gagner 1 or » sans cible, « Drainer » avec cibles)', () => {
    const v = view({
      legalActions: [
        { type: 'GOUVERNEUR_ACTION', playerId: 'p1', character: 'gouverneur', mode: 'GAIN' },
        { type: 'GOUVERNEUR_ACTION', playerId: 'p1', character: 'gouverneur', mode: 'DRAIN', targetId: 'p2' },
        { type: 'GOUVERNEUR_ACTION', playerId: 'p1', character: 'gouverneur', mode: 'DRAIN', targetId: 'p3' },
      ],
    });
    const g = actionGroups(v);
    expect(g.map((x) => x.verb)).toEqual(['Gagner 1 or', 'Drainer']);
    const gain = g[0]!;
    expect(gain.options).toHaveLength(1);
    expect(gain.options[0]!.targetId).toBeNull();
    const drain = g[1]!;
    expect(drain.options).toHaveLength(2);
    expect(drain.options.map((o) => o.targetLabel)).toEqual(['Bob', 'Carol']);
  });

  it('CARTOGRAPHE_PICK → groupe avec libellés de noms d\'île', () => {
    const v = view({
      legalActions: [
        { type: 'CARTOGRAPHE_PICK', playerId: 'p1', islandId: 'caverne_doree' },
        { type: 'CARTOGRAPHE_PICK', playerId: 'p1', islandId: 'ile_reconfort' },
      ],
    });
    const g = actionGroups(v);
    expect(g).toHaveLength(1);
    expect(g[0]!.verb).toBe('Choisir l\'île');
    expect(g[0]!.options.map((o) => o.targetLabel)).toEqual(['Caverne doree', 'Ile du Reconfort']);
    expect(g[0]!.options[0]!.targetId).toBe('caverne_doree');
  });
});

describe('votePanel', () => {
  it('null hors vote', () => {
    expect(votePanel(view())).toBeNull();
  });
  it('agrege les ballots par nom de cible', () => {
    const v = view({
      vote: { cost: 1, voters: ['p1', 'p2'], ballots: { p1: 'p2', p2: 'p2', p3: 'p1' } },
    });
    const panel = votePanel(v)!;
    expect(panel.active).toBe(true);
    expect(panel.cost).toBe(1);
    // Bob a 2 voix (en tete), Alice 1.
    expect(panel.tally[0]).toEqual({ name: 'Bob', votes: 2 });
    expect(panel.tally[1]).toEqual({ name: 'Alice', votes: 1 });
  });
  it('tally vide si aucun ballot', () => {
    const v = view({ vote: { cost: 1, voters: [], ballots: {} } });
    expect(votePanel(v)!.tally).toEqual([]);
  });
});
