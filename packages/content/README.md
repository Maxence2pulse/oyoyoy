# @oye/content

Données statiques du jeu *Oye, oye, oye !* (figées d'après le livret) :
- `factions.ts` — factions + tableau de répartition 7→26 joueurs.
- `characters.ts` — 26 personnages, ordres d'appel jour/nuit, distribution par effectif.
- `islands.ts` — 29 effets de Cartes Île (métadonnées ; effets implémentés dans `@oye/engine`).

Aucune dépendance runtime. Importé par `@oye/engine` et (plus tard) le client.
