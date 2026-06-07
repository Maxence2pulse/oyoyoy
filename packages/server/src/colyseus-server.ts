// packages/server/src/colyseus-server.ts
//
// Point d'entrée optionnel : démarre un serveur Colyseus avec OyeRoom enregistrée.
//
// Usage manuel :
//   npx tsx packages/server/src/colyseus-server.ts
//   node --loader tsx packages/server/src/colyseus-server.ts
//
// Ce fichier n'est PAS importé par index.ts (évite la dépendance colyseus sur les
// consommateurs du cœur). Il est uniquement exécuté directement ou via un runner.

import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { OyeRoom } from './colyseus-room.js';

const PORT = Number(process.env['PORT'] ?? 2567);

/** Démarre le serveur Colyseus avec OyeRoom. */
async function main(): Promise<void> {
  const gameServer = new Server({
    transport: new WebSocketTransport(),
  });

  // filterBy(['code']) : les salles sont partitionnées par code de partie
  // (create génère un code ; join('oye', {code}) rejoint la salle de ce code).
  gameServer.define('oye', OyeRoom).filterBy(['code']);

  await gameServer.listen(PORT);
  console.log(`[OyeServer] En écoute sur le port ${PORT}`);
}

// Garde : n'exécuter main() que si ce fichier est le point d'entrée direct.
// En ESM, import.meta.url === Bun.main ou process.argv[1] selon l'environnement.
const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] !== undefined &&
  new URL(import.meta.url).pathname === process.argv[1];

if (isMain) {
  main().catch((err: unknown) => {
    console.error('[OyeServer] Erreur de démarrage :', err);
    process.exit(1);
  });
}

export { main };
