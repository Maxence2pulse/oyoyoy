// packages/engine/src/heritage.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { changeGold } from './gold.js';
import type { GameState, PlayerState } from './types.js';
import type { CharacterId } from '@oye/content';

/**
 * Etat de base : partie 7 joueurs creee puis stabilisee. On neutralise awaiting et
 * la file d'interruptions pour piloter manuellement la mort + le drainage.
 * On force des factions/persos surs : un Gouverneur NOBLE vivant + des persos
 * neutres pour eviter un game-over premature (deriveWinner).
 */
function baseState(): GameState {
  let s = createGame({ seed: 1, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s);
  s.awaiting = null;
  s.pendingInterrupts = [];
  // Persos/factions deterministes (eviter game-over et garantir des cibles).
  const set = (i: number, character: CharacterId, faction: PlayerState['faction']) => {
    const p = s.players[i]!;
    p.character = character;
    p.faction = faction;
    p.alive = true;
    p.gold = 5;
    p.maxGold = 10;
  };
  set(0, 'flibustier', 'PIRATE');
  set(1, 'gouverneur', 'NOBLE');
  set(2, 'medecin', 'NOBLE');
  set(3, 'cuistot', 'NOBLE');
  set(4, 'voleuse', 'PIRATE');
  set(5, 'canonniere', 'PIRATE');
  set(6, 'charmeur', 'NOBLE');
  return s;
}

/** Tue un joueur par perte d'or (0 or), declenchant onDeath. */
function killByGold(s: GameState, id: string): void {
  const p = s.players.find((q) => q.id === id)!;
  const events: GameState['log'] = [];
  changeGold(s, p, -p.gold, events, 'LOSS');
  s.log.push(...events);
}

describe('Heritage Maudit', () => {
  it('(1) un Flibustier qui meurt presente une offre HERITAGE au mort', () => {
    const s = baseState();
    killByGold(s, 'p0');
    const drained = advance(s);
    expect(drained.awaiting?.type).toBe('PASSIVE');
    expect(drained.awaiting).toMatchObject({
      type: 'PASSIVE',
      playerId: 'p0',
      offer: { kind: 'HERITAGE', playerId: 'p0', character: 'flibustier' },
    });
  });

  it('(2) enumere SKIP + un BEQUEST par joueur vivant != le mort', () => {
    const s = baseState();
    killByGold(s, 'p0');
    const drained = advance(s);
    const actions = enumerateLegalActions(drained, 'p0');
    expect(actions).toContainEqual({ type: 'HERITAGE_SKIP', playerId: 'p0', character: 'flibustier' });
    const beqs = actions.filter((a) => a.type === 'HERITAGE_BEQUEST');
    // 6 vivants restants (p1..p6) -> 6 BEQUEST.
    expect(beqs).toHaveLength(6);
    expect(beqs.every((a) => a.type === 'HERITAGE_BEQUEST' && a.receiverId !== 'p0')).toBe(true);
    // Pas de doublon, et tous les vivants couverts.
    const receivers = beqs.map((a) => (a.type === 'HERITAGE_BEQUEST' ? a.receiverId : '')).sort();
    expect(receivers).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
  });

  it('(3) BEQUEST -> le receveur herite du perso + event HERITAGE_BEQUEATHED', () => {
    const s = baseState();
    killByGold(s, 'p0');
    const drained = advance(s);
    const { state, events } = applyAction(drained, {
      type: 'HERITAGE_BEQUEST', playerId: 'p0', character: 'flibustier', receiverId: 'p2',
    });
    const receiver = state.players.find((p) => p.id === 'p2')!;
    expect(receiver.inheritedCharacters).toContain('flibustier');
    expect(events).toContainEqual({ type: 'HERITAGE_BEQUEATHED', fromId: 'p0', toId: 'p2', character: 'flibustier' });
    // L'offre est consommee.
    expect(state.pendingInterrupts?.some((o) => o.kind === 'HERITAGE')).toBe(false);
    // Le mort reste mort, son perso reste flibustier (revele).
    const dead = state.players.find((p) => p.id === 'p0')!;
    expect(dead.alive).toBe(false);
    expect(dead.character).toBe('flibustier');
  });

  it('(4) le receveur est appele en Navigation pour le perso herite (cumul)', () => {
    const s = baseState();
    // p2 (medecin) recoit le flibustier hérité -> appele aux DEUX slots (medecin + flibustier).
    killByGold(s, 'p0');
    let st = advance(s);
    ({ state: st } = applyAction(st, {
      type: 'HERITAGE_BEQUEST', playerId: 'p0', character: 'flibustier', receiverId: 'p2',
    }));
    // Forcer un nouveau tour propre pour atteindre la Navigation (inheritedCharacters persiste).
    // On rejoue jusqu'a tomber sur une requete ABILITY {playerId:'p2', character:'flibustier'}.
    const seenAbilities: Array<{ playerId: string; character: string }> = [];
    let guard = 0;
    while (st.phase !== 'TERMINE' && guard++ < 200) {
      const a = st.awaiting;
      if (!a) { st = advance(st); continue; }
      if (a.type === 'ABILITY') {
        seenAbilities.push({ playerId: a.playerId, character: a.character });
        // Le receveur peut tirer comme Flibustier herite : verifier qu'une action existe.
        const legal = enumerateLegalActions(st, a.playerId);
        expect(legal.length).toBeGreaterThan(0);
      }
      // Jouer la 1ere action legale (les bots SKIP) pour avancer.
      const legal = enumerateLegalActions(st, a.playerId);
      if (legal.length === 0) break;
      ({ state: st } = applyAction(st, legal[0]!));
      // Arret des qu'on a vu p2 appele pour flibustier (et pour medecin).
      if (
        seenAbilities.some((x) => x.playerId === 'p2' && x.character === 'flibustier') &&
        seenAbilities.some((x) => x.playerId === 'p2' && x.character === 'medecin')
      ) break;
    }
    expect(seenAbilities).toContainEqual({ playerId: 'p2', character: 'flibustier' });
    expect(seenAbilities).toContainEqual({ playerId: 'p2', character: 'medecin' });
  });

  it('(5) SKIP -> personne n herite, la capacite est perdue', () => {
    const s = baseState();
    killByGold(s, 'p0');
    const drained = advance(s);
    const { state } = applyAction(drained, { type: 'HERITAGE_SKIP', playerId: 'p0', character: 'flibustier' });
    expect(state.players.some((p) => p.inheritedCharacters?.includes('flibustier'))).toBe(false);
    expect(state.pendingInterrupts?.some((o) => o.kind === 'HERITAGE')).toBe(false);
  });

  it('(6) un perso NON offensif qui meurt ne presente aucune offre HERITAGE', () => {
    const s = baseState();
    killByGold(s, 'p2'); // medecin (non offensif)
    const drained = advance(s);
    // Aucune offre HERITAGE en file ni en awaiting.
    expect(drained.pendingInterrupts?.some((o) => o.kind === 'HERITAGE')).toBe(false);
    const isHeritage = drained.awaiting?.type === 'PASSIVE'
      && (drained.awaiting as { offer: { kind: string } }).offer.kind === 'HERITAGE';
    expect(isHeritage).toBe(false);
  });

  it('(7) une resurrection (Ange Gardien) invalide et jette l offre HERITAGE', () => {
    const s = baseState();
    // p3 devient Ange Gardien solvable pour ressusciter le Flibustier mort.
    const ange = s.players.find((p) => p.id === 'p3')!;
    ange.character = 'ange_gardien';
    ange.gold = 6;
    killByGold(s, 'p0');
    // Apres onDeath : file = [ANGE_GARDIEN(p3), HERITAGE(p0)] (Heritage empile APRES l'Ange).
    const drained = advance(s);
    expect(drained.awaiting).toMatchObject({ type: 'PASSIVE', playerId: 'p3', offer: { kind: 'ANGE_GARDIEN' } });
    // L'Ange ressuscite p0 -> le mort redevient vivant -> l'offre HERITAGE est invalidee.
    const { state } = applyAction(drained, { type: 'ANGE_GARDIEN_REVIVE', playerId: 'p3', deadId: 'p0' });
    const revived = state.players.find((p) => p.id === 'p0')!;
    expect(revived.alive).toBe(true);
    // L'offre HERITAGE a ete drainee/jetee (offerValid false : le mort revit).
    const heritagePending = state.pendingInterrupts?.some((o) => o.kind === 'HERITAGE') ?? false;
    const heritageAwaiting = state.awaiting?.type === 'PASSIVE'
      && (state.awaiting as { offer: { kind: string } }).offer.kind === 'HERITAGE';
    expect(heritagePending).toBe(false);
    expect(heritageAwaiting).toBe(false);
    // Personne n'herite.
    expect(state.players.some((p) => p.inheritedCharacters?.includes('flibustier'))).toBe(false);
  });
});
