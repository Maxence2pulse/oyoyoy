import { describe, it, expect } from 'vitest';
import type { PlayerView } from '@oye/server';
import { applyServerMessage, initialClientState, type ClientState } from './store.js';

// Vue minimale pour les tests (les selecteurs sont testes ailleurs).
function fakeView(overrides: Partial<PlayerView> = {}): PlayerView {
  return {
    me: 'p1',
    phase: 'NAVIGATION',
    round: 1,
    currentIsland: null,
    captainId: null,
    activeId: null,
    myFaction: 'PIRATE',
    myCharacter: 'flibustier',
    myInheritedCharacters: [],
    players: [],
    vote: null,
    winner: null,
    awaiting: null,
    legalActions: [],
    log: [],
    ...overrides,
  };
}

describe('applyServerMessage', () => {
  it('joined pose myId et passe en IN_LOBBY (aucune vue encore)', () => {
    const next = applyServerMessage(initialClientState, { type: 'joined', id: 'p1' });
    expect(next.myId).toBe('p1');
    expect(next.status).toBe('IN_LOBBY');
    expect(next.lastError).toBeNull();
  });

  it('joined conserve le statut si une vue existe deja (rejoin en partie)', () => {
    const inGame: ClientState = { status: 'IN_GAME', myId: null, view: fakeView(), lastError: null };
    const next = applyServerMessage(inGame, { type: 'joined', id: 'p1' });
    expect(next.myId).toBe('p1');
    expect(next.status).toBe('IN_GAME');
  });

  it('view pose la vue et passe en IN_GAME', () => {
    const view = fakeView({ round: 3 });
    const next = applyServerMessage(initialClientState, { type: 'view', view });
    expect(next.view).toBe(view);
    expect(next.status).toBe('IN_GAME');
    expect(next.lastError).toBeNull();
  });

  it('error pose lastError sans ecraser la vue ni le statut', () => {
    const inGame: ClientState = { status: 'IN_GAME', myId: 'p1', view: fakeView(), lastError: null };
    const next = applyServerMessage(inGame, { type: 'error', message: 'Action illegale' });
    expect(next.lastError).toBe('Action illegale');
    expect(next.view).toBe(inGame.view);
    expect(next.status).toBe('IN_GAME');
  });

  it('view efface une erreur precedente', () => {
    const errored: ClientState = { status: 'IN_GAME', myId: 'p1', view: null, lastError: 'oops' };
    const next = applyServerMessage(errored, { type: 'view', view: fakeView() });
    expect(next.lastError).toBeNull();
  });

  it('ne mute pas l etat d entree (immutabilite)', () => {
    const before: ClientState = { ...initialClientState };
    const snapshot = JSON.stringify(before);
    applyServerMessage(before, { type: 'joined', id: 'p1' });
    applyServerMessage(before, { type: 'view', view: fakeView() });
    applyServerMessage(before, { type: 'error', message: 'x' });
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});
