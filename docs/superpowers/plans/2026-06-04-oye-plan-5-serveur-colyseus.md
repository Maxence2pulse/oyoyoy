# Plan 5 — Serveur autoritaire & vues par joueur (`@oye/server`)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Créer `packages/server` (`@oye/server`) : un **cœur autoritaire pur et testable** — redaction de vue par joueur (anti-triche), orchestrateur de partie (sièges humains/bots, validation d'action, avancement, auto-jeu des bots), — puis un **adaptateur Colyseus mince** (transport WebSocket + cycle de vie de salle). Le serveur est la **source de vérité** : il ne transmet à chaque appareil que ce que son joueur a le droit de voir, et il fait jouer les sièges-bots automatiquement.

**Architecture :** On sépare le **cœur (sans dépendance réseau, TDD)** de l'**adaptateur Colyseus (intégration)**.
- `view.ts` — `playerView(state, viewerId): PlayerView` : redaction de `GameState` (vérité complète) vers ce qu'un joueur peut voir. **Invariant de sécurité dur** : jamais la **faction** ni le **personnage** d'un **vivant** autre que soi (sauf info révélée : mort → §2.5, ou event privé adressé au viewer). Les events sont filtrés/réduits par `redactEvent`.
- `room.ts` — `GameRoom` : détient le `GameState` autoritaire + un **roster de sièges** (humain ou bot+`Policy`) ; `start()` (complète avec des bots jusqu'à 7+ puis crée la partie), `submitAction(playerId, action)` (valide la légalité via `enumerateLegalActions`, applique, avance, **fait jouer les bots** jusqu'à attendre un humain ou la fin), `viewFor(playerId)`. Pur, en mémoire, déterministe.
- `colyseus-room.ts` — `OyeRoom extends Room` : transport. `onJoin`/`onLeave`/`onMessage('action')` ; envoie à chaque client sa vue via `client.send('view', viewFor(...))`. Mince ; le gros de la correction est dans le cœur.

**Tech Stack :** TypeScript 5 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Vitest, ESM (`.js`), monorepo. Nouveau paquet `packages/server` dépendant de `@oye/engine`, `@oye/content`, `@oye/ai`. Le cœur (view/room) **sans dépendance externe** ; l'adaptateur ajoute `colyseus` + `@colyseus/schema`. Base : branche `feat/plan-5-serveur-colyseus` (sur `main`). **345 tests verts** au départ.

**Décisions de design (défauts annotés — à valider avec le créateur en fin de projet, ajoutées en mémoire `oye-decisions-regles` points 37–39) :**
- **#37 Frontière public/privé des événements (redaction)** : défaut **SÛR = rôles cachés**. Jamais de fuite de faction/personnage d'un vivant. Les actions « secrètes » (qui a endormi/ensorcelé/protégé/soigné/tiré, qui a déclenché un passif…) sont **réduites** : l'effet observable public est conservé (or, mort, île) mais l'**identité de l'acteur** (`byPlayerId`) et les events révélant un **rôle** (`character`/`passive` d'un vivant) sont **masqués aux non-participants**. Le degré exact (ex. les actions de Jour sont-elles publiques ?) est à trancher avec le créateur ; on part du masquage maximal sûr.
- **#38 Votes** : le déroulé du vote (qui a déclaré/voté quoi) est **public** pendant la Planche (déduction sociale ; vote « sur téléphone » mais visible). À confirmer (vote secret possible).
- **#39 Remplissage par bots & ordre de siège** : `start()` complète les places vides avec des bots (`HeuristicPolicy` par défaut) jusqu'à atteindre `MIN_PLAYERS=7` (ou l'effectif demandé) ; l'ordre des sièges = ordre d'arrivée puis bots. Politique des bots configurable.

---

## File Structure (nouveau paquet `packages/server`)

