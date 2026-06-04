# Plan 6 — Client Expo / React Native

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Livrer le **client mobile** : (a) un **cœur client pur et testé** (`packages/client-core` : protocole de messages typé, *store*/réducteur des messages serveur, sélecteurs purs `PlayerView → UI` avec **libellés français des actions**), puis (b) une **app Expo/React Native complète** (`app/`) qui se connecte au serveur Colyseus, affiche la vue redacted du joueur et envoie ses actions. App jouable de bout en bout sur téléphone après ce plan.

**Architecture :** On isole le **testable** du **non-testable-ici**.
- `packages/client-core` — TS pur, **sans dépendance React Native**, testé en Vitest (intégré à la suite verte). Contient : les types de **protocole** (`ServerMessage` = `view`/`joined`/`error` ; `ClientMessage` = `action`/`start`), un `GameStore` (réducteur pur : applique les messages serveur → `{status, view, myId, error}`), et des **sélecteurs** purs transformant la `PlayerView` (importée en `import type` depuis `@oye/server`) en descripteurs d'UI (libellé FR de chaque `Action`, texte du prompt, disposition des sièges, panneau de vote, vue des morts/Équipage).
- `app/` — app **Expo** (hors workspaces `packages/*`, scripts Expo, son propre tsconfig JSX). Couche **mince** : un hook `useGame` (client `colyseus.js` + `GameStore`), des écrans (Lobby, Partie) et composants (plateau, ma carte, boutons d'action, vote, vue des morts) qui consomment `@oye/client-core`. **Best-effort** : code écrit et typé, mais le rendu se vérifie sur appareil (`npx expo start`) — non exécutable dans cet environnement.

**Tech Stack :** TypeScript 5 strict. `packages/client-core` : Vitest, ESM, monorepo (comme les autres paquets). `app/` : Expo SDK + React Native + `colyseus.js` (client compatible serveur colyseus 0.17) + `@oye/client-core`. Base : branche `feat/plan-6-client-expo` (sur `main`). **425 tests verts** au départ ; le cœur client ajoute des tests à la suite ; l'app n'est PAS dans la suite root (isolée).

**Décisions de design (défauts annotés — UI/UX, à affiner avec le créateur + sur appareil ; #40–42) :**
- **#40 Emplacement & isolation de l'app** : `app/` **hors** du glob `packages/*` (pas de `test`/`typecheck` lancés par les commandes root → la suite verte reste intacte). L'app résout `@oye/*` via la config Metro monorepo (`watchFolders` + `nodeModulesPaths`). Typecheck de l'app manuel : `cd app && npx tsc --noEmit`.
- **#41 Périmètre UI MVP** : Lobby (saisir un nom, rejoindre, démarrer avec remplissage bots), écran de Partie (plateau public, ma Carte Faction/Personnage privée, mon or, île courante, phase/tour, prompt + boutons d'action légale, vote, vue « mort/Équipage »). Pas d'animations/sons/illustrations fines ce plan — fonctionnel d'abord (les illustrations de `data/` viendront).
- **#42 Libellés** : tous en **français**, dérivés du type d'`Action` par les sélecteurs `@oye/client-core` (source unique, testée). Cibles affichées par nom de joueur (pas par id).

---

## File Structure

**`packages/client-core`** (testé) :
- `package.json` (`@oye/client-core`, dep `@oye/server` + `@oye/engine` en type-only via devDep ou dep), `tsconfig.json`, `vitest.config.ts`, `src/globals.d.ts`.
- `src/protocol.ts` — `ServerMessage`, `ClientMessage`, constantes de types de messages.
- `src/store.ts` — `GameStore` (état + `applyServerMessage`), `initialClientState`.
- `src/labels.ts` — `actionLabel(action, view): string` (FR), `characterName(id)`, `factionName(f)`, `islandName(id)`, `eventText(event, view)`.
- `src/selectors.ts` — `promptText(view)`, `seatList(view)`, `votePanel(view)`, `isMyTurn(view)`, groupes d'actions.
- `src/index.ts` — exports.

**`app/`** (best-effort) :
- `package.json`, `app.json`, `tsconfig.json`, `metro.config.js`, `babel.config.js`, `App.tsx`.
- `src/net/useGame.ts` — hook colyseus.js + GameStore.
- `src/screens/LobbyScreen.tsx`, `src/screens/GameScreen.tsx`.
- `src/components/` — `Board.tsx`, `MyCard.tsx`, `ActionBar.tsx`, `VotePanel.tsx`, `DeadView.tsx`, `EventLog.tsx`.
- `README.md` — comment lancer (serveur + app).

---

## Task 1 : `packages/client-core` — protocole + store + sélecteurs/libellés (testé)

**Files:**
- Create: `packages/client-core/{package.json,tsconfig.json,vitest.config.ts,src/globals.d.ts}`, `packages/client-core/src/{protocol.ts,store.ts,labels.ts,selectors.ts,index.ts}`
- Test: `packages/client-core/src/{store.test.ts,labels.test.ts,selectors.test.ts}`

**Contexte :** Le cœur testable du client. Aucun React/React Native ici — du TS pur. Le serveur (`@oye/server`) expose `PlayerView` (vue redacted) et l'app reçoit des messages `view`/`joined`/`error`. Les sélecteurs/libellés sont la vraie logique (mapping de chaque `Action` vers un texte FR), entièrement testable.

- [ ] **Step 1 : scaffold** — `packages/client-core` calqué sur `packages/ai` (package.json `@oye/client-core`, deps `@oye/engine` + `@oye/server` + `@oye/content`, scripts test/typecheck ; tsconfig extends base ; vitest.config ; globals.d.ts pour `structuredClone` si nécessaire au typecheck cross-paquet).

- [ ] **Step 2 : `protocol.ts`** — types des messages échangés (alignés sur l'adaptateur `OyeRoom` du serveur, qui envoie `view`/`joined`/`error` et reçoit `action`/`start`) :
```ts
import type { PlayerView } from '@oye/server';
import type { Action } from '@oye/engine';

/** Messages serveur -> client. */
export type ServerMessage =
  | { type: 'view'; view: PlayerView }
  | { type: 'joined'; id: string }
  | { type: 'error'; message: string };

/** Messages client -> serveur. */
export type ClientMessage =
  | { type: 'action'; action: Action }
  | { type: 'start'; seed?: number; fillTo?: number };
```
> `PlayerView`/`Action` sont importés **en type-only** (effacés au build, aucune dépendance runtime sur `@oye/server`).

- [ ] **Step 3 (TDD) : `store.ts`** + `store.test.ts`

`ClientState` + réducteur pur :
```ts
import type { PlayerView } from '@oye/server';
import type { ServerMessage } from './protocol.js';

export type ConnStatus = 'CONNECTING' | 'IN_LOBBY' | 'IN_GAME' | 'ERROR';
export interface ClientState {
  status: ConnStatus;
  myId: string | null;
  view: PlayerView | null;
  lastError: string | null;
}
export const initialClientState: ClientState = { status: 'CONNECTING', myId: null, view: null, lastError: null };

/** Reducteur pur : applique un message serveur a l'etat client. */
export function applyServerMessage(state: ClientState, msg: ServerMessage): ClientState {
  switch (msg.type) {
    case 'joined': return { ...state, myId: msg.id, status: state.view ? state.status : 'IN_LOBBY', lastError: null };
    case 'view':   return { ...state, view: msg.view, status: msg.view.winner ? 'IN_GAME' : 'IN_GAME', lastError: null };
    case 'error':  return { ...state, lastError: msg.message };
  }
}
```
Tests : `joined` pose `myId`+`IN_LOBBY` ; `view` pose la vue + `IN_GAME` ; `error` pose `lastError` sans écraser la vue ; immutabilité (l'état d'entrée n'est pas muté). (Affiner le passage de statut IN_LOBBY→IN_GAME selon la présence d'une vue ; documenter.)

- [ ] **Step 4 (TDD) : `labels.ts`** + `labels.test.ts` — **le morceau le plus important**

`characterName(id): string`, `factionName(f): string`, `islandName(id): string` (tables FR — réutiliser les `name` de `@oye/content` quand dispo : `CHARACTERS`, `ISLANDS`, `FACTION_*`). Puis le cœur :
```ts
import type { Action, PlayerView } from '...';
/** Libelle FR d'une action legale, cibles affichees par NOM de joueur (via la vue). */
export function actionLabel(action: Action, view: PlayerView): string { /* switch sur action.type */ }
```
Couvrir **TOUS** les `Action.type` (≈40 variantes) avec un texte FR clair, en résolvant les ids en noms via `view.players`. Exemples : `ABILITY_SKIP`→« Passer (ne pas utiliser ma capacité) » ; `FLIBUSTIER_SHOOT`→« Tirer sur {nom} (−3 or) » ; `VOTE_DECLARE{willVote:true}`→« Voter (payer {coût} or) » / `false`→« Ne pas voter » ; `VOTE_TARGET`→« Envoyer {nom} à la Planche » ; `MOINE_GIVE_ACTION`→« Donner {n} or à {nom} » ; `EQUIPAGE_OFFRANDE`→« Offrande : +1 or à {nom} » ; etc. Tests : pour chaque type d'action, le libellé contient le bon nom de joueur et est non vide ; un helper `nameOf(view, id)` renvoie le pseudo (ou l'id en repli).
> Si un nom de joueur est inconnu (mort retiré ?), repli sur l'id. Les ids de cible sont toujours dans `view.players`.

- [ ] **Step 5 (TDD) : `selectors.ts`** + `selectors.test.ts`

```ts
export function isMyTurn(view: PlayerView): boolean;            // view.awaiting !== null
export function promptText(view: PlayerView): string;          // FR : ce qu'on attend de moi (selon awaiting.type)
export interface SeatVM { id; name; gold; maxGold; alive; isMe; characterName: string | null; factionName: string | null; isBot; }
export function seats(view: PlayerView): SeatVM[];              // mappe view.players -> SeatVM (character/faction deja redacted = null si cache)
export function actionButtons(view: PlayerView): { action: Action; label: string }[]; // view.legalActions -> {action, label}
export function votePanel(view: PlayerView): { active: boolean; cost: number; tally: { name: string; votes: number }[] } | null;
export function deadList(view: PlayerView): SeatVM[];           // morts (pour la vue Equipage)
```
Tests : `isMyTurn` vrai ssi awaiting non-null ; `seats` reflète la redaction (faction/character null pour les vivants ≠ moi) ; `actionButtons` = une entrée par action légale avec son libellé ; `promptText` cohérent par type d'awaiting ; `votePanel` agrège les ballots en décompte par nom.

- [ ] **Step 6 : index.ts** — exporter protocole, store, labels, sélecteurs + types.
- [ ] **Step 7 : test + typecheck + suite + commit**
```bash
npm install && npm run -w @oye/client-core test && npm run -w @oye/client-core typecheck && npm test
git add packages/client-core
git commit -m "feat(client-core): protocole + store + selecteurs/libelles FR (coeur client teste)"
```

---

## Task 2 : Échafaudage de l'app Expo + réseau (`app/`)

**Files:**
- Create: `app/{package.json,app.json,tsconfig.json,metro.config.js,babel.config.js,App.tsx,README.md}`, `app/src/net/useGame.ts`
- Modify: `.gitignore` si besoin (déjà couvre `.expo/`)

**Contexte :** Poser l'app Expo (hors workspaces root) et la couche réseau. **Best-effort** : tenter l'install ; si elle échoue (réseau), écrire le code quand même et documenter. Le rendu se vérifie sur appareil.

- [ ] **Step 1 : config Expo**
  - `app/package.json` : nom `oye-app`, `"main": "expo-router/entry"` ou `"App.tsx"` (choisir Expo classique avec `App.tsx`), scripts `start`/`android`/`ios`/`web`, deps `expo`, `react`, `react-native`, `colyseus.js`, `@oye/client-core` (chemin workspace `*`), `@oye/engine`/`@oye/server` (type-only). **PAS** de script `test`/`typecheck` (pour que la suite root reste verte ; typecheck manuel documenté). Versions Expo : SDK récent compatible (l'implémenteur choisit une version stable cohérente).
  - `app/app.json` : config Expo minimale (name, slug, icon → `../assets/icon.png`, splash).
  - `app/tsconfig.json` : `extends: "expo/tsconfig.base"`, `strict: true`, `jsx: react-native`, `paths` vers `@oye/*` si nécessaire.
  - `app/babel.config.js` : `babel-preset-expo`.
  - `app/metro.config.js` : config **monorepo** — `watchFolders = [repoRoot]`, `nodeModulesPaths = [app/node_modules, repoRoot/node_modules]`, pour résoudre `@oye/client-core` & co depuis les workspaces. (Patron standard Expo-monorepo.)
- [ ] **Step 2 : tenter l'installation** — `cd app && npm install` (ou `npx expo install`). **Si échec réseau : STOP, reporter NEEDS_CONTEXT** (le code est écrit, l'install se fera côté Maxence). Ne pas bloquer la suite.
- [ ] **Step 3 : hook réseau `useGame.ts`**
```ts
import { Client, type Room } from 'colyseus.js';
import { useEffect, useReducer, useRef, useState } from 'react';
import { applyServerMessage, initialClientState, type ClientState, type ClientMessage } from '@oye/client-core';
// Connecte au serveur, joint la salle 'oye', cable les messages 'view'/'joined'/'error'
// vers applyServerMessage, et expose { state, send } ou send('action'|'start').
```
Le hook : `new Client(serverUrl)`, `joinOrCreate('oye', {name})`, `room.onMessage('view'|'joined'|'error', …)` → dispatch `applyServerMessage`, et une fonction `send(msg: ClientMessage)` → `room.send(msg.type, payload)`. URL serveur via une constante/env (`ws://<ip>:2567`). Gérer connexion/erreur/déconnexion proprement (cleanup au démontage).
- [ ] **Step 4 : `App.tsx`** — racine : si pas en partie → `LobbyScreen` ; sinon `GameScreen` ; passe `state`/`send` du hook.
- [ ] **Step 5 : `app/README.md`** — lancer le serveur (`npx tsx packages/server/src/colyseus-server.ts`), régler l'URL, `cd app && npx expo start`, scanner le QR. Note : typecheck manuel `cd app && npx tsc --noEmit`.
- [ ] **Step 6 : commit** (le code app ; pas de test root impacté)
```bash
git add app/.gitignore app/package.json app/app.json app/tsconfig.json app/metro.config.js app/babel.config.js app/App.tsx app/src/net/useGame.ts app/README.md
# (ajuster a la liste reelle des fichiers crees)
git commit -m "feat(app): echafaudage Expo + couche reseau colyseus.js (best-effort)"
```
> Si l'install a réussi : `cd app && npx tsc --noEmit` doit passer ; sinon documenter l'état.

---

## Task 3 : Écrans & composants (`app/src`)

**Files:**
- Create: `app/src/screens/{LobbyScreen.tsx,GameScreen.tsx}`, `app/src/components/{Board.tsx,MyCard.tsx,ActionBar.tsx,VotePanel.tsx,DeadView.tsx,EventLog.tsx}`

**Contexte :** L'UI. **Best-effort**, consomme `@oye/client-core` (sélecteurs/libellés) et la `PlayerView`. Composants React Native simples (`View`/`Text`/`Pressable`/`ScrollView`/`FlatList`), styles inline ou `StyleSheet`. Pas d'illustrations fines ce plan (fonctionnel d'abord).

- [ ] **Step 1 : `LobbyScreen`** — champ nom, bouton « Rejoindre », bouton « Démarrer la partie » (envoie `start` avec `fillTo` réglable), liste des joueurs présents (`view?.players` si déjà reçue), affichage `lastError`.
- [ ] **Step 2 : `Board`** — les sièges autour de la table (via `seats(view)`) : nom, or/maxOr, vivant/mort ; surligne le joueur dont c'est le tour ; carte/faction affichées seulement si révélées (sinon « ? »). Île courante + phase/tour en bandeau.
- [ ] **Step 3 : `MyCard`** — ma Carte Faction + Personnage (privées, toujours visibles), mes capacités héritées, mon or.
- [ ] **Step 4 : `ActionBar`** — si `isMyTurn(view)`, un bouton par `actionButtons(view)` (libellé FR) ; au tap → `send({type:'action', action})`. Si action paramétrée par une cible/un montant (ex. Moine donne n or), l'énumération du moteur a déjà produit une action **par option concrète** → un bouton par option (simple). Pour les cas à grand cardinal (paires Échange, Murmure), grouper/limiter l'affichage proprement (scroll).
- [ ] **Step 5 : `VotePanel`** — pendant la Planche, afficher le décompte (`votePanel(view)`) ; les actions de vote passent par `ActionBar` (VOTE_DECLARE/VOTE_TARGET sont des actions légales).
- [ ] **Step 6 : `DeadView`** — si je suis mort : vue « Équipage Maudit » (les actions EQUIPAGE_* du dernier mort apparaissent dans `ActionBar` quand c'est mon tour) + journal.
- [ ] **Step 7 : `EventLog`** — liste déroulante du `view.log` filtré, via `eventText(event, view)` (libellés FR ; events déjà redacted côté serveur).
- [ ] **Step 8 : `GameScreen`** — assemble bandeau + Board + MyCard + ActionBar + VotePanel/DeadView + EventLog ; gère l'état de fin (`view.winner`).
- [ ] **Step 9 : commit** (+ `cd app && npx tsc --noEmit` si l'install a réussi)
```bash
git add app/src
git commit -m "feat(app): ecrans Lobby + Partie et composants (plateau, ma carte, actions, vote, morts)"
```

---

## Task 4 : Finitions + revue finale

- [ ] **Step 1 : cohérence** — relire que `useGame` ↔ `protocol` ↔ `OyeRoom` (serveur) sont alignés (noms de messages `view`/`joined`/`error`/`action`/`start`, formes des payloads). Le serveur envoie `client.send('view', PlayerView)` → le client écoute `room.onMessage('view', …)`. Vérifier l'alignement exact.
- [ ] **Step 2 : suite root + cœur client**
```bash
npm test && npm run typecheck
```
Attendu : content 21, engine 270, ai 54, server 80, **client-core (nouveaux)** — tous verts. (L'app n'est pas dans la suite root.)
- [ ] **Step 3 : typecheck app (best-effort)** — `cd app && npx tsc --noEmit` si les deps Expo sont installées ; sinon documenter.
- [ ] **Step 4 : commit final + README racine** — mettre à jour le README racine (table des paquets : ajouter `client-core` et `app` ; statut « app jouable »).
```bash
git add README.md
git commit -m "docs: README — client-core + app Expo, app jouable de bout en bout"
```
- [ ] **Step 5 : revue finale** — sous-agent de revue sur `git diff main..HEAD`, focalisé sur : (a) **`client-core` correct & testé** (protocole aligné serveur, store immuable, `actionLabel` couvre tous les types d'action, sélecteurs reflètent la redaction) ; (b) l'app **n'introduit aucune régression** dans la suite root (isolée) ; (c) cohérence du protocole client↔serveur ; (d) aucune fuite : le client n'affiche que ce que la `PlayerView` contient (la redaction est déjà faite côté serveur — le client ne doit jamais supposer d'info cachée). Le rendu visuel n'est PAS vérifiable ici — la revue porte sur la justesse du code et l'alignement, pas l'UX.

---

## Self-Review (auteur du plan)

- **Couverture objectif :** cœur client testé ✅ (T1), réseau Expo ✅ (T2), écrans/UI ✅ (T3), finitions+revue ✅ (T4). Livrable : app jouable (à lancer sur appareil).
- **Testabilité vs best-effort :** tout le **logique** (protocole, store, libellés, sélecteurs) est dans `@oye/client-core`, **testé** et dans la suite verte ; l'app Expo est la couche mince **best-effort** (typée, non exécutée ici), isolée des commandes root pour préserver la suite.
- **Anti-triche :** le client ne fait qu'**afficher** la `PlayerView` déjà redacted par le serveur ; aucune logique de jeu ni d'info cachée côté client (les sélecteurs lisent `character/faction` qui sont déjà `null` pour les autres vivants).
- **Alignement protocole :** `ServerMessage`/`ClientMessage` calqués sur l'adaptateur `OyeRoom` (`view`/`joined`/`error` ↔ `action`/`start`).
- **Risques assumés (#40-42, choix Maxence « best-effort ») :** install Expo & config Metro monorepo non vérifiables ici → écrites au patron standard, à valider sur appareil. Pas de placeholder dans `client-core` ; l'UI est du code réel mais non exécuté dans cet environnement.
