# Oye, oye, oye !

Application mobile du jeu de société de déduction sociale **« Oye, oye, oye ! »** — un jeu de ruse, de trahison… et de plongeon forcé.

L'application remplace le matériel physique **et** le Maître du Jeu : les joueurs sont réunis autour d'une table, chacun avec son téléphone, et l'app orchestre toute la partie (distribution secrète des rôles, phases, actions de nuit, votes, conditions de victoire). Un serveur autoritaire ne transmet à chaque appareil que ce que son joueur a le droit de voir.

## Monorepo

Géré en **workspaces npm** (TypeScript, Vitest).

| Paquet | Rôle |
|---|---|
| `packages/content` | Données figées du jeu (factions, 26 personnages, 29 Cartes Île, répartitions). Données pures, sans logique. |
| `packages/engine` | Moteur de règles déterministe et pur (création de partie, phases, vote, victoire). Testé en TDD. |

À venir (voir `docs/superpowers/plans/`) : capacités des personnages, Cartes Île, Équipage Maudit, bots (IA), serveur Colyseus, client Expo/React Native.

## Démarrage

```bash
npm install      # installe les workspaces
npm test         # lance toute la suite de tests
npm run typecheck
```

## Documentation

- **Spec du cœur du jeu** : `docs/superpowers/specs/2026-06-03-oye-oye-oye-coeur-du-jeu-design.md`
- **Plans d'implémentation** : `docs/superpowers/plans/`
- **Règles & assets sources** : `data/` (livret `.pages`/`.pdf`, cartes, illustrations)