- `packages/server/{package.json,tsconfig.json,vitest.config.ts,src/globals.d.ts}` — calqués sur `packages/ai`.
- `packages/server/src/view.ts` — `PlayerView`, `PublicPlayer`, `PublicEvent`, `playerView`, `redactEvent`, helpers de visibilité.
- `packages/server/src/room.ts` — `GameRoom`, types de siège/config.
- `packages/server/src/colyseus-room.ts` — `OyeRoom` (adaptateur ; Task 4).
- `packages/server/src/index.ts` — exports publics du cœur (la classe Colyseus exportée à part pour ne pas forcer la dép sur les consommateurs du cœur).
- Tests : `view.test.ts`, `room.test.ts`, `session.test.ts` (intégration), `colyseus-room.test.ts` (smoke, Task 4).

**Patron de test :** créer des `GameState` via `@oye/engine` (`createGame`/`advance`/`applyAction`) ou à la main ; importer `RandomPolicy`/`HeuristicPolicy`/`playGame` de `@oye/ai`.

---

## Task 1 : Redaction de vue par joueur (`view.ts`) — cœur anti-triche

**Files:**
- Create: `packages/server/{package.json,tsconfig.json,vitest.config.ts,src/globals.d.ts}`, `packages/server/src/view.ts`, `packages/server/src/index.ts`
- Test: `packages/server/src/view.test.ts`

**Contexte :** La pièce critique de sécurité. `playerView(state, viewerId)` produit ce que le client `viewerId` peut voir. **Invariant dur, testé exhaustivement** : pour tout joueur **vivant** `o ≠ viewer` non révélé, la vue ne contient ni sa `faction` ni son `character` ; aucun event privé d'autrui ; aucun marqueur interne ni `rngSeed`.

- [ ] **Step 1 : scaffold du paquet** — `package.json` (`@oye/server`, deps `@oye/engine` + `@oye/content` + `@oye/ai`), `tsconfig.json`, `vitest.config.ts`, `src/globals.d.ts` (déclaration ambient `structuredClone`, identique à celle de `@oye/ai`/engine). Calquer EXACTEMENT `packages/ai`.

- [ ] **Step 2 : types de vue** — dans `view.ts` :
```ts
import type { GameState, GameEvent, ActionRequest, Action, Faction, CharacterId, Phase } from '@oye/engine';

/** Vue publique d'un joueur (ce que le serveur transmet a son appareil). */
export interface PublicPlayer {
  id: string;
  name: string;
  isBot: boolean;
  seatIndex: number;        // position autour de la table
  gold: number;
  maxGold: number;
  alive: boolean;
  /** Personnage : revele si mort (§2.5) ou si c'est le viewer ; sinon null. */
  character: CharacterId | null;
  /** Faction : revelee si mort ou si c'est le viewer ; sinon null. */
  faction: Faction | null;
}

export interface PublicVote {
  cost: number;
  /** ids ayant declare vouloir voter (public). */
  voters: string[];
  /** map votant -> cible (public, cf. #38). */
  ballots: Record<string, string>;
}

/** Un event reduit a ce que le viewer peut voir (certains champs masques / event omis). */
export type PublicEvent = GameEvent; // meme forme ; redactEvent peut nuller des champs sensibles

export interface PlayerView {
  me: string;
  phase: Phase;
  round: number;
  currentIsland: string | null;
  myFaction: Faction;
  myCharacter: CharacterId;
  myInheritedCharacters: CharacterId[];
  players: PublicPlayer[];
  vote: PublicVote | null;
  winner: Faction | null;
  /** La requete courante, uniquement si c'est au viewer d'agir (sinon null). */
  awaiting: ActionRequest | null;
  /** Actions legales du viewer si c'est son tour (sinon []). */
  legalActions: Action[];
  /** Journal filtre : events publics + events prives adresses au viewer, champs sensibles masques. */
  log: PublicEvent[];
}
```

- [ ] **Step 3 : Test (TDD)** — `view.test.ts` (le cœur des garanties)

