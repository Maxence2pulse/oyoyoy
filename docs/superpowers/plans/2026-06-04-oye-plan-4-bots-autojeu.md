# Plan 4 — Bots & Auto-jeu (`@oye/ai`)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Créer le paquet `packages/ai` (`@oye/ai`) : une interface `Policy` qui choisit une action **légale** pour le joueur dont c'est le tour, une **RandomPolicy** (déterministe, graine), une **HeuristicPolicy** (à base de règles, n'utilisant que l'info légitimement connue du bot), et un **harnais d'auto-jeu** `playGame` (faire jouer une partie complète par des politiques). Permet de jouer à <7 humains (bots qui complètent) et de tester le moteur à grande échelle sans 7 téléphones.

**Architecture :** Le moteur (`@oye/engine`) expose `createGame`/`advance`/`applyAction`/`enumerateLegalActions`/`createRng`. Une `Policy.decide(state, playerId)` renvoie **une** action issue de `enumerateLegalActions(state, playerId)`. Le **GameState contient toute la vérité** (factions cachées comprises) ; pour rester **équitable**, une politique ne lit l'info cachée qu'au travers d'un garde `factionKnownTo(state, playerId, aboutId)` (soi-même, morts — faction révélée §2.5 —, ou info privée reçue dans le `log` : `ORACLE_RESULT`/`FACTION_PEEKED`). La RandomPolicy ignore totalement les factions. Le harnais boucle `applyAction`/`advance` jusqu'à victoire ou borne de pas.

**Tech Stack :** TypeScript 5 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Vitest, ESM (`.js`), monorepo npm workspaces. Nouveau paquet `packages/ai` dépendant de `@oye/engine` + `@oye/content`. Base : branche `feat/plan-4-bots-autojeu` (sur `feat/plan-3d-equipage-heritage`). **291 tests verts** au départ (21 content + 270 engine). Le moteur est **complet** (tout le livret implémenté).

**Décisions de design (défauts annotés — à valider, ajoutées en mémoire `oye-decisions-regles` points 32–35) :**
- **#32 Équité des bots** : une `Policy` ne lit JAMAIS `player.faction` d'un vivant directement ; uniquement via `factionKnownTo` (soi, morts, peeks privés). La RandomPolicy n'utilise aucune info de faction. (La redaction complète de vue par joueur viendra au Plan 5 — serveur.)
- **#33 Modèle « allié/ennemi »** : la HeuristicPolicy traite **même faction = allié**, **faction différente connue = ennemi**, **inconnu = neutre**. Approximation : la nuance Écume Sanglante (« derniers survivants », alliés de circonstance) n'est pas modélisée finement ce plan.
- **#34 Déterminisme** : RandomPolicy/HeuristicPolicy prennent une **graine** ; mêmes graines (politique + partie) ⇒ partie reproductible. Les départages internes du heuristique sont déterministes (ordre de table / id).
- **#35 Auto-jeu** : `playGame` fait jouer **toutes** les places par des politiques (test/solo-sim). Le mélange humains+bots réel est au serveur (Plan 5). Borne de pas (défaut 5000) ; le **stalemate #17** (Gouverneur + 1) peut capper une partie sans vainqueur — `playGame` renvoie `winner: null` dans ce cas (non bloquant ; règle à trancher).

---

## File Structure (nouveau paquet `packages/ai`)

- `packages/ai/package.json` — `@oye/ai`, `type: module`, `main`/`types` = `src/index.ts`, deps `@oye/engine` + `@oye/content`, scripts `test`/`typecheck`.
- `packages/ai/tsconfig.json` — extends `../../tsconfig.base.json`, `rootDir: src`, `noEmit`.
- `packages/ai/vitest.config.ts` — calqué sur `packages/engine/vitest.config.ts`.
- `packages/ai/src/index.ts` — exports publics (`Policy`, `RandomPolicy`, `HeuristicPolicy`, `playGame`, types).
- `packages/ai/src/policy.ts` — interface `Policy`.
- `packages/ai/src/random-policy.ts` — `RandomPolicy`.
- `packages/ai/src/info.ts` — `factionKnownTo`, `classify` (allié/ennemi/inconnu), helpers d'info légitime.
- `packages/ai/src/heuristic-policy.ts` — `HeuristicPolicy`.
- `packages/ai/src/autoplay.ts` — `playGame`.
- Tests : un fichier par unité.

