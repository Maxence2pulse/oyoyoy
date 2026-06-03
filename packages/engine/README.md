# @oye/engine

Moteur de règles déterministe (TypeScript pur, zéro dépendance runtime hors `@oye/content`).

## API
- `createGame(config)` — crée une partie (distribution factions/personnages).
- `advance(state)` — fait progresser la machine à phases jusqu'au prochain point d'attente / victoire.
- `applyAction(state, action)` — applique une action joueur (immutable).
- `enumerateLegalActions(state, playerId)` — coups légaux (IA + tests).
- `deriveWinner(players)` — condition de victoire.

## Périmètre actuel (Plan 3a : effets des 29 Cartes Île)
Setup, phases, vote vanilla, victoire (Plan 1) + les **12 capacités actives** de Navigation/Nuit :
Charmeur, Gouverneur, Flibustier, Médecin, Canonnière, Cuistot (jour) ; Voleuse, Oracle, Singe (nuit) ;
**Sorcière Vaudou, Sirène, Cache-Sang** (couplées au vote — Plan 2-suite).

**Plan 3a :** effets des 29 Cartes Île (gains/pertes immédiats, modificateurs de gain/perte sur le tour,
vote (coût, Répit, Kraken double Planche), structure de Navigation, restrictions de capacité,
redistribution des Cartes Personnage, révélations, sacrifice). Helper `changeGold` central avec catégories
GAIN/LOSS/NEUTRAL ; `islandMods` réinitialisé chaque tour.

**Restent (plans suivants) :** passifs — Cartographe, Navigateur et autres (Plan 3b) ;
Équipage Maudit & Héritage Maudit (Plan 3c).

Tests : `npm test -w @oye/engine`.