Construire des `GameState` variés (à la main + via `createGame`) et asserter :
1. **Anti-fuite faction** : pour tout joueur vivant `o ≠ viewer`, `players.find(o).faction === null`. Tester avec des factions mixtes connues côté état.
2. **Anti-fuite personnage** : idem `character === null` pour vivants ≠ viewer.
3. **Révélation à la mort** : un joueur **mort** a `faction` et `character` non-null (révélés).
4. **Soi** : `myFaction`/`myCharacter`/`myInheritedCharacters` corrects ; `players.find(me)` a character/faction non-null.
5. **awaiting/legalActions** : si `state.awaiting.playerId === viewer` → `awaiting` non-null + `legalActions` = `enumerateLegalActions(state, viewer)` ; sinon `awaiting === null` et `legalActions === []`.
6. **Events privés** : un `ORACLE_RESULT {playerId: A, …}` n'apparaît dans la vue de `B≠A` **jamais** ; apparaît pour `A`. Idem `FACTION_PEEKED`, `PERSONA_PEEKED`.
7. **Masquage d'acteur** : un `BEWITCHED {targetId, byPlayerId}` vu par un tiers a `byPlayerId` **masqué** (null/absent) — il ne révèle pas l'ensorceleur. (Le viewer == byPlayerId le voit en entier ; sinon réduit.)
8. **Events révélant un rôle** : `PASSIVE_TRIGGERED {passive, playerId}` / `ABILITY_SKIPPED {character, playerId}` / `CUISTOT_ROLLED {playerId}` ne sont **pas** transmis à un tiers (ils trahiraient le rôle d'un vivant) ; transmis à `playerId`.
9. **Aucun champ interne** : la vue ne contient pas `rngSeed`, ni clés `_…`, ni `pendingInterrupts`, ni `lastTargets`.
10. **Invariant balayé** : sur un état de partie réelle avancée (via `playGame` de `@oye/ai` arrêtée en cours), pour CHAQUE joueur comme viewer, vérifier qu'AUCUN `players[].faction`/`character` d'un vivant ≠ viewer n'est exposé, et qu'aucun event de la vue ne contient la faction/personnage d'un vivant ≠ viewer.

- [ ] **Step 4 : `playerView` + `redactEvent`** — `view.ts`

Classification des events (défaut **sûr**, #37) :
```ts
/** Events publics : aucun ne revele la faction/personnage d'un vivant. */
const PUBLIC_EVENTS = new Set<GameEvent['type']>([
  'GAME_CREATED', 'PHASE_ENTERED', 'ISLAND_DRAWN', 'ISLAND_EFFECT_APPLIED',
  'ISLAND_CHOSEN', 'ISLAND_REDRAWN', 'GOLD_CHANGED', 'PLAYER_DIED', 'GAME_OVER',
  'REVOTE', 'FORCED_VOTE', 'EQUIPAGE_ACTION', 'PERSONAS_SHUFFLED', 'SACRIFICED',
  'GOLD_SWAPPED', 'PERSONA_GIVEN',
]);
/** Events strictement prives, transmis au seul `playerId` (le destinataire). */
const PRIVATE_TO_PLAYER = new Set<GameEvent['type']>([
  'ORACLE_RESULT', 'FACTION_PEEKED', 'PERSONA_PEEKED',
  // Revelent un ROLE de vivant -> au seul concerne :
  'ABILITY_SKIPPED', 'CUISTOT_ROLLED', 'PASSIVE_TRIGGERED', 'PASSIVE_SKIPPED',
]);
/** Events a acteur secret (byPlayerId) : transmis a tous, mais byPlayerId masque
 *  aux non-acteurs (l'effet est visible, l'auteur reste secret). */
const SECRET_ACTOR_EVENTS = new Set<GameEvent['type']>([
  'CHARACTER_SLEPT', 'BEWITCHED', 'CHARMED', 'PROTECTED', 'PROTECTION_REVEALED',
  'PLAYER_REVIVED', 'HERITAGE_BEQUEATHED', 'PERSONA_SWAPPED',
]);

/**
 * Reduit un event pour le viewer : renvoie l'event (eventuellement avec champs
 * d'acteur masques) ou null s'il ne doit pas etre transmis.
 */
export function redactEvent(e: GameEvent, viewerId: string): PublicEvent | null {
  if (PUBLIC_EVENTS.has(e.type)) return e;
  if (PRIVATE_TO_PLAYER.has(e.type)) {
    // ces events portent un champ `playerId` = le concerne
    return ('playerId' in e && e.playerId === viewerId) ? e : null;
  }
  if (SECRET_ACTOR_EVENTS.has(e.type)) {
    // masquer l'identite de l'acteur (byPlayerId) aux non-acteurs
    if ('byPlayerId' in e && e.byPlayerId !== viewerId) {
      return { ...e, byPlayerId: null } as unknown as PublicEvent; // champ masque
    }
    return e;
  }
  // Defaut : ne pas transmettre (sur).
  return null;
}
```
> ⚠️ L'implémenteur doit **vérifier chaque type d'event** contre `types.ts` et ajuster les ensembles. Le `byPlayerId: null` masqué : adapter le type `PublicEvent` pour autoriser `byPlayerId: string | null` sur ces events (ou définir un type d'event réduit). Préférer une approche type-safe : définir `PublicEvent` comme un type qui autorise `byPlayerId` nullable, plutôt qu'un `as unknown`. **Le but : zéro fuite, code type-safe.** Si une approche plus propre que le `as unknown` est nécessaire (ex. un type `RedactedEvent`), l'adopter.

`playerView` :
```ts
import { enumerateLegalActions } from '@oye/engine';

export function playerView(state: GameState, viewerId: string): PlayerView {
  const me = state.players.find((p) => p.id === viewerId);
  if (!me) throw new Error(`Joueur inconnu: ${viewerId}`);
  const reveal = (p: typeof state.players[number]) => !p.alive || p.id === viewerId;
  const players: PublicPlayer[] = state.players.map((p, i) => ({
    id: p.id, name: p.name, isBot: p.isBot, seatIndex: i,
    gold: p.gold, maxGold: p.maxGold, alive: p.alive,
    character: reveal(p) ? p.character : null,
    faction: reveal(p) ? p.faction : null,
  }));
  const myTurn = state.awaiting?.playerId === viewerId;
  return {
    me: viewerId, phase: state.phase, round: state.round, currentIsland: state.currentIsland,
    myFaction: me.faction, myCharacter: me.character,
    myInheritedCharacters: me.inheritedCharacters ?? [],
    players,
    vote: state.vote ? { cost: state.vote.cost, voters: [...state.vote.voters], ballots: { ...state.vote.ballots } } : null,
    winner: state.winner,
    awaiting: myTurn ? state.awaiting : null,
    legalActions: myTurn ? enumerateLegalActions(state, viewerId) : [],
    log: state.log.map((e) => redactEvent(e, viewerId)).filter((e): e is PublicEvent => e !== null),
  };
}
```
> Ne JAMAIS recopier `rngSeed`, `pendingInterrupts`, `_…`, `lastTargets`, `cuistotRoll` dans la vue (le code ci-dessus ne les copie pas — vérifier qu'aucun champ interne ne fuit).

- [ ] **Step 5 : index.ts** — exporter `playerView`, `redactEvent`, et les types `PlayerView`/`PublicPlayer`/`PublicEvent`/`PublicVote`.

- [ ] **Step 6 : test + typecheck + commit**
```bash
npm install   # lier le nouveau workspace
npm run -w @oye/server test && npm run -w @oye/server typecheck && npm test
git add packages/server/package.json packages/server/tsconfig.json packages/server/vitest.config.ts packages/server/src/globals.d.ts packages/server/src/view.ts packages/server/src/index.ts packages/server/src/view.test.ts
git commit -m "feat(server): redaction de vue par joueur (anti-triche) — playerView + redactEvent"
```

---

## Task 2 : Orchestrateur de partie `GameRoom` (cœur pur)

**Files:**
- Create: `packages/server/src/room.ts`
- Modify: `packages/server/src/index.ts`
- Test: `packages/server/src/room.test.ts`

**Contexte :** Le cœur autoritaire sans réseau. Détient l'état, le roster de sièges, valide et applique les actions, expose les vues. Les **bots** sont branchés en Task 3 (ici, on pose la mécanique humaine + l'API).

- [ ] **Step 1 : types** — `room.ts` :
```ts
import { createGame, advance, applyAction, enumerateLegalActions } from '@oye/engine';
import type { GameState, Action } from '@oye/engine';
import type { Policy } from '@oye/ai';
import { playerView } from './view.js';
import type { PlayerView } from './view.js';

export interface Seat {
  id: string;
  name: string;
  /** Politique du bot, ou null si c'est un humain. */
  policy: Policy | null;
}
export type RoomPhase = 'LOBBY' | 'PLAYING' | 'ENDED';
```

- [ ] **Step 2 : Test (TDD)** — `room.test.ts`

Cases : (1) `new GameRoom()` démarre en LOBBY ; `addHuman(id, name)` ajoute un siège ; (2) `start(seed)` avec 7 humains → phase PLAYING, `GameState` créé, `viewFor(id)` renvoie une `PlayerView` cohérente (= `playerView(state, id)`) ; (3) `start` avec <7 sièges → lève (ou complète par bots en Task 3 ; ici tester le rejet si pas de remplissage) ; (4) `submitAction(playerId, action)` avec une action **légale** quand c'est le tour de `playerId` → applique, l'état avance, la vue suivante reflète le changement ; (5) `submitAction` avec une action **illégale** (pas dans `enumerateLegalActions`) ou **hors-tour** → lève une erreur, l'état **inchangé** ; (6) quand la partie se termine, `phase === 'ENDED'` et `winner` exposé. Construire avec 7 humains pour éviter les bots ici.

- [ ] **Step 3 : `GameRoom`** — `room.ts`
```ts
export class GameRoom {
  private seats: Seat[] = [];
  private state: GameState | null = null;
  private phase: RoomPhase = 'LOBBY';

  getPhase(): RoomPhase { return this.phase; }
  seatIds(): string[] { return this.seats.map((s) => s.id); }

  addHuman(id: string, name: string): void {
    if (this.phase !== 'LOBBY') throw new Error('Partie deja demarree');
    if (this.seats.some((s) => s.id === id)) throw new Error(`Siege deja pris: ${id}`);
    this.seats.push({ id, name, policy: null });
  }

  /** Demarre la partie. (Le remplissage par bots est ajoute en Task 3.) */
  start(seed: number): void {
    if (this.phase !== 'LOBBY') throw new Error('Deja demarree');
    if (this.seats.length < 7) throw new Error(`Pas assez de joueurs: ${this.seats.length} (min 7)`);
    this.state = advance(createGame({ seed, players: this.seats.map((s) => ({ id: s.id, name: s.name, isBot: s.policy !== null })) }));
    this.phase = 'PLAYING';
    this.settle(); // fait jouer les bots eventuels (Task 3) ; ici no-op si pas de bot
  }

  /** Vue redacted pour un joueur. */
  viewFor(playerId: string): PlayerView {
    if (!this.state) throw new Error('Partie non demarree');
    return playerView(this.state, playerId);
  }

  /** Soumet une action humaine. Valide la legalite + le tour, applique, avance. */
  submitAction(playerId: string, action: Action): void {
    if (this.phase !== 'PLAYING' || !this.state) throw new Error('Partie non en cours');
    const aw = this.state.awaiting;
    if (!aw || aw.playerId !== playerId) throw new Error(`Ce n'est pas le tour de ${playerId}`);
    if (action.playerId !== playerId) throw new Error('playerId de l action incoherent');
    const legal = enumerateLegalActions(this.state, playerId);
    if (!legal.some((a) => deepEqual(a, action))) throw new Error('Action illegale');
    this.state = applyAction(this.state, action).state;
    this.settle();
  }

  /** Apres une action : fait jouer les bots jusqu'a attendre un humain ou la fin (Task 3). */
  protected settle(): void {
    if (!this.state) return;
    if (this.state.winner) { this.phase = 'ENDED'; return; }
    // Task 3 : boucle bots ici.
  }

  protected getState(): GameState | null { return this.state; }
  protected getSeats(): Seat[] { return this.seats; }
}
```
> `deepEqual` : un comparateur structurel pour valider l'action contre la liste légale (les actions sont des objets plats sérialisables — un `JSON.stringify` trié OU une comparaison récursive simple suffit). Implémenter un petit `deepEqual(a, b)` dans le fichier (ou comparer `JSON.stringify`). Attention aux clés d'ordre dans les `Record` (allocations) : préférer une comparaison récursive ordre-insensible pour les objets, OU normaliser. Documenter le choix.

- [ ] **Step 4 : index.ts** — exporter `GameRoom`, `Seat`, `RoomPhase`.
- [ ] **Step 5 : test + typecheck + commit**
```bash
npm run -w @oye/server test && npm run -w @oye/server typecheck && npm test
git add packages/server/src/room.ts packages/server/src/index.ts packages/server/src/room.test.ts
git commit -m "feat(server): orchestrateur GameRoom (sieges, start, submitAction valide, viewFor)"
```

---

## Task 3 : Remplissage par bots + auto-jeu dans la salle + session d'intégration

**Files:**
- Modify: `packages/server/src/room.ts`
- Test: `packages/server/src/session.test.ts`

**Contexte :** Brancher les bots (`@oye/ai`) : `start` complète les sièges vides jusqu'à l'effectif voulu avec des bots ; `settle()` fait jouer les sièges-bots tant que c'est leur tour. Permet de jouer à <7 humains.

- [ ] **Step 1 : remplissage par bots dans `start`** — `room.ts`

Ajouter une option à `start` (ou une méthode `fillWithBots(target, makePolicy)`) :
```ts
import { HeuristicPolicy } from '@oye/ai';

start(seed: number, opts: { fillTo?: number; botPolicy?: (seed: number) => Policy } = {}): void {
  if (this.phase !== 'LOBBY') throw new Error('Deja demarree');
  const target = Math.max(opts.fillTo ?? 7, this.seats.length);
  if (target < 7 || target > 26) throw new Error(`Effectif cible invalide: ${target}`);
  const makePolicy = opts.botPolicy ?? ((s) => new HeuristicPolicy(s));
  let b = 0;
  while (this.seats.length < target) {
    const i = this.seats.length;
    this.seats.push({ id: `bot${b}`, name: `Bot ${b + 1}`, policy: makePolicy(seed * 1000 + b) });
    b++;
  }
  this.state = advance(createGame({ seed, players: this.seats.map((s) => ({ id: s.id, name: s.name, isBot: s.policy !== null })) }));
  this.phase = 'PLAYING';
  this.settle();
}
```

- [ ] **Step 2 : boucle bots dans `settle`** — `room.ts`
```ts
protected settle(): void {
  if (!this.state) return;
  let guard = 0;
  while (this.state.winner === null && this.state.awaiting && guard++ < 10000) {
    const aw = this.state.awaiting;
    const seat = this.seats.find((s) => s.id === aw.playerId);
    if (!seat || seat.policy === null) break; // au tour d'un humain : on s'arrete
    const action = seat.policy.decide(this.state, aw.playerId);
    this.state = applyAction(this.state, action).state;
  }
  if (this.state.winner) this.phase = 'ENDED';
}
```
> Le `guard` borne l'auto-jeu des bots (anti-boucle, cohérent avec le stalemate #17). Si le `guard` est atteint sans humain attendu ni victoire, la salle reste en PLAYING avec un `awaiting` bot — cas dégénéré (#17) ; documenter.

- [ ] **Step 3 : Test (TDD)** — `session.test.ts` (intégration)

Cases : (1) `start` avec **1 humain** + `fillTo: 7` → 6 bots ajoutés, partie démarrée ; à chaque arrêt, soit `state.awaiting.playerId` est l'humain (siège humain), soit la partie est finie — **jamais** en attente d'un bot ; (2) on pilote l'humain via une `HeuristicPolicy`/`RandomPolicy` côté test (en appelant `submitAction` avec `enumerateLegalActions(...)[0]`) jusqu'à la fin ou une borne ; aucune exception, invariants d'or tenus ; (3) **anti-triche bout-en-bout** : à chaque arrêt, `viewFor(humain)` n'expose **aucune** faction/personnage d'un vivant ≠ l'humain (réutiliser l'assertion de Task 1) ; (4) déterminisme : même seed → même déroulé/issue ; (5) **0 humain + fillTo:7** (table 100 % bots) → la partie se joue toute seule jusqu'à la fin/borne sans `submitAction`. 

- [ ] **Step 4 : test + typecheck + commit**
```bash
npm run -w @oye/server test && npm run -w @oye/server typecheck && npm test
git add packages/server/src/room.ts packages/server/src/session.test.ts
git commit -m "feat(server): remplissage par bots + auto-jeu des sieges-bots (jouer a <7 humains)"
```

---

## Task 4 : Adaptateur Colyseus (transport)

**Files:**
- Create: `packages/server/src/colyseus-room.ts`, `packages/server/src/colyseus-server.ts` (point d'entrée optionnel)
- Modify: `packages/server/package.json` (deps `colyseus`, `@colyseus/schema`), `packages/server/src/index.ts`
- Test: `packages/server/src/colyseus-room.test.ts` (smoke)

**Contexte :** Brancher le cœur sur Colyseus (WebSocket + cycle de vie de salle). Mince : délègue tout au `GameRoom`. Chaque client reçoit **sa** vue via `client.send('view', …)`.

- [ ] **Step 1 : installer les dépendances** — `npm install -w @oye/server colyseus @colyseus/schema`. **Si l'installation échoue (réseau indisponible), STOP et reporter NEEDS_CONTEXT** : ne pas simuler Colyseus. Le cœur (Tasks 1–3) reste le livrable garanti.

- [ ] **Step 2 : `OyeRoom`** — `colyseus-room.ts`
```ts
import { Room, type Client } from 'colyseus';
import { GameRoom } from './room.js';
import type { Action } from '@oye/engine';

/** Salle Colyseus : transport mince au-dessus de GameRoom. */
export class OyeRoom extends Room {
  private game = new GameRoom();

  onCreate(): void {
    this.maxClients = 26;
    this.onMessage('action', (client, action: Action) => {
      try {
        this.game.submitAction(client.sessionId, action);
        this.broadcastViews();
      } catch (e) {
        client.send('error', { message: (e as Error).message });
      }
    });
    this.onMessage('start', (_client, opts: { seed?: number; fillTo?: number }) => {
      this.game.start(opts.seed ?? 1, opts.fillTo !== undefined ? { fillTo: opts.fillTo } : {});
      this.broadcastViews();
    });
  }

  onJoin(client: Client, options: { name?: string }): void {
    this.game.addHuman(client.sessionId, options.name ?? client.sessionId);
    client.send('joined', { id: client.sessionId });
  }

  onLeave(client: Client): void {
    // MVP : on note le depart ; gestion fine (remplacement par bot) a affiner.
    void client;
  }

  /** Envoie a chaque client sa vue redacted. */
  private broadcastViews(): void {
    for (const client of this.clients) {
      try { client.send('view', this.game.viewFor(client.sessionId)); } catch { /* siege non encore en jeu */ }
    }
  }
}
```
> `client.sessionId` = l'id de siège. `addHuman` en `onJoin`. Adapter les signatures à la version réelle de `colyseus` installée (l'API `Room`/`Client` peut varier légèrement selon la version ; **lire les types installés** et ajuster). Si l'API diffère significativement, implémenter au plus proche et documenter.

- [ ] **Step 3 : Test smoke** — `colyseus-room.test.ts`

Sans monter un vrai serveur WS (lourd), tester ce qui est testable en mémoire : que `OyeRoom` instancie un `GameRoom`, que `broadcastViews`/handlers délèguent correctement (on peut tester via un faux `client` minimal, ou se limiter à vérifier que le cœur est bien câblé). **Si tester Colyseus en isolation est trop lourd, se limiter à un test du câblage cœur (déjà couvert par room/session) et documenter que l'intégration WS réelle est validée manuellement** via un script `colyseus-server.ts`.

- [ ] **Step 4 : point d'entrée optionnel** — `colyseus-server.ts` : un petit `main` qui démarre un serveur Colyseus avec `OyeRoom` (pour lancer manuellement : `node`/`tsx`). Documenté dans le README du paquet.

- [ ] **Step 5 : index.ts** — exporter `OyeRoom` (depuis un sous-chemin ou avec une note que ça tire `colyseus`). **Ne PAS** ré-exporter `OyeRoom` depuis l'`index.ts` principal si cela force la dép `colyseus` sur les consommateurs du cœur — préférer un export séparé `@oye/server/colyseus` ou documenter.

- [ ] **Step 6 : test + typecheck + commit**
```bash
npm run -w @oye/server test && npm run -w @oye/server typecheck
git add packages/server/src/colyseus-room.ts packages/server/src/colyseus-server.ts packages/server/src/index.ts packages/server/package.json packages/server/src/colyseus-room.test.ts
git commit -m "feat(server): adaptateur Colyseus (transport WS au-dessus de GameRoom)"
```

---

## Task 5 : Revue finale

- [ ] **Step 1 : suite complète + typecheck**
```bash
npm test && npm run typecheck
```
Attendu : content 21, engine 270, ai 54, server (nouveaux) — tous verts.

- [ ] **Step 2 : revue finale** — sous-agent de revue sur `git diff main..HEAD`, focalisé sur :
  - **ANTI-TRICHE (critique)** : `playerView`/`redactEvent` ne laissent **JAMAIS** fuir la faction/personnage d'un vivant ≠ viewer, ni un event privé d'autrui, ni un champ interne (`rngSeed`, `_…`, `pendingInterrupts`). Re-vérifier la classification de CHAQUE type d'event.
  - **Autorité** : `submitAction` rejette toute action illégale ou hors-tour sans muter l'état ; le cœur est la seule source de vérité.
  - **Bots** : `settle` ne boucle jamais à l'infini (borne) ; ne s'arrête que sur un humain ou la fin ; jamais en attente d'un bot hors borne.
  - **Déterminisme**, qualité du paquet, et le degré d'isolation de la dép Colyseus.

---

## Self-Review (auteur du plan)

- **Couverture objectif :** redaction de vue ✅ (T1), orchestrateur autoritaire ✅ (T2), bots + <7 humains ✅ (T3), transport Colyseus ✅ (T4), revue ✅ (T5). Répond à « serveur autoritaire + vues anti-triche + mélange humains/bots ».
- **Séparation cœur/transport :** le cœur (view+room) est sans dépendance externe et testable à 100 % ; Colyseus est un adaptateur mince. Si l'install Colyseus échoue (réseau), Tasks 1–3 restent un livrable complet.
- **Sécurité d'abord :** la redaction est Task 1, avec un invariant dur testé exhaustivement (anti-fuite faction/personnage des vivants), classification d'events sûre par défaut (#37).
- **Décisions reportées :** le **degré exact** de révélation des actions (#37), le vote public/secret (#38) — défauts sûrs, à valider avec le créateur (cohérent avec la consigne : aucune règle tranchée sans lui).
- **Cohérence types :** `PlayerView`/`PublicPlayer`/`PublicEvent` ; `redactEvent` couvre chaque type d'event ; `GameRoom.submitAction` valide via `enumerateLegalActions`.
- **Pas de placeholder** : code fourni ; `deepEqual` et l'adaptation à l'API Colyseus réelle sont des points d'implémentation explicitement signalés.
