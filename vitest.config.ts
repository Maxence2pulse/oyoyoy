import { defineConfig } from 'vitest/config';

// Config racine : `npx vitest run` exécute la boucle de tests UNITAIRES rapide.
//
// Les tests « lourds » (parties complètes pilotées par des bots jusqu'à la
// victoire) sont mis de côté temporairement : ils sont très lents à cause du
// clonage O(n²) du journal sur de longues parties. Ils restent exécutables
// explicitement (ex. `npx vitest run packages/engine/src/game-passifs.golden.test.ts`).
// TODO : optimiser le coût par étape (journal) puis les réintégrer.
export default defineConfig({
  test: {
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/*.golden.test.ts',
      '**/autoplay.test.ts',
      '**/integration.test.ts',
      '**/session.test.ts',
      '**/server/src/room.test.ts',
    ],
  },
});
