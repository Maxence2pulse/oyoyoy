// packages/engine/src/demoiselle.test.ts
import { describe, it, expect } from 'vitest';
import { openVote } from './voting.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { CharacterId, GameState, PlayerState } from './types.js';

/** Joueur de test minimal. */
function mkPlayer(id: string, character: CharacterId, gold: number): PlayerState {
  return {
    id,
    name: id.toUpperCase(),
    isBot: false,
    faction: character === 'gouverneur' ? 'NOBLE' : 'PIRATE',
    character,
    gold,
    maxGold: 10,
    alive: true,
  };
}

/**
 * Construit un etat PLANCHE avec le vote ouvert. La Demoiselle est en tete d'ordre
 * (premier votant non-Gouverneur), suivie de joueurs neutres (oracle : aucun effet
 * de vote en Planche) dont l'or est parametrable, puis un Gouverneur.
 * `govGold` = or du Gouverneur (5 par defaut). Cout du vote = 1 (defaut).
 */
function plancheWithDemoiselle(opts: {
  demoiselleGold: number;
  otherGolds: number[];
  govGold?: number;
}): GameState {
  const players: PlayerState[] = [
    mkPlayer('dem', 'demoiselle', opts.demoiselleGold),
    ...opts.otherGolds.map((g, i) => mkPlayer(`p${i}`, 'oracle', g)),
    mkPlayer('gov', 'gouverneur', opts.govGold ?? 5),
  ];
  const s: GameState = {
    players,
    phase: 'PLANCHE',
    round: 1,
    awaiting: null,
    currentIsland: null,
    vote: null,
    winner: null,
    rngSeed: 42,
    log: [],
  };
  openVote(s);
  return s;
}

