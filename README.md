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
| `packages/server` | Serveur **autoritaire** : `playerView`/`redactEvent` (redaction anti-triche — chaque joueur ne voit que ce qu'il a le droit de voir), `GameRoom` (sièges humains/bots, validation d'action, auto-jeu des bots), et l'adaptateur Colyseus `OyeRoom` (transport WebSocket). | ✅ |
| `packages/client-core` | Cœur client pur et testé : protocole de messages, *store* d'état, sélecteurs + **libellés français** des actions (`PlayerView → UI`). Sans dépendance React Native. | ✅ |
| `app/` | Client mobile **Expo / React Native** : se connecte au serveur Colyseus, affiche la vue du joueur (plateau, sa carte privée, prompt + actions, vote, vue des morts) et envoie ses actions. *(Hors workspaces ; lancé avec `npx expo start`.)* | ✅ |

**État du projet :** **jouable de bout en bout.** Tout le pipeline est en place — moteur de règles complet, bots, serveur autoritaire anti-triche, et client mobile. **532 tests** verts (cœur logique + serveur + cœur client) ; l'UI Expo se vérifie sur appareil.

## Lancer une partie

```bash
# 1) Démarrer le serveur Colyseus (depuis la racine)
npx tsx packages/server/src/colyseus-server.ts        # écoute sur :2567

# 2) Régler l'URL serveur pour ton téléphone dans app/App.tsx
#    (DEFAULT_SERVER_URL = 'ws://<IP-LAN-de-ta-machine>:2567')

# 3) Lancer le client mobile
cd app && npm install && npx expo start               # puis scanner le QR code
```

> Quelques points de règles ambigus ont reçu des **défauts raisonnables annotés** dans le code et la mémoire projet ; ils seront tranchés en fin de projet avec le créateur du jeu.

## Démarrage

```bash
npm install      # installe les workspaces
npm test         # lance toute la suite de tests (content + engine + ai)
npm run typecheck
```

## Documentation

- **Spec du cœur du jeu** : `docs/superpowers/specs/2026-06-03-oye-oye-oye-coeur-du-jeu-design.md`
- **Plans d'implémentation** : `docs/superpowers/plans/` (plans 1 → 6 réalisés)
- **Règles & assets sources** : `data/` — ressources **locales** (livret `.pages`/`.pdf`, cartes, illustrations, ~5 Go) ; non versionnées (cf. `.gitignore`).
- **Assets de l'app** : `assets/` (icônes/splash pour le futur client Expo).
