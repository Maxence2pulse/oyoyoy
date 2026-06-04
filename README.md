# Oye, oye, oye !

Application mobile du jeu de société de déduction sociale **« Oye, oye, oye ! »** — un jeu de ruse, de trahison… et de plongeon forcé.

L'application remplace le matériel physique **et** le Maître du Jeu : les joueurs sont réunis autour d'une table, chacun avec son téléphone, et l'app orchestre toute la partie (distribution secrète des rôles, phases, actions de nuit, votes, conditions de victoire). Un serveur autoritaire ne transmet à chaque appareil que ce que son joueur a le droit de voir.

## Monorepo

Géré en **workspaces npm** (TypeScript, Vitest).

| Paquet | Rôle | État |
|---|---|---|
| `packages/content` | Données figées du jeu (factions, 26 personnages, 29 Cartes Île, répartitions). Données pures, sans logique. | ✅ |
| `packages/engine` | Moteur de règles **déterministe et pur** : création de partie, phases (Découverte/Navigation/Nuit/Planche), **toutes** les capacités (12 actives + 14 passives), effets des 29 Cartes Île, Équipage Maudit, Héritage Maudit, conditions de victoire. API : `createGame`, `advance`, `applyAction`, `enumerateLegalActions`. Testé en TDD. | ✅ **Livret complet** |
| `packages/ai` | Bots : `Policy` (choix d'une action légale), `RandomPolicy` (déterministe), `HeuristicPolicy` (règles, n'utilise que l'info légitimement connue — garde anti-triche), et `playGame` (auto-jeu). Permet de jouer à <7 humains et de tester sans 7 téléphones. | ✅ |

**État du projet :** le **back-end logique est complet** (moteur de règles + bots), **345 tests** verts. À venir (voir `docs/superpowers/plans/`) : serveur **Colyseus** autoritaire + vues par joueur (anti-triche), puis client **Expo/React Native**.

> Quelques points de règles ambigus ont reçu des **défauts raisonnables annotés** dans le code et la mémoire projet ; ils seront tranchés en fin de projet avec le créateur du jeu.

## Démarrage

```bash
npm install      # installe les workspaces
npm test         # lance toute la suite de tests (content + engine + ai)
npm run typecheck
```

## Documentation

- **Spec du cœur du jeu** : `docs/superpowers/specs/2026-06-03-oye-oye-oye-coeur-du-jeu-design.md`
- **Plans d'implémentation** : `docs/superpowers/plans/` (plans 1 → 4 réalisés)
- **Règles & assets sources** : `data/` — ressources **locales** (livret `.pages`/`.pdf`, cartes, illustrations, ~5 Go) ; non versionnées (cf. `.gitignore`).
- **Assets de l'app** : `assets/` (icônes/splash pour le futur client Expo).