describe('Demoiselle - vol pour financer son vote (Plan 3c)', () => {
  it('(1) a 1 or, cout 1 : on pose DEMOISELLE_STEAL au lieu de VOTE_DECLARE', () => {
    const s = plancheWithDemoiselle({ demoiselleGold: 1, otherGolds: [3, 0] });
    expect(s.awaiting?.type).toBe('DEMOISELLE_STEAL');
    expect(s.awaiting?.playerId).toBe('dem');
  });

  it('(2) enumerate : DEMOISELLE_DECLINE + un STEAL_ACTION par joueur >=2 or (hors elle)', () => {
    // p0=3, p1=0, p2=2 ; gov=1 (donc non cible). Cibles attendues : p0, p2.
    const s = plancheWithDemoiselle({ demoiselleGold: 1, otherGolds: [3, 0, 2], govGold: 1 });
    const acts = enumerateLegalActions(s, 'dem');
    expect(acts.some((a) => a.type === 'DEMOISELLE_DECLINE' && a.playerId === 'dem')).toBe(true);
    const fromIds = acts
      .filter((a) => a.type === 'DEMOISELLE_STEAL_ACTION')
      .map((a) => (a.type === 'DEMOISELLE_STEAL_ACTION' ? a.fromId : ''))
      .sort();
    expect(fromIds).toEqual(['p0', 'p2']);
  });

  it('(3) STEAL_ACTION : victime -1, Demoiselle +1, puis awaiting=VOTE_DECLARE pour elle', () => {
    let s = plancheWithDemoiselle({ demoiselleGold: 1, otherGolds: [3, 0] });
    s = applyAction(s, { type: 'DEMOISELLE_STEAL_ACTION', playerId: 'dem', fromId: 'p0' }).state;
    expect(s.players.find((p) => p.id === 'p0')!.gold).toBe(2);
    expect(s.players.find((p) => p.id === 'dem')!.gold).toBe(2);
    expect(s.awaiting?.type).toBe('VOTE_DECLARE');
    expect(s.awaiting?.playerId).toBe('dem');
  });

  it('(3b) apres le vol, elle peut declarer willVote=true et paie le cout', () => {
    let s = plancheWithDemoiselle({ demoiselleGold: 1, otherGolds: [3, 0] });
    s = applyAction(s, { type: 'DEMOISELLE_STEAL_ACTION', playerId: 'dem', fromId: 'p0' }).state;
    const acts = enumerateLegalActions(s, 'dem');
    expect(acts.some((a) => a.type === 'VOTE_DECLARE' && a.willVote === true)).toBe(true);
    s = applyAction(s, { type: 'VOTE_DECLARE', playerId: 'dem', willVote: true }).state;
    expect(s.players.find((p) => p.id === 'dem')!.gold).toBe(1); // 2 - cout 1
    expect(s.awaiting?.type).toBe('VOTE_TARGET');
  });

  it('(4) DEMOISELLE_DECLINE : marquee declinante, on passe au votant suivant', () => {
    let s = plancheWithDemoiselle({ demoiselleGold: 1, otherGolds: [3, 0] });
    s = applyAction(s, { type: 'DEMOISELLE_DECLINE', playerId: 'dem' }).state;
    expect(s.players.find((p) => p.id === 'dem')!.gold).toBe(1); // or inchange
    expect(s.awaiting?.type).toBe('VOTE_DECLARE');
    expect(s.awaiting?.playerId).toBe('p0'); // votant suivant
  });

  it('(5) a 1 or mais AUCUNE victime >=2 : pas de DEMOISELLE_STEAL, declinee directement', () => {
    // Tous les autres (gov inclus) ont <2 or -> aucune cible de vol.
    const s = plancheWithDemoiselle({ demoiselleGold: 1, otherGolds: [1, 0, 1], govGold: 1 });
    expect(s.awaiting?.type).not.toBe('DEMOISELLE_STEAL');
    expect(s.awaiting?.type).toBe('VOTE_DECLARE');
    expect(s.awaiting?.playerId).toBe('p0'); // la Demoiselle a ete declinee, on est au suivant
  });

  it('(6) a >=2 or : flux de vote normal, pas de requete de vol', () => {
    const s = plancheWithDemoiselle({ demoiselleGold: 2, otherGolds: [3, 0] });
    expect(s.awaiting?.type).toBe('VOTE_DECLARE');
    expect(s.awaiting?.playerId).toBe('dem');
  });

  it('(7) Tribut (cout 2), Demoiselle a 1 or : vole 1 -> 2, mais ne peut PAS voter (point de design #25)', () => {
    // Conflit de regles documente (#25) : « vole 1 or » suppose un cout 1. Sous
    // Tribut de la Planche (cout 2), voler 1 amene a 2, pas > 2 -> elle ne peut
    // toujours pas voter. Ce test fige le comportement ACTUEL (pas de crash, vol
    // gache) jusqu'a arbitrage de l'auteur.
    const players: PlayerState[] = [
      mkPlayer('dem', 'demoiselle', 1),
      mkPlayer('p0', 'oracle', 3),
      mkPlayer('gov', 'gouverneur', 5),
    ];
    const s: GameState = {
      players, phase: 'PLANCHE', round: 1, awaiting: null, currentIsland: null,
      vote: null, winner: null, rngSeed: 42, log: [],
      islandMods: {
        goldGainBonus: 0, goldGainMultiplier: 1, noGoldGain: false, extraLossPerLoss: 0,
        voteCostOverride: 2, skipNavigation: false, skipPlanche: false, doublePlanche: false,
        abilityGoldCost: 0, scorbutThreshold: null, medecinCap: null, sacrificedId: null,
        retaliateOnLoss: false, sireneTwice: false, singeCanSwapGold: false,
      },
    };
    openVote(s);
    expect(s.awaiting?.type).toBe('DEMOISELLE_STEAL');
    const { state } = applyAction(s, { type: 'DEMOISELLE_STEAL_ACTION', playerId: 'dem', fromId: 'p0' });
    // Apres le vol : elle est a 2 or, mais le cout est 2 -> VOTE_DECLARE n'offre que le refus.
    expect(state.players.find((p) => p.id === 'dem')!.gold).toBe(2);
    expect(state.awaiting?.type).toBe('VOTE_DECLARE');
    const actions = enumerateLegalActions(state, 'dem');
    expect(actions.some((a) => a.type === 'VOTE_DECLARE' && a.willVote === true)).toBe(false);
  });
});
