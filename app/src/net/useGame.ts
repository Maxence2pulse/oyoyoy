// src/net/useGame.ts
//
// Hook React qui encapsule la connexion Colyseus et le store client.
//
// Cycle de vie :
//   - Montage : `new Client(serverUrl)` puis `joinOrCreate('oye', { name })`.
//   - Messages : `view` / `joined` / `error` → dispatch vers `applyServerMessage`.
//   - Démontage : quitte la salle proprement (`room.leave()`).
//
// Retourne `{ state, send, connected }`.

import { Client, type Room } from 'colyseus.js';
import { useEffect, useReducer, useRef, useState } from 'react';
import {
  applyServerMessage,
  initialClientState,
  type ClientState,
  type ClientMessage,
} from '@oye/client-core';

// ---------------------------------------------------------------------------
// Réducteur
// ---------------------------------------------------------------------------

/** Wraps applyServerMessage pour useReducer (même signature). */
function reducer(state: ClientState, msg: Parameters<typeof applyServerMessage>[1]): ClientState {
  return applyServerMessage(state, msg);
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export interface UseGameResult {
  /** Dernier état client (statut, vue, id, erreur). */
  state: ClientState;
  /** Envoie un message au serveur Colyseus. */
  send: (msg: ClientMessage) => void;
  /** Vrai dès que la salle Colyseus est jointe avec succès. */
  connected: boolean;
}

/**
 * Se connecte au serveur Colyseus et gère l'état de la partie.
 *
 * @param serverUrl  URL WebSocket du serveur, ex. `'ws://192.168.1.42:2567'`.
 * @param name       Pseudo du joueur affiché dans la partie.
 */
export function useGame(serverUrl: string, name: string): UseGameResult {
  const [state, dispatch] = useReducer(reducer, initialClientState);
  const [connected, setConnected] = useState(false);

  // Référence stable vers la salle pour pouvoir l'utiliser dans `send`
  // sans re-créer la closure à chaque render.
  const roomRef = useRef<Room | null>(null);

  useEffect(() => {
    let cancelled = false;

    // Connexion au serveur et join de la salle 'oye'.
    const client = new Client(serverUrl);

    async function connect(): Promise<void> {
      try {
        const room = await client.joinOrCreate<Record<string, unknown>>('oye', { name });

        if (cancelled) {
          // Composant démonté entre temps : quitter immédiatement.
          room.leave();
          return;
        }

        roomRef.current = room;
        setConnected(true);

        // Câblage des messages serveur → réducteur.
        room.onMessage('view', (view) => {
          dispatch({ type: 'view', view } as Parameters<typeof applyServerMessage>[1]);
        });

        room.onMessage('joined', (payload: { id: string }) => {
          dispatch({ type: 'joined', id: payload.id });
        });

        room.onMessage('error', (payload: { message: string }) => {
          dispatch({ type: 'error', message: payload.message });
        });

        // Gestion de la déconnexion inattendue.
        room.onLeave(() => {
          if (!cancelled) {
            setConnected(false);
            roomRef.current = null;
            dispatch({ type: 'error', message: 'Déconnecté du serveur.' });
          }
        });
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : 'Impossible de rejoindre la salle.';
          dispatch({ type: 'error', message });
        }
      }
    }

    void connect();

    // Nettoyage au démontage du composant.
    return () => {
      cancelled = true;
      const room = roomRef.current;
      if (room) {
        roomRef.current = null;
        setConnected(false);
        room.leave();
      }
    };
  // On ne veut pas reconnecter si serverUrl/name changent en cours de route —
  // l'app doit être remontée pour changer de serveur ou de pseudo.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Envoie un message au serveur.
   *   - `{ type: 'action', action }` → `room.send('action', action)`
   *   - `{ type: 'start', seed?, fillTo? }` → `room.send('start', { seed, fillTo })`
   */
  const send = (msg: ClientMessage): void => {
    const room = roomRef.current;
    if (!room) {
      // Pas encore connecté ou déjà déconnecté — ignorer silencieusement.
      return;
    }
    if (msg.type === 'action') {
      room.send('action', msg.action);
    } else if (msg.type === 'start') {
      room.send('start', { seed: msg.seed, fillTo: msg.fillTo });
    }
  };

  return { state, send, connected };
}