**Patron de test :** créer des parties via `createGame` (depuis `@oye/engine`), piloter via les politiques. Pour les tests d'unité du heuristique, construire des `GameState` ciblés (importer les types depuis `@oye/engine`).

---

## Task 1 : Scaffold du paquet + interface Policy + RandomPolicy

**Files:**
- Create: `packages/ai/package.json`, `packages/ai/tsconfig.json`, `packages/ai/vitest.config.ts`, `packages/ai/src/index.ts`, `packages/ai/src/policy.ts`, `packages/ai/src/random-policy.ts`
- Test: `packages/ai/src/random-policy.test.ts`

**Contexte :** Poser le paquet et la `RandomPolicy` (choisit uniformément parmi les actions légales, déterministe via une graine). C'est la brique de base pour l'auto-jeu et le fuzzing du moteur.

- [ ] **Step 1 : package.json** — `packages/ai/package.json` :
```json
{
  "name": "@oye/ai",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "src/index.ts",
  "types": "src/index.ts",
  "scripts": {
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@oye/engine": "*",
    "@oye/content": "*"
  }
}
```

- [ ] **Step 2 : tsconfig.json + vitest.config.ts** — calqués sur `packages/engine` :
`packages/ai/tsconfig.json` :
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "rootDir": "src", "noEmit": true },
  "include": ["src"]
}
```
`packages/ai/vitest.config.ts` :
```ts
import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['src/**/*.test.ts'] } });
```

- [ ] **Step 3 : interface Policy** — `packages/ai/src/policy.ts` :
```ts
import type { GameState, Action } from '@oye/engine';

/**
 * Une politique de decision : choisit UNE action legale pour le joueur dont
 * c'est le tour (`playerId` = `state.awaiting.playerId`). L'action renvoyee
 * DOIT appartenir a `enumerateLegalActions(state, playerId)`.
 */
export interface Policy {
  decide(state: GameState, playerId: string): Action;
}
```
> Vérifier que `GameState` et `Action` sont bien exportés par `@oye/engine` (`packages/engine/src/index.ts`). Si `Action` n'est pas exporté, l'ajouter à l'export de types du moteur (il l'est déjà : `Action` figure dans l'`export type {…}`).

- [ ] **Step 4 : Test (TDD)** — `random-policy.test.ts`

Cases : (1) `decide` renvoie toujours une action **présente dans** `enumerateLegalActions(state, playerId)` (sur un état avec une requête ABILITY ou VOTE_DECLARE construit via `createGame`+`advance`) ; (2) **déterminisme** : deux `RandomPolicy(42)` produisent la même séquence de choix sur la même séquence d'états ; (3) graines différentes ⇒ (en général) choix différents au moins une fois ; (4) lève une erreur claire si `enumerateLegalActions` est vide (ne devrait pas arriver — défensif).

- [ ] **Step 5 : RandomPolicy** — `packages/ai/src/random-policy.ts` :
```ts
import { enumerateLegalActions, createRng } from '@oye/engine';
import type { GameState, Action } from '@oye/engine';
import type { Policy } from './policy.js';
import type { Rng } from '@oye/engine'; // si Rng n'est pas exporte, utiliser le type retour de createRng

