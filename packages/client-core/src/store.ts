// Store pur du client : un reducteur immuable qui applique les messages serveur
// a l'etat local. Aucune logique de jeu ici (le serveur fait foi) ; on ne fait
// que ranger la derniere vue redacted, l'identite du joueur et l'erreur.
import type { PlayerView } from '@oye/server';
import type { ServerMessage } from './protocol.js';

/** Statut de connexion / de session du client. */
export type ConnStatus = 'CONNECTING' | 'IN_LOBBY' | 'IN_GAME' | 'ERROR';

/** Etat local du client. */
export interface ClientState {
  status: ConnStatus;
  /** Mon id de joueur (recu via `joined`), ou null tant qu'inconnu. */
  myId: string | null;
  /** Derniere vue redacted recue, ou null tant qu'aucune partie. */
  view: PlayerView | null;
  /** Derniere erreur serveur, ou null. */
  lastError: string | null;
}

/** Etat initial : on attend la connexion. */
export const initialClientState: ClientState = {
  status: 'CONNECTING',
  myId: null,
  view: null,
  lastError: null,
};

/**
 * Reducteur PUR et IMMUABLE : produit un nouvel etat sans muter l'entree.
 *
 *  - `joined` : pose `myId`. Le statut passe a `IN_LOBBY` tant qu'aucune vue
 *    n'est arrivee ; si une vue existe deja (rejoin en cours de partie), on
 *    conserve le statut courant. Efface l'erreur.
 *  - `view`   : pose la vue et passe en `IN_GAME` (une vue = la partie tourne,
 *    y compris l'ecran de fin ou `winner` est non-null). Efface l'erreur.
 *  - `error`  : pose `lastError` SANS toucher a la vue ni au statut (l'erreur
 *    peut etre transitoire, ex. action illegale, sans interrompre la partie).
 */
export function applyServerMessage(state: ClientState, msg: ServerMessage): ClientState {
  switch (msg.type) {
    case 'joined':
      return {
        ...state,
        myId: msg.id,
        status: state.view ? state.status : 'IN_LOBBY',
        lastError: null,
      };
    case 'view':
      return { ...state, view: msg.view, status: 'IN_GAME', lastError: null };
    case 'error':
      return { ...state, lastError: msg.message };
    case 'reset':
      return initialClientState;
  }
}
