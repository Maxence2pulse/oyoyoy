// Point d'entree du coeur client : protocole, store, libelles et selecteurs.

// Protocole de messages.
export type { ServerMessage, ClientMessage } from './protocol.js';
export { SERVER_MESSAGE_TYPES, CLIENT_MESSAGE_TYPES } from './protocol.js';

// Store (reducteur pur).
export type { ConnStatus, ClientState } from './store.js';
export { initialClientState, applyServerMessage } from './store.js';

// Libelles FR.
export {
  characterName,
  factionName,
  islandName,
  nameOf,
  actionLabel,
  eventText,
} from './labels.js';

// Selecteurs UI.
export type { SeatVM, ActionOption, ActionGroup } from './selectors.js';
export {
  isMyTurn,
  promptText,
  seats,
  deadList,
  actionButtons,
  actionGroups,
  actionVerb,
  actionTarget,
  votePanel,
} from './selectors.js';