/** Politique aleatoire deterministe : choisit uniformement parmi les actions legales. */
export class RandomPolicy implements Policy {
  private readonly rng: ReturnType<typeof createRng>;
  constructor(seed: number) { this.rng = createRng(seed); }
  decide(state: GameState, playerId: string): Action {
    const actions = enumerateLegalActions(state, playerId);
    if (actions.length === 0) throw new Error(`Aucune action legale pour ${playerId} (etat incoherent)`);
    return actions[this.rng.int(actions.length)]!;
  }
}
```
> `Rng`/`createRng` viennent de `@oye/engine`. Si le type `Rng` n'est pas exporté, utiliser `ReturnType<typeof createRng>` (comme ci-dessus) — pas besoin d'importer `Rng`. Retirer l'import `Rng` s'il n'existe pas.

- [ ] **Step 6 : index.ts** — exporter `Policy`, `RandomPolicy` :
```ts
export type { Policy } from './policy.js';
export { RandomPolicy } from './random-policy.js';
```

- [ ] **Step 7 : test + typecheck + commit**
```bash
npm run -w @oye/ai test && npm run -w @oye/ai typecheck
git add packages/ai/package.json packages/ai/tsconfig.json packages/ai/vitest.config.ts packages/ai/src/index.ts packages/ai/src/policy.ts packages/ai/src/random-policy.ts packages/ai/src/random-policy.test.ts
git commit -m "feat(ai): paquet @oye/ai — interface Policy + RandomPolicy deterministe"
```
> Lancer aussi `npm test` (tous workspaces) pour confirmer que le nouveau paquet s'intègre sans casser engine/content. Lancer `npm install` d'abord si le workspace `@oye/ai` n'est pas reconnu (le lien de workspace doit se créer).

---

## Task 2 : Harnais d'auto-jeu `playGame`

**Files:**
- Create: `packages/ai/src/autoplay.ts`
- Modify: `packages/ai/src/index.ts`
- Test: `packages/ai/src/autoplay.test.ts`

**Contexte :** Faire jouer une partie complète par des politiques, jusqu'à victoire ou borne de pas. Réutilisable pour les tests d'intégration et la simulation solo.

- [ ] **Step 1 : Test (TDD)** — `autoplay.test.ts`

Cases : (1) `playGame` avec des `RandomPolicy` à n=7 (graine fixe) **se termine** (winner non-null) ou atteint la borne, sans jamais lever d'erreur ; (2) **invariants** en fin : or ∈ [0,max] pour tous ; (3) **déterminisme** : deux exécutions mêmes graines (parties + politiques) ⇒ même `winner` et même nb de pas ; (4) à n=7 sur plusieurs graines (ex. 5), aucune partie ne lève d'exception et la plupart convergent (asserter `steps < maxSteps` pour au moins, disons, la majorité — ou simplement qu'aucune n'échoue). Importer `createGame`/types depuis `@oye/engine`.

- [ ] **Step 2 : `autoplay.ts`** :
```ts
import { createGame, advance, applyAction, enumerateLegalActions } from '@oye/engine';
import type { GameState, GameConfig, Faction } from '@oye/engine';
import type { Policy } from './policy.js';

export interface PlayResult {
  state: GameState;
  steps: number;
  winner: Faction | null;
}

/**
 * Joue une partie complete : a chaque point d'attente, la politique du joueur
 * concerne choisit une action ; quand aucune action n'est attendue mais la
 * partie continue (frontiere de phase), on `advance`. S'arrete a la victoire,
 * la phase TERMINE, ou la borne de pas (stalemate #17 possible -> winner null).
 */
