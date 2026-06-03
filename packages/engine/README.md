# @oye/engine

Moteur de règles déterministe (TypeScript pur, zéro dépendance runtime hors `@oye/content`).

## API
- `createGame(config)` — crée une partie (distribution factions/personnages).
- `advance(state)` — fait progresser la machine à phases jusqu'au prochain point d'attente / victoire.
- `applyAction(state, action)` — applique une action joueur (immutable).
- `enumerateLegalActions(state, playerId)` — coups légaux (IA + tests).
- `deriveWinner(players)` — condition de victoire.

## Périmètre actuel (Plan 2 : capacités actives)
Setup, phases, vote vanilla, victoire (Plan 1) + capacités actives de Navigation/Nuit (9/12) :
Charmeur, Gouverneur, Flibustier, Médecin, Canonnière, Cuistot (jour) ; Voleuse, Oracle, Singe (nuit).

**Restent (Plan 2-suite) :** Sorcière, Sirène, Cache-Sang (couplées au vote).
**Plan 3 :** passifs, effets des Cartes Île, Équipage Maudit.

Tests : `npm test -w @oye/engine`.
