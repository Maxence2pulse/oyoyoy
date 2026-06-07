// Protocole des messages echanges entre le client et le serveur Colyseus
// (`OyeRoom`). Aligne sur l'adaptateur serveur : le serveur envoie `view` /
// `joined` / `error` et recoit `action` / `start`.
//
// IMPORTANT : `PlayerView` et `Action` sont importes en TYPE-ONLY (effaces au
// build) : `client-core` n'a AUCUNE dependance runtime sur `@oye/server` ni
// `@oye/engine`.
import type { PlayerView } from '@oye/server';
import type { Action } from '@oye/engine';

/** Messages serveur -> client. */
export type ServerMessage =
  | { type: 'view'; view: PlayerView }
  | { type: 'joined'; id: string }
  | { type: 'error'; message: string }
  /** Réinitialise l'état local (quitter une salle / retour à l'accueil). */
  | { type: 'reset' };

/** Messages client -> serveur. */
export type ClientMessage =
  | { type: 'action'; action: Action }
  | { type: 'start'; seed?: number; fillTo?: number }
  /** Outil de test (caché) : court-circuite le temps de réflexion du bot courant. */
  | { type: 'skipThink' };

/** Types de messages serveur (constantes, utiles au cablage colyseus). */
export const SERVER_MESSAGE_TYPES = ['view', 'joined', 'error'] as const;

/** Types de messages client (constantes, utiles au cablage colyseus). */
export const CLIENT_MESSAGE_TYPES = ['action', 'start', 'skipThink'] as const;