export function playGame(
  config: GameConfig,
  policyFor: (playerId: string) => Policy,
  opts: { maxSteps?: number } = {},
): PlayResult {
  const maxSteps = opts.maxSteps ?? 5000;
  let state = advance(createGame(config));
  let steps = 0;
  for (; steps < maxSteps && !state.winner; steps++) {
    if (!state.awaiting) { state = advance(state); continue; }
    const pid = state.awaiting.playerId;
    const action = policyFor(pid).decide(state, pid);
    // Garde-fou : l'action doit etre legale (sinon la politique a un bug).
    state = applyAction(state, action).state;
  }
  return { state, steps, winner: state.winner };
}
```
> Note : `applyAction` valide déjà l'action côté moteur (il lèvera si l'action est illégale) ; la politique est censée renvoyer une action légale.

- [ ] **Step 3 : index.ts** — exporter `playGame`, `PlayResult`.

- [ ] **Step 4 : test + typecheck + commit**
```bash
npm run -w @oye/ai test && npm run -w @oye/ai typecheck
git add packages/ai/src/autoplay.ts packages/ai/src/index.ts packages/ai/src/autoplay.test.ts
git commit -m "feat(ai): harnais d'auto-jeu playGame (politiques -> partie complete)"
```

---

## Task 3 : Info légitime — `factionKnownTo` + classification

**Files:**
- Create: `packages/ai/src/info.ts`
- Modify: `packages/ai/src/index.ts`
- Test: `packages/ai/src/info.test.ts`

**Contexte :** Le garde d'équité (#32). Une politique ne connaît la faction d'un autre que si : c'est elle-même, le joueur est **mort** (faction révélée §2.5), ou elle a reçu une **info privée** (`ORACLE_RESULT`/`FACTION_PEEKED` dans `state.log` avec `playerId === moi` et `aboutId === cible`).

- [ ] **Step 1 : Test (TDD)** — `info.test.ts`

Cases : (1) `factionKnownTo(s, me, me)` = ma faction ; (2) un joueur **mort** → sa faction (connue de tous) ; (3) un vivant sans info → `null` ; (4) après un `ORACLE_RESULT {playerId: me, aboutId: x, faction: F}` dans le log → `factionKnownTo(s, me, x) === F` ; (5) un `ORACLE_RESULT` adressé à un AUTRE joueur (`playerId !== me`) ne me renseigne PAS (`null`) ; (6) idem `FACTION_PEEKED` ; (7) `classify(s, me, x)` renvoie `'ALLY'` si même faction connue, `'ENEMY'` si faction connue différente, `'UNKNOWN'` sinon. Construire un `GameState` à la main avec `log` peuplé.

- [ ] **Step 2 : `info.ts`** :
```ts
import type { GameState, Faction } from '@oye/engine';

/**
 * Faction de `aboutId` LEGITIMEMENT connue de `playerId`, ou null.
 * Sources : soi-meme ; joueur mort (faction revelee, §2.5) ; info privee recue
 * dans le journal (ORACLE_RESULT / FACTION_PEEKED adressee a `playerId`).
 * N'expose JAMAIS la faction cachee d'un vivant non observe (equite #32).
 */
export function factionKnownTo(state: GameState, playerId: string, aboutId: string): Faction | null {
  const about = state.players.find((p) => p.id === aboutId);
  if (!about) return null;
  if (aboutId === playerId) return about.faction; // soi-meme
  if (!about.alive) return about.faction;          // mort -> faction revelee
  // Info privee : un event d'inspection adresse a moi sur cette cible.
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i]!;
    if ((e.type === 'ORACLE_RESULT' || e.type === 'FACTION_PEEKED') && e.playerId === playerId && e.aboutId === aboutId) {
      return e.faction;
    }
  }
  return null;
}

export type Relation = 'ALLY' | 'ENEMY' | 'UNKNOWN';

