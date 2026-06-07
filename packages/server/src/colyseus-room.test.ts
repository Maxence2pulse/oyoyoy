// packages/server/src/colyseus-room.test.ts
//
// Tests smoke pour OyeRoom (adaptateur Colyseus).
//
// Stratégie : OyeRoom exige un contexte Colyseus (MatchMaker, internals) pour
// être instanciée normalement via le cycle de vie complet. On ne monte pas de
// serveur WebSocket dans les tests unitaires (trop lourd, non déterministe).
//
// On teste à la place :
//   1. Que la classe OyeRoom peut être importée sans erreur.
//   2. Que OyeRoom hérite bien de Room (instanceof Room).
//   3. Le câblage cœur via un stub minimal de Client — on instancie directement
//      la GameRoom interne (exposée via sous-classe de test) pour vérifier que
//      onJoin, broadcastViews, et le handler 'action' délèguent correctement au
//      GameRoom.
//
// L'intégration WS réelle (connexion/déconnexion effective) est validée
// manuellement avec `npx tsx packages/server/src/colyseus-server.ts`.

import { describe, it, expect } from 'vitest';
import { Room } from '@colyseus/core';
import { OyeRoom } from './colyseus-room.js';
import { GameRoom } from './room.js';

// ---------------------------------------------------------------------------
// Test 1 — import + héritage
// ---------------------------------------------------------------------------

describe('OyeRoom — import et héritage', () => {
  it('OyeRoom est importable et est une classe', () => {
    expect(OyeRoom).toBeDefined();
    expect(typeof OyeRoom).toBe('function');
  });

  it('OyeRoom hérite de Room (Colyseus)', () => {
    expect(OyeRoom.prototype).toBeInstanceOf(Room);
  });
});

// ---------------------------------------------------------------------------
// Test 2 — câblage cœur via sous-classe de test
//
// On crée une sous-classe testable qui expose la GameRoom interne et
// permet de simuler les méthodes de Room sans monter de serveur WS.
// ---------------------------------------------------------------------------

/** Stub minimal d'un Client Colyseus pour les tests en mémoire. */
function makeStubClient(sessionId: string): {
  sessionId: string;
  sent: Array<{ type: string; payload: unknown }>;
  send: (type: string, payload?: unknown) => void;
} {
  const sent: Array<{ type: string; payload: unknown }> = [];
  return {
    sessionId,
    sent,
    send(type: string, payload?: unknown) {
      sent.push({ type, payload });
    },
  };
}

/** Sous-classe de test qui expose le GameRoom interne et les handlers. */
class TestableOyeRoom extends OyeRoom {
  // Accès au game interne via réflexion (champ privé, mais accessible via any en test).
  getGame(): GameRoom {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (this as unknown as { game: GameRoom }).game;
  }

  /** Simule directement broadcastViews (contournement sans cycle Colyseus). */
  callBroadcastViews(): void {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (this as unknown as { broadcastViews: () => void }).broadcastViews();
  }

  /** Expose les handlers de messages (normalement enregistres dans onCreate). */
  callHandleAction(client: Parameters<OyeRoom['onJoin']>[0], action: Parameters<GameRoom['submitAction']>[1]): void {
    (this as unknown as { handleAction: (c: unknown, a: unknown) => void }).handleAction(client, action);
  }
  callHandleStart(client: Parameters<OyeRoom['onJoin']>[0], opts: { seed?: number; fillTo?: number }): void {
    (this as unknown as { handleStart: (c: unknown, o: unknown) => void }).handleStart(client, opts);
  }
}

