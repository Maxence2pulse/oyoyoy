// src/net/useGame.ts
//
// Hook React : connexion Colyseus + store client, avec système de CODES de partie.
//
//   createRoom(name)        → client.create('oye', { code, name })  (génère un code)
//   joinRoom(code, name)    → client.join('oye', { code, name })    (rejoint ce code)
//   startGame(fillTo?)      → room.send('start', { fillTo })         (hôte)
//   leaveRoom()             → quitte la salle et réinitialise.
//
// Messages serveur : 'lobby' (salle d'attente) · 'view' (partie) · 'joined' · 'error'.

import { Client, type Room } from 'colyseus.js';
import { useCallback, useReducer, useRef, useState } from 'react';
import {
  applyServerMessage,
  initialClientState,
  type ClientState,
  type ClientMessage,
} from '@oye/client-core';

function reducer(state: ClientState, msg: Parameters<typeof applyServerMessage>[1]): ClientState {
  return applyServerMessage(state, msg);
}

/** Génère un code de partie court et lisible (4 lettres, sans I/O ambigus). */
function genCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return code;
}

/** Joueurs connectés dans la salle d'attente. */
export interface LobbyInfo {
  code: string;
  hostId: string;
  players: { id: string; name: string; avatar?: string }[];
}

export interface UseGameResult {
  state: ClientState;
  /** Salle d'attente courante (null hors lobby). */
  lobby: LobbyInfo | null;
  /** Avatars (selfies) keyés par id de joueur, conservés entre lobby et partie. */
  avatars: Record<string, string>;
  /** Id de session du joueur local (après 'joined'). */
  myId: string | null;
  /** Vrai si le joueur local est l'hôte. */
  isHost: boolean;
  /** Vrai pendant une tentative de connexion. */
  connecting: boolean;
  createRoom: (name: string, avatar?: string) => void;
  joinRoom: (code: string, name: string, avatar?: string) => void;
  startGame: (fillTo?: number) => void;
  leaveRoom: () => void;
  send: (msg: ClientMessage) => void;
}

export function useGame(serverUrl: string): UseGameResult {
  const [state, dispatch] = useReducer(reducer, initialClientState);
  const [lobby, setLobby] = useState<LobbyInfo | null>(null);
  const [avatars, setAvatars] = useState<Record<string, string>>({});
  const [myId, setMyId] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const clientRef = useRef<Client | null>(null);
  const roomRef = useRef<Room | null>(null);

  const wire = useCallback((room: Room): void => {
    room.onMessage('view', (view) => {
      dispatch({ type: 'view', view } as Parameters<typeof applyServerMessage>[1]);
    });
    room.onMessage('joined', (p: { id: string; isHost?: boolean }) => {
      setMyId(p.id);
      if (p.isHost !== undefined) setIsHost(p.isHost);
      dispatch({ type: 'joined', id: p.id });
    });
    room.onMessage('lobby', (p: LobbyInfo) => {
      setLobby(p);
      // Avatars connus dès le lobby (mis à jour à chaque arrivée).
      setAvatars((prev) => {
        const next = { ...prev };
        for (const pl of p.players) if (pl.avatar) next[pl.id] = pl.avatar;
        return next;
      });
      // L'hôte peut changer (départ de l'hôte) : on recalcule.
      setMyId((id) => { if (id) setIsHost(p.hostId === id); return id; });
    });
    room.onMessage('avatars', (p: Record<string, string>) => {
      setAvatars((prev) => ({ ...prev, ...p }));
    });
    room.onMessage('error', (p: { message: string }) => {
      dispatch({ type: 'error', message: p.message });
    });
    room.onLeave(() => {
      roomRef.current = null;
      setLobby(null);
    });
  }, []);

  const connect = useCallback(
    async (create: boolean, code: string, name: string, avatar?: string): Promise<void> => {
      setConnecting(true);
      dispatch({ type: 'error', message: '' }); // efface une éventuelle erreur précédente
      try {
        const client = clientRef.current ?? new Client(serverUrl);
        clientRef.current = client;
        const opts = { code, name, ...(avatar ? { avatar } : {}) };
        const room = create
          ? await client.create<Record<string, unknown>>('oye', opts)
          : await client.join<Record<string, unknown>>('oye', opts);
        roomRef.current = room;
        wire(room);
      } catch (err) {
        const fallback = create ? 'Impossible de créer la partie.' : 'Code invalide ou partie introuvable.';
        dispatch({ type: 'error', message: err instanceof Error ? err.message || fallback : fallback });
      } finally {
        setConnecting(false);
      }
    },
    [serverUrl, wire],
  );

  const createRoom = useCallback((name: string, avatar?: string): void => { void connect(true, genCode(), name, avatar); }, [connect]);
  const joinRoom = useCallback((code: string, name: string, avatar?: string): void => { void connect(false, code.trim().toUpperCase(), name, avatar); }, [connect]);

  const startGame = useCallback((fillTo?: number): void => {
    roomRef.current?.send('start', fillTo !== undefined ? { fillTo } : {});
  }, []);

  const leaveRoom = useCallback((): void => {
    roomRef.current?.leave();
    roomRef.current = null;
    setLobby(null);
    setAvatars({});
    setMyId(null);
    setIsHost(false);
    dispatch({ type: 'reset' } as Parameters<typeof applyServerMessage>[1]);
  }, []);

  const send = useCallback((msg: ClientMessage): void => {
    const room = roomRef.current;
    if (!room) return;
    if (msg.type === 'action') room.send('action', msg.action);
    else if (msg.type === 'start') room.send('start', { seed: msg.seed, fillTo: msg.fillTo });
    else if (msg.type === 'skipThink') room.send('skipThink', {});
  }, []);

  return { state, lobby, avatars, myId, isHost, connecting, createRoom, joinRoom, startGame, leaveRoom, send };
}
