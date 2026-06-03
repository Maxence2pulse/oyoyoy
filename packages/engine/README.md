# @oye/engine

Moteur de règles déterministe (TypeScript pur, zéro dépendance runtime hors `@oye/content`).

## API
- `createGame(config)` — crée une partie (distribution factions/personnages).
- `advance(state)` — fait progresser la machine à phases jusqu'au prochain point d'attente / victoire.
- `applyAction(state, action)` — applique une action joueur (immutable).
- `enumerateLegalActions(state, playerId)` — coups légaux (IA + tests).
- `deriveWinner(players)` — condition de victoire.

## Périmètre actuel (Plan 2-suite : 12/12 capacités actives complètes)
Setup, phases, vote vanilla, victoire (Plan 1) + les **12 capacités actives** de Navigation/Nuit :
Charmeur, Gouverneur, Flibustier, Médecin, Canonnière, Cuistot (jour) ; Voleuse, Oracle, Singe (nuit) ;
**Sorcière Vaudou, Sirène, Cache-Sang** (couplées au vote — Plan 2-suite).

**Restent (Plan 3) :** passifs, Cartes Île, Équipage Maudit, Héritage Maudit.

Tests : `npm test -w @oye/engine`.