/** Relation supposee de `aboutId` vis-a-vis de `playerId`, selon l'info connue. */
export function classify(state: GameState, playerId: string, aboutId: string): Relation {
  if (aboutId === playerId) return 'ALLY';
  const me = state.players.find((p) => p.id === playerId);
  const known = factionKnownTo(state, playerId, aboutId);
  if (!me || known === null) return 'UNKNOWN';
  return known === me.faction ? 'ALLY' : 'ENEMY';
}
```
> Les events `ORACLE_RESULT`/`FACTION_PEEKED` portent bien `{playerId, aboutId, faction}` (cf. `types.ts`). Le narrowing TS sur `e.type` donne accès à `faction`.

- [ ] **Step 3 : index.ts** — exporter `factionKnownTo`, `classify`, `Relation`.
- [ ] **Step 4 : test + typecheck + commit**
```bash
npm run -w @oye/ai test && npm run -w @oye/ai typecheck
git add packages/ai/src/info.ts packages/ai/src/index.ts packages/ai/src/info.test.ts
git commit -m "feat(ai): info legitime des bots (factionKnownTo + classify)"
```

---

## Task 4 : HeuristicPolicy

**Files:**
- Create: `packages/ai/src/heuristic-policy.ts`
- Modify: `packages/ai/src/index.ts`
- Test: `packages/ai/src/heuristic-policy.test.ts`

**Contexte :** Politique à base de règles, n'utilisant que l'info légitime (`classify`/`factionKnownTo`) + l'état public (or, vivant, île, votes). Elle traite chaque type d'action légale par des heuristiques simples et **déterministes** (départage par ordre de table/id), avec une graine pour les choix réellement arbitraires.

**Règles par type de requête** (toutes choisissent parmi `enumerateLegalActions` ; à défaut de cible privilégiée, prendre la 1re action légale déterministe ou passer) :

- [ ] **Step 1 : Test (TDD)** — `heuristic-policy.test.ts`

Cases (chacun construit un état ciblé) : (1) `decide` renvoie TOUJOURS une action légale (sur divers types de requête) ; (2) **offensif** (Flibustier) avec un ennemi connu vivant → cible cet ennemi (pas un allié connu) ; (3) Flibustier sans ennemi connu → passe (ABILITY_SKIP) plutôt que tirer un allié/neutre (éviter l'auto-sabotage) ; (4) **Médecin** → soigne l'allié connu (ou soi) le plus bas en or ; (5) **Oracle** → inspecte un joueur **inconnu** (pas un déjà-connu) ; (6) **vote** (`VOTE_DECLARE`) → vote `willVote:true` s'il y a une cible votable ennemie connue et l'or > coût ; sinon décline ; (7) `VOTE_TARGET` → cible un ennemi connu, sinon la 1re cible légale ; (8) **offres passives réactives** : Ange Gardien ressuscite un allié connu (si solvable), Capitaine prend au tueur, Croque-Mort n'a pas de choix (auto), Pirate Vengeur frappe un ennemi connu sinon le plus riche ; SKIP par défaut si rien d'utile ; (9) **Équipage Maudit** (mort) : Offrande à un allié connu, Marque à un ennemi connu, sinon PASS ; (10) déterminisme : même graine ⇒ mêmes choix.

- [ ] **Step 2 : `heuristic-policy.ts`** — squelette + règles :
```ts
import { enumerateLegalActions, createRng } from '@oye/engine';
import type { GameState, Action } from '@oye/engine';
import type { Policy } from './policy.js';
import { classify } from './info.js';

export class HeuristicPolicy implements Policy {
  private readonly rng: ReturnType<typeof createRng>;
  constructor(seed: number) { this.rng = createRng(seed); }

  decide(state: GameState, playerId: string): Action {
    const actions = enumerateLegalActions(state, playerId);
    if (actions.length === 0) throw new Error(`Aucune action legale pour ${playerId}`);
    const picked = this.pick(state, playerId, actions);
    return picked ?? this.fallback(actions);
  }

  /** Repli deterministe : prefere un SKIP/PASS/decline s'il existe, sinon la 1re action. */
  private fallback(actions: Action[]): Action {
    const passLike = actions.find((a) =>
      a.type === 'ABILITY_SKIP' || a.type === 'PASSIVE_SKIP' || a.type === 'EQUIPAGE_PASS'
      || a.type === 'MOINE_SKIP' || a.type === 'MARCHAND_SKIP' || a.type === 'HERITAGE_SKIP'
      || a.type === 'DEMOISELLE_DECLINE'
      || (a.type === 'VOTE_DECLARE' && a.willVote === false)
      || (a.type === 'NAVIGATEUR_DECISION' && a.redraw === false));
    return passLike ?? actions[0]!;
  }