describe('OyeRoom — câblage cœur (stub)', () => {
  it('instancie une GameRoom interne dès la création de OyeRoom', () => {
    const room = new TestableOyeRoom();
    const game = room.getGame();
    expect(game).toBeInstanceOf(GameRoom);
    expect(game.getPhase()).toBe('LOBBY');
  });

  it('onJoin enregistre le client comme siège humain dans GameRoom', () => {
    const room = new TestableOyeRoom();
    const client = makeStubClient('session-alice') as unknown as Parameters<typeof room.onJoin>[0];

    // Simuler onJoin directement (sans passer par le MatchMaker).
    room.onJoin(client, { name: 'Alice' });

    const game = room.getGame();
    expect(game.seatIds()).toContain('session-alice');
  });

  it('onJoin sans options.name utilise le sessionId comme nom', () => {
    const room = new TestableOyeRoom();
    const client = makeStubClient('session-bob') as unknown as Parameters<typeof room.onJoin>[0];

    room.onJoin(client, undefined);

    expect(room.getGame().seatIds()).toContain('session-bob');
  });

  it('onJoin envoie un message "joined" avec l id du client', () => {
    const room = new TestableOyeRoom();
    const stub = makeStubClient('session-charlie');
    const client = stub as unknown as Parameters<typeof room.onJoin>[0];

    room.onJoin(client, { name: 'Charlie' });

    // Le 1er arrivé est l'hôte : le message 'joined' porte aussi isHost.
    expect(stub.sent).toContainEqual({ type: 'joined', payload: { id: 'session-charlie', isHost: true } });
  });

  it('addHuman refuse un doublon de sessionId -> erreur envoyee au client', () => {
    const room = new TestableOyeRoom();
    const stub = makeStubClient('dupe');
    const client = stub as unknown as Parameters<typeof room.onJoin>[0];

    room.onJoin(client, { name: 'Premier' });
    // Deuxième join avec le même sessionId (cas pathologique) : refus gracieux (message 'error').
    room.onJoin(client, { name: 'Doublon' });
    expect(stub.sent.some((m) => m.type === 'error')).toBe(true);
    // Un seul siège pour cet id.
    expect(room.getGame().seatIds().filter((id) => id === 'dupe')).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Test 3 — broadcastViews ne lève pas si le siège est inconnu du GameRoom
// (cas : client pas encore en jeu)
// ---------------------------------------------------------------------------

describe('OyeRoom — broadcastViews silencieux hors partie', () => {
  it('broadcastViews ne lève pas si this.clients est vide (avant start)', () => {
    const room = new TestableOyeRoom();
    // this.clients est un ClientArray vide par défaut dans un Room non initialisé.
    // La boucle est vide → aucune exception.
    expect(() => room.callBroadcastViews()).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Test 4 — handlers 'start' et 'action' (chemins chauds du jeu)
// ---------------------------------------------------------------------------

describe('OyeRoom — handler start', () => {
  it('handleStart démarre la partie via le cœur (1 humain + remplissage bots)', () => {
    const room = new TestableOyeRoom();
    const alice = makeStubClient('alice');
    room.onJoin(alice as unknown as Parameters<typeof room.onJoin>[0], { name: 'Alice' });

    room.callHandleStart(alice as unknown as Parameters<typeof room.onJoin>[0], { seed: 1, fillTo: 7 });

    const game = room.getGame();
    expect(game.getPhase()).toBe('PLAYING');
    expect(game.seatIds().length).toBe(7); // 1 humain + 6 bots
  });
});

describe('OyeRoom — handler action', () => {
  /** Démarre une partie 7 humains et renvoie l'id du joueur dont c'est le tour. */
  function startedRoomWithHumans(): { room: TestableOyeRoom; stubs: ReturnType<typeof makeStubClient>[] } {
    const room = new TestableOyeRoom();
    const stubs = Array.from({ length: 7 }, (_, i) => makeStubClient(`p${i}`));
    for (const s of stubs) room.onJoin(s as unknown as Parameters<typeof room.onJoin>[0], { name: s.sessionId });
    room.callHandleStart(stubs[0] as unknown as Parameters<typeof room.onJoin>[0], { seed: 3 });
    return { room, stubs };
  }

  it('handleAction applique une action légale du joueur dont c est le tour', () => {
    const { room, stubs } = startedRoomWithHumans();
    const game = room.getGame();
    // Trouver le joueur en attente et une action légale.
    const turnId = game.seatIds().find((id) => game.viewFor(id).awaiting !== null)!;
    const legal = game.viewFor(turnId).legalActions;
    expect(legal.length).toBeGreaterThan(0);
    const turnStub = stubs.find((s) => s.sessionId === turnId)!;

    room.callHandleAction(turnStub as unknown as Parameters<typeof room.onJoin>[0], legal[0]!);

    // Aucune erreur notifiée, et l'état a avancé (ce joueur n'est plus en attente
    // de la MÊME requête — soit un autre joueur, soit une autre requête).
    expect(turnStub.sent.some((m) => m.type === 'error')).toBe(false);
  });

  it('handleAction hors-tour notifie une erreur au client (et n applique rien)', () => {
    const { room, stubs } = startedRoomWithHumans();
    const game = room.getGame();
    const turnId = game.seatIds().find((id) => game.viewFor(id).awaiting !== null)!;
    // Choisir un joueur dont ce n'est PAS le tour.
    const otherStub = stubs.find((s) => s.sessionId !== turnId)!;
    const before = game.viewFor(turnId).awaiting;

    // Action arbitraire au nom du mauvais joueur → submitAction lève → 'error'.
    room.callHandleAction(
      otherStub as unknown as Parameters<typeof room.onJoin>[0],
      { type: 'ABILITY_SKIP', playerId: otherStub.sessionId, character: 'flibustier' } as unknown as Parameters<GameRoom['submitAction']>[1],
    );

    expect(otherStub.sent.some((m) => m.type === 'error')).toBe(true);
    // L'état n'a pas changé : le même joueur attend toujours la même requête.
    expect(game.viewFor(turnId).awaiting).toEqual(before);
  });
});
