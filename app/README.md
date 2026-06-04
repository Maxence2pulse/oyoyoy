# Oye, oye, oye ! — Application mobile (Expo)

Application React Native / Expo pour jouer à **Oye, oye, oye !** en présentiel.
Le téléphone sert de client ; le serveur Colyseus tourne sur une machine du réseau local.

---

## Lancer l'application

### 1. Démarrer le serveur Colyseus

Depuis la **racine du dépôt** :

```bash
npx tsx packages/server/src/colyseus-server.ts
```

Le serveur écoute sur le port **2567** par défaut.

### 2. Configurer l'URL du serveur

Dans `App.tsx`, modifier la constante `DEFAULT_SERVER_URL` :

- **Simulateur iOS/Android** (sur la même machine que le serveur) :
  ```ts
  const DEFAULT_SERVER_URL = 'ws://localhost:2567';
  ```

- **Téléphone physique** (sur le même réseau Wi-Fi) :
  ```ts
  const DEFAULT_SERVER_URL = 'ws://192.168.1.42:2567'; // remplacer par l'IP LAN de votre machine
  ```
  Pour connaître votre IP LAN : `ifconfig | grep 'inet '` (macOS/Linux) ou `ipconfig` (Windows).

### 3. Installer les dépendances (première fois)

```bash
cd app
npm install
```

### 4. Démarrer l'app Expo

```bash
cd app
npx expo start
```

Scannez le QR code avec l'app **Expo Go** sur votre téléphone, ou appuyez sur :
- `i` — ouvrir dans le simulateur iOS
- `a` — ouvrir dans l'émulateur Android
- `w` — ouvrir dans le navigateur (web)

---

## Vérification TypeScript (best-effort)

Le typecheck de l'app n'est **pas** intégré à la suite root (volontairement, pour ne
pas bloquer les 532+ tests verts du monorepo). Pour vérifier manuellement :

```bash
cd app
npx tsc --noEmit
```

> Si `expo/tsconfig.base` n'est pas résolu, c'est que `npm install` n'a pas encore
> été lancé dans `app/`. Installer les dépendances d'abord.

---

## Architecture

```
app/
├── App.tsx                # Composant racine (routing lobby ↔ partie)
├── app.json               # Config Expo (nom, icône, splash…)
├── babel.config.js        # Preset babel-preset-expo
├── metro.config.js        # Config Metro monorepo (watchFolders + nodeModulesPaths)
├── tsconfig.json          # Étend expo/tsconfig.base, strict: true
└── src/
    └── net/
        └── useGame.ts     # Hook : connexion Colyseus + store @oye/client-core
    └── screens/           # (Task 3) LobbyScreen, GameScreen
    └── components/        # (Task 3) Board, MyCard, ActionBar, VotePanel, DeadView…
```

### Dépendances clés

| Paquet | Rôle |
|---|---|
| `expo ~52` | Toolchain, SDK, bundler Metro |
| `react-native 0.76` | Primitives UI natives |
| `colyseus.js ^0.16` | Client WebSocket Colyseus (compatible serveur 0.17) |
| `@oye/client-core` | Protocole, store, sélecteurs FR (résolu via Metro monorepo) |

> **Note de compatibilité :** `colyseus.js` 0.16.x est compatible avec un serveur
> `@colyseus/core` 0.17.x. Le protocole WebSocket est rétro-compatible entre ces
> versions mineures.

---

## Isolation du monorepo

`app/` est **hors** du glob `"workspaces": ["packages/*"]` de la racine. Les
commandes `npm test` et `npm run typecheck` à la racine ne touchent pas `app/`.
La résolution de `@oye/client-core` et des autres paquets `@oye/*` passe par Metro
(voir `metro.config.js`).
