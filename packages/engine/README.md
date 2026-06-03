# @oye/engine

Moteur de règles déterministe (TypeScript pur, zéro dépendance runtime hors `@oye/content`).

## API
- `createGame(config)` — crée une partie (distribution factions/personnages).
- `advance(state)` — fait progresser la machine à phases jusqu'au prochain point d'attente / victoire.
- `applyAction(state, action)` — applique une action joueur (immutable).
- `enumerateLegalActions(state, playerId)` — coups légaux (IA + tests).
- `deriveWinner(players)` — condition de victoire.

## Périmètre actuel (Plan 1)
Setup, phases, vote vanilla, victoire. **Les capacités des personnages et les effets des Cartes Île arrivent aux Plans 2 et 3.**

Tests : `npm test -w @oye/engine`.