  /** Heuristique principale : renvoie l'action choisie, ou null pour deleguer au repli. */
  private pick(state: GameState, me: string, actions: Action[]): Action | null {
    const isEnemy = (id: string) => classify(state, me, id) === 'ENEMY';
    const isAlly = (id: string) => classify(state, me, id) === 'ALLY';
    const gold = (id: string) => state.players.find((p) => p.id === id)?.gold ?? 0;

    // 1) Capacites offensives : viser un ennemi connu ; sinon ne pas tirer un allie -> repli (SKIP).
    const flib = actions.filter((a): a is Extract<Action, { type: 'FLIBUSTIER_SHOOT' }> => a.type === 'FLIBUSTIER_SHOOT');
    if (flib.length) {
      const target = flib.filter((a) => isEnemy(a.targetId)).sort((x, y) => gold(y.targetId) - gold(x.targetId))[0];
      return target ?? null; // pas d'ennemi connu -> repli SKIP
    }
    const gov = actions.filter((a): a is Extract<Action, { type: 'GOUVERNEUR_ACTION' }> => a.type === 'GOUVERNEUR_ACTION');
    if (gov.length) {
      const drainEnemy = gov.filter((a) => a.mode === 'DRAIN' && a.targetId && isEnemy(a.targetId))
        .sort((x, y) => gold(y.targetId!) - gold(x.targetId!))[0];
      const gain = gov.find((a) => a.mode === 'GAIN');
      return drainEnemy ?? gain ?? null;
    }
    const cano = actions.filter((a): a is Extract<Action, { type: 'CANONNIERE_FIRE' }> => a.type === 'CANONNIERE_FIRE');
    if (cano.length) {
      // Trio maximisant les ennemis connus touches ; sinon repli SKIP.
      const best = cano.map((a) => ({ a, score: a.targetIds.filter(isEnemy).length - a.targetIds.filter(isAlly).length }))
        .sort((x, y) => y.score - x.score)[0];
      return best && best.score > 0 ? best.a : null;
    }
    const vol = actions.filter((a): a is Extract<Action, { type: 'VOLEUSE_STEAL' }> => a.type === 'VOLEUSE_STEAL');
    if (vol.length) {
      return vol.find((a) => isEnemy(a.fromId)) ?? null;
    }

    // 2) Soin : allie (ou soi) le plus bas en or.
    const heal = actions.filter((a): a is Extract<Action, { type: 'MEDECIN_HEAL' }> => a.type === 'MEDECIN_HEAL');
    if (heal.length) {
      const allies = heal.filter((a) => a.targetId === me || isAlly(a.targetId));
      return allies.sort((x, y) => gold(x.targetId) - gold(y.targetId))[0] ?? heal.find((a) => a.targetId === me) ?? null;
    }

    // 3) Oracle : inspecter un inconnu.
    const oracle = actions.filter((a): a is Extract<Action, { type: 'ORACLE_INSPECT' }> => a.type === 'ORACLE_INSPECT');
    if (oracle.length) {
      return oracle.find((a) => classify(state, me, a.targetId) === 'UNKNOWN') ?? oracle[0] ?? null;
    }

    // 4) Cache-Sang : proteger un allie connu (ou soi si propose) ; sinon repli.
    const protect = actions.filter((a): a is Extract<Action, { type: 'CACHE_SANG_PROTECT' }> => a.type === 'CACHE_SANG_PROTECT');
    if (protect.length) return protect.find((a) => isAlly(a.targetId)) ?? null;

    // 5) Vote : declarer vouloir voter s'il existe une cible votable ennemie connue.
    const declareYes = actions.find((a) => a.type === 'VOTE_DECLARE' && a.willVote === true);
    if (declareYes) {
      const hasEnemyTarget = state.players.some((p) => p.alive && isEnemy(p.id));
      return hasEnemyTarget ? declareYes : null; // sinon repli -> decline
    }
    const voteTargets = actions.filter((a): a is Extract<Action, { type: 'VOTE_TARGET' }> => a.type === 'VOTE_TARGET');
    if (voteTargets.length) {
      return voteTargets.filter((a) => isEnemy(a.targetId)).sort((x, y) => gold(y.targetId) - gold(x.targetId))[0]
        ?? voteTargets[0] ?? null;
    }
    const tiebreak = actions.filter((a): a is Extract<Action, { type: 'GOUVERNEUR_TIEBREAK' }> => a.type === 'GOUVERNEUR_TIEBREAK');
    if (tiebreak.length) return tiebreak.find((a) => isEnemy(a.targetId)) ?? tiebreak[0] ?? null;

    // 6) Offres passives reactives.
    const angeRevive = actions.find((a) => a.type === 'ANGE_GARDIEN_REVIVE');
    if (angeRevive && angeRevive.type === 'ANGE_GARDIEN_REVIVE' && isAlly(angeRevive.deadId)) return angeRevive;
    const capTake = actions.find((a) => a.type === 'CAPITAINE_TAKE');
    if (capTake) return capTake; // prendre 1 or au tueur est toujours bon
    const pvStrike = actions.filter((a): a is Extract<Action, { type: 'PIRATE_VENGEUR_STRIKE' }> => a.type === 'PIRATE_VENGEUR_STRIKE');
    if (pvStrike.length) {
      return pvStrike.filter((a) => isEnemy(a.targetId)).sort((x, y) => gold(y.targetId) - gold(x.targetId))[0]
        ?? pvStrike.sort((x, y) => gold(y.targetId) - gold(x.targetId))[0] ?? null;
    }
    const banquier = actions.find((a) => a.type === 'BANQUIER_GAIN');
    if (banquier) return banquier; // +1 or (sacrifie le vote) : acceptable par defaut

    // 7) Equipage Maudit : Offrande a un allie, Marque a un ennemi, sinon PASS.
    const offrande = actions.filter((a): a is Extract<Action, { type: 'EQUIPAGE_OFFRANDE' }> => a.type === 'EQUIPAGE_OFFRANDE');
    const marque = actions.filter((a): a is Extract<Action, { type: 'EQUIPAGE_MARQUE' }> => a.type === 'EQUIPAGE_MARQUE');
    const enemyMarque = marque.find((a) => isEnemy(a.targetId));
    if (enemyMarque) return enemyMarque;
    const allyOffrande = offrande.find((a) => isAlly(a.targetId));
    if (allyOffrande) return allyOffrande;

    // 8) Heritage : leguer a un allie vivant si possible (sinon repli SKIP).
    const bequest = actions.filter((a): a is Extract<Action, { type: 'HERITAGE_BEQUEST' }> => a.type === 'HERITAGE_BEQUEST');
    if (bequest.length) return bequest.find((a) => isAlly(a.receiverId)) ?? null;

    return null; // deleguer au repli (SKIP/PASS/decline/1re action)
  }
}
```
> ⚠️ L'implémenteur doit **adapter** ce squelette à la signature réelle des actions (vérifier chaque `type`/champ dans `types.ts`). La graine `rng` n'est utilisée que si un vrai départage aléatoire est requis (sinon tout est déterministe par tri) — la garder pour l'interface et un éventuel bris d'égalité aléatoire ; si inutilisée, **la retirer** pour éviter le code mort (mais garder le constructeur `seed` pour l'uniformité d'API — ou documenter). Décider à l'implémentation.

- [ ] **Step 2bis** : si `rng` reste inutilisé, soit l'employer pour départager les égalités finales (`actions[this.rng.int(...)]`), soit retirer le champ et accepter un constructeur `seed` ignoré (documenté). Préférer **l'employer pour le bris d'égalité du repli** afin d'éviter des bots trop prévisibles.

- [ ] **Step 3 : index.ts** — exporter `HeuristicPolicy`.
- [ ] **Step 4 : test + typecheck + commit**
```bash
npm run -w @oye/ai test && npm run -w @oye/ai typecheck
git add packages/ai/src/heuristic-policy.ts packages/ai/src/index.ts packages/ai/src/heuristic-policy.test.ts
git commit -m "feat(ai): HeuristicPolicy (decisions par regles, info legitime)"
```

---

## Task 5 : Intégration (auto-jeu multi-graines) + revue finale

**Files:**
- Create: `packages/ai/src/integration.test.ts`

**Contexte :** Valider que des parties complètes pilotées par Random et par Heuristic **convergent** majoritairement sans erreur, respectent les invariants, et que le Heuristic n'est pas absurde (ex. ne s'auto-élimine pas plus que le Random).

- [ ] **Step 1 : Test** — `integration.test.ts`

Cases : (1) à n=7 et n=12, sur 10 graines, `playGame` avec **RandomPolicy** ne lève jamais et respecte les invariants finaux (or ∈ [0,max]) ; compter combien convergent (winner non-null) — asserter qu'au moins la majorité converge sous la borne (le reste = stalemate #17, accepté) ; (2) idem avec **HeuristicPolicy** ; (3) **sanity heuristique** : sur les graines convergentes, le taux de parties terminées par le Heuristic ≥ celui du Random (ou au moins non catastrophiquement pire) — formuler une assertion robuste et non fragile (ex. « le Heuristic converge sur ≥ autant de graines que le Random − 1 ») ; (4) déterminisme global (mêmes graines ⇒ même résultat). Garder les bornes raisonnables (maxSteps 5000).
> Si une assertion de « qualité » s'avère fragile, la remplacer par une assertion robuste (pas de crash + invariants + convergence majoritaire) et documenter. Ne pas figer un comportement aléatoire fragile.

- [ ] **Step 2 : suite complète du monorepo + typecheck**
```bash
npm test && npm run typecheck
```
Attendu : `@oye/content` (21), `@oye/engine` (270), `@oye/ai` (nouveaux) — tous verts.

- [ ] **Step 3 : commit**
```bash
git add packages/ai/src/integration.test.ts
git commit -m "test(ai): integration auto-jeu (Random & Heuristic, multi-graines)"
```

- [ ] **Step 4 : revue finale** — sous-agent de revue sur `git diff feat/plan-3d-equipage-heritage..HEAD`, focalisé sur : **équité** (aucune politique ne lit `player.faction` d'un vivant hors `factionKnownTo`), légalité (toute action renvoyée est dans `enumerateLegalActions`), déterminisme, robustesse de l'auto-jeu (pas de boucle infinie : borne + garde interne d'`advance`), et qualité du paquet (structure, exports, tsconfig/vitest cohérents).

---

## Self-Review (auteur du plan)

- **Couverture objectif :** RandomPolicy ✅ (T1), auto-jeu ✅ (T2), info légitime ✅ (T3), HeuristicPolicy ✅ (T4), intégration ✅ (T5). Répond à « IA pour jouer à <7 joueurs + tester sans 7 téléphones ».
- **Équité (#32)** : le seul accès aux factions des vivants passe par `factionKnownTo` ; à vérifier en revue (grep `\.faction` dans `heuristic-policy.ts` ne doit apparaître que via `info.ts`). La RandomPolicy n'utilise aucune faction.
- **Cohérence des types :** `Policy.decide` renvoie une `Action` du moteur ; les `Extract<Action, {type:...}>` doivent matcher les vrais champs (à valider contre `types.ts` à l'implémentation).
- **Déterminisme (#34)** : graines sur les politiques ; tris déterministes ; bris d'égalité via `rng` si conservé.
- **Stalemate #17** : `playGame` peut renvoyer `winner: null` (capé) — non bloquant ; règle à trancher (mémoire). Avec des bots qui jouent les offensives, la convergence est attendue dans la grande majorité des cas (contrairement au bot 100 % SKIP du golden).
- **Pas de placeholder** : code fourni ; le squelette heuristique est explicitement « à adapter aux signatures réelles » (jugement d'implémentation, pas un TODO de logique manquante).
