# Plan 3c — Passifs de phase & permanents (7 passifs)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Implémenter les 7 passifs **liés aux phases / permanents** : Mendiante (gain début Navigation), Amiral (immunité voisins, permanent), Moine des Récifs (don d'or, fenêtre Navigation), Demoiselle (vol pour voter, Planche), Cartographe (choix d'Île à la Découverte), Navigateur (re-tirage d'Île), Marchand (échange de Carte Personnage négocié, Navigation).

**Architecture :** Contrairement aux passifs **réactifs** du Plan 3b (déclenchés par des événements via la file `pendingInterrupts`), ces passifs sont **déclenchés par des moments de phase**. On les modélise donc par des **requêtes `awaiting` dédiées posées par la machine de phases** (comme les requêtes `ABILITY` posées par `scanCallOrder`), et non par la file d'interruptions. Deux d'entre eux (Cartographe, Navigateur) imposent de **différer l'application de l'effet de la Carte Île** : on sépare la *révélation* (tirage + `currentIsland`, sans effet) de l'*application de l'effet*, pour permettre le choix/re-tirage avant que l'effet ne résolve. L'Amiral est purement des **gardes** (aucune requête). La Demoiselle s'intègre au flux de vote. Mendiante est un gain **inline déterministe**.

**Tech Stack :** TypeScript 5 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Vitest, ESM (`.js`), monorepo npm. Paquet : `packages/engine`. Base : branche `feat/plan-3c-passifs-phase` (sur `feat/plan-3b-passifs-reactifs`). **205 tests verts** au départ (184 engine + 21 content).

**Décisions de design (défauts annotés — à valider, ajoutées en mémoire `oye-decisions-regles` points 18–24) :**
- **Mendiante** : à l'entrée de NAVIGATION, chaque Mendiante vivante à **≤2 or** reçoit **+2** (inline, déterministe, une fois/tour, via `changeGold` GAIN).
- **Amiral** : ses **deux voisins immédiats** (sièges) ne peuvent ni le **cibler par une capacité** ni le **voter**. Les autres joueurs ne sont pas affectés. (Pas de double-sens : c'est l'Amiral qui est protégé *de* ses voisins.)
- **Moine des Récifs** : « à tout moment » modélisé par une **fenêtre de don à l'entrée de NAVIGATION** (avant l'appel du Jour) : choisir un bénéficiaire + un montant (0 = passer). La clause « pas pour empêcher une mort imminente » **n'est pas vérifiée** par le moteur (sociale). Transfert **NEUTRAL**.
- **Demoiselle** : en Phase Planche, si c'est son tour de déclarer et qu'elle a **≤ coût du vote** (ne peut payer), on lui propose de **voler 1 or** à un joueur ayant **≥2** pour financer son vote, puis elle vote. Sans cible de vol valide, elle décline normalement. (Réconcilie la tension « il faut > coût pour voter ».)
- **Cartographe** : à la Découverte, s'il est vivant, on tire **2 candidats distincts** et il en **choisit 1** (l'autre est « remis dessous » = **no-op**, pas de deck persistant — cf. point ouvert #2). Effet appliqué après le choix.
- **Navigateur** : juste après la révélation (et **avant** que l'effet ne résolve), s'il est vivant et a **>1 or**, on lui propose de **payer 1 or pour re-tirer** une Carte Île (un seul re-tirage/tour). Payer 1 ne peut pas le tuer (seuil >1, cohérent avec le vote).
- **Effet d'Île différé** : l'effet de la Carte Île n'est appliqué qu'**après** les décisions Cartographe + Navigateur. Quand **ni** Cartographe **ni** Navigateur n'est présent/vivant, le comportement reste **identique** à l'actuel (tirage + effet dans la même passe d'`advance`, 1er tirage RNG inchangé → aucune régression des tests existants).
- **Marchand** : à l'entrée de NAVIGATION (après le Moine), s'il est vivant, on lui propose de **désigner une cible + un montant d'or** (ou passer) ; la cible **accepte ou refuse** ; si accepté, l'or est transféré (Marchand→cible, NEUTRAL) et les **Cartes Personnage sont échangées**. La nouvelle capacité est utilisable « ce tour » via l'appel normal du Jour/Nuit (l'échange ayant lieu avant le scan). Le Gouverneur n'est pas échangeable (cohérent avec le Singe).

---

## File Structure

- `packages/engine/src/types.ts` — **Modify** : nouvelles `ActionRequest` (CARTOGRAPHE_CHOOSE, NAVIGATEUR_REDRAW, MOINE_GIVE, MARCHAND_OFFER, MARCHAND_RESPOND, DEMOISELLE_STEAL) ; nouvelles `Action` (et variantes SKIP) ; nouveaux `GameEvent` ; champs internes `GameState` (`_islandStage`, `_islandCandidates`, `_naviIndex`).
- `packages/engine/src/phase-passives.ts` — **Create** : logique des passifs de phase (révélation/choix d'Île, fenêtre Navigation Moine+Marchand, helpers de validation/énumération/application), pour ne pas gonfler `phases.ts`.
- `packages/engine/src/phases.ts` — **Modify** : `drawIsland` scindé en `revealIsland` + `applyRevealedIsland` ; sous-machine DECOUVERTE (Cartographe/Navigateur) ; hook d'entrée NAVIGATION (Mendiante inline + scan Moine/Marchand).
- `packages/engine/src/voting.ts` — **Modify** : intégration Demoiselle dans `promptNext`/déclaration.
- `packages/engine/src/abilities.ts` — **Modify** : garde Amiral (cible interdite aux voisins) dans `applyAbility` + `enumerateAbilityActions`.
- `packages/engine/src/board.ts` — **Read** (`neighbors`).
- `packages/engine/src/actions.ts` — **Modify** : routage des nouvelles actions ; `enumerateLegalActions` pour les nouvelles requêtes.
- `packages/engine/src/index.ts` — **Modify** : exports de types si utile.
- Tests : un fichier par passif + golden mis à jour.

**Patron de test commun :** calquer le style des fichiers voisins (`phases.test.ts`, `medecin.test.ts`, `voting.test.ts`, `capitaine.test.ts`). Construire des `GameState` à la main (helper `P(id, character, gold, maxGold)`), réinitialiser `s.islandMods = defaultIslandMods()` pour isoler, piloter via `applyAction`/`advance`/`enumerateLegalActions`.

---

## Task 1 : Mendiante (gain à l'entrée de Navigation)

**Files:**
- Modify: `packages/engine/src/phases.ts`
- Create: `packages/engine/src/phase-passives.ts`
- Modify: `packages/engine/src/types.ts` (event)
- Test: `packages/engine/src/mendiante.test.ts`

**Contexte :** « Début de Navigation : si ≤2 or, reçoit 2 or. » Déterministe, sans choix, une fois par tour. On l'applique à l'entrée de NAVIGATION, avant le scan du Jour. Cette tâche crée aussi `phase-passives.ts` (qui accueillera Moine/Marchand/Cartographe/Navigateur ensuite) et le **point d'entrée NAVIGATION**.

- [ ] **Step 1 : event**

Dans `types.ts`, ajouter à `GameEvent` (réutilise `PASSIVE_TRIGGERED` existant si présent — sinon ajouter) : aucun nouvel event nécessaire si `PASSIVE_TRIGGERED { passive: CharacterId; playerId }` existe déjà (il existe depuis le Plan 3b). On réutilise `PASSIVE_TRIGGERED` + `GOLD_CHANGED`.

- [ ] **Step 2 : Test (TDD)** — `mendiante.test.ts`

Cases : (1) à l'entrée de NAVIGATION, une Mendiante à 1 or passe à 3 (+2) et émet `PASSIVE_TRIGGERED {passive:'mendiante'}` ; (2) une Mendiante à 2 or → 4 ; (3) une Mendiante à 3 or → inchangée (pas d'effet) ; (4) deux Mendiantes... (une seule par roster, mais tester 2 dans un état construit) chacune ≤2 reçoit +2 ; (5) le gain respecte le plafond (Mendiante à 6, maxGold 7, seuil ≤2 non rempli → pas d'effet ; pour tester le plafond, mettre maxGold bas). Construire un état `phase='DECOUVERTE'` round 2 currentIsland posé, puis `advance` jusqu'à NAVIGATION, ou un helper qui appelle directement `applyNavigationStartPassives`.

- [ ] **Step 3 : `phase-passives.ts`** — créer avec :

```ts
// packages/engine/src/phase-passives.ts
import type { GameState, GameEvent } from './types.js';
import { changeGold } from './gold.js';

/**
 * Effets deterministes appliques a l'ENTREE de la Phase Navigation, avant l'appel
 * du Jour. Mendiante : chaque porteuse vivante a <=2 or recoit +2.
 * (Moine/Marchand viennent comme fenetres interactives, taches ulterieures.)
 */
export function applyNavigationStartGains(s: GameState, events: GameEvent[]): void {
  for (const m of s.players.filter((p) => p.alive && p.character === 'mendiante' && p.gold <= 2)) {
    changeGold(s, m, +2, events, 'GAIN');
    events.push({ type: 'PASSIVE_TRIGGERED', passive: 'mendiante', playerId: m.id });
  }
}
```

- [ ] **Step 4 : brancher à l'entrée de NAVIGATION (`phases.ts`)**

L'entrée de NAVIGATION se fait via `enter(s, 'NAVIGATION')` aux deux endroits (DECOUVERTE case + skipNavigation case n'entre pas en NAVIGATION). On veut appliquer le gain **une seule fois** par tour, à la transition DECOUVERTE→NAVIGATION. Dans le `case 'DECOUVERTE'`, juste avant `enter(s, 'NAVIGATION')` :
```ts
import { applyNavigationStartGains } from './phase-passives.js';
// ...
case 'DECOUVERTE': {
  if (s.currentIsland === null) drawIsland(s);
  applyNavigationStartGains(s, s.log);
  enter(s, 'NAVIGATION');
  break;
}
```
> Note : `skipNavigation` (Vents contraires) saute la Navigation → la Mendiante ne reçoit alors rien ce tour (cohérent : pas de Phase Navigation). C'est voulu.

- [ ] **Step 5 : test + typecheck + commit**
```bash
npm run -w @oye/engine test mendiante && npm run -w @oye/engine typecheck
git add packages/engine/src/phase-passives.ts packages/engine/src/phases.ts packages/engine/src/mendiante.test.ts
git commit -m "feat(engine): passif Mendiante (+2 or si <=2 a l'entree de Navigation)"
```
> Lancer aussi la suite complète : aucune régression (baseline 184 engine).

---

## Task 2 : Amiral (immunité aux capacités et votes de ses voisins)

**Files:**
- Modify: `packages/engine/src/abilities.ts` (`applyAbility` validation + `enumerateAbilityActions`)
- Modify: `packages/engine/src/voting.ts` (`isVotableTarget`)
- Create: `packages/engine/src/amiral.test.ts`

**Contexte :** « Immunisé aux capacités **et aux votes** de ses deux voisins immédiats. » Les 2 voisins de siège de l'Amiral ne peuvent pas le cibler par une capacité ni le voter. Les autres joueurs le peuvent. Helper partagé : `isNeighborOfAmiral(s, actorId, amiralId)`.

- [ ] **Step 1 : helper d'immunité** — dans `board.ts`, ajouter :
```ts
/** Vrai si `actorId` est l'un des deux voisins immediats de `targetId`. */
export function areNeighbors(s: GameState, actorId: string, targetId: string): boolean {
  const [left, right] = neighbors(s, targetId);
  return actorId === left || actorId === right;
}

/** Vrai si `targetId` est un Amiral vivant immunise vis-a-vis de `actorId` (son voisin). */
export function amiralImmuneFrom(s: GameState, actorId: string, targetId: string): boolean {
  const target = s.players.find((p) => p.id === targetId);
  if (!target || target.character !== 'amiral' || !target.alive) return false;
  return areNeighbors(s, actorId, targetId);
}
```

- [ ] **Step 2 : Test (TDD)** — `amiral.test.ts`

Cases : (1) un voisin gauche de l'Amiral ne peut pas le cibler (Flibustier voisin → `enumerateAbilityActions` n'inclut pas l'Amiral ; `applyAbility` rejette le tir sur l'Amiral) ; (2) un **non-voisin** PEUT cibler l'Amiral (Flibustier non adjacent → l'Amiral est dans les cibles, le tir passe) ; (3) un voisin ne peut pas **voter** l'Amiral (`isVotableTarget(s, voisin, amiral)` = false) ; (4) un non-voisin peut voter l'Amiral ; (5) l'Amiral peut être ciblé/voté par tous **sauf** ses 2 voisins. Construire des états où les sièges sont contrôlés (l'ordre `s.players` = sièges).

- [ ] **Step 3 : garde dans `enumerateAbilityActions` (`abilities.ts`)**

Pour chaque capacité ciblant un autre joueur, exclure l'Amiral si l'acteur en est voisin. Le plus simple : un filtre commun appliqué aux cibles candidates. Ajouter en tête de la construction des `aliveOthers` un filtre :
```ts
import { amiralImmuneFrom } from './board.js';
// ...
const aliveOthers = s.players.filter((p) => p.alive && p.id !== me && !amiralImmuneFrom(s, me, p.id));
```
> Vérifier chaque cas du switch qui itère des cibles : `flibustier`, `gouverneur` (DRAIN), `oracle`, `singe`, `cache_sang`, `sorciere`, `sirene`, `voleuse` (fromId), `canonniere` (trios — exclure les trios contenant l'Amiral si l'acteur en est voisin), `medecin` (soigne — bénéfique, **non bloqué** : l'immunité concerne les capacités hostiles ? Le livret dit « immunisé aux capacités » sans distinguer. **Décision : bloquer TOUTES les capacités d'un voisin ciblant l'Amiral**, y compris bénéfiques, par simplicité et fidélité littérale — annoté #20). Donc le filtre `aliveOthers` s'applique partout, y compris au Médecin et à la Canonnière (filtrer les trios contenant un Amiral-voisin-immunisé).

Pour la Canonnière, filtrer après `contiguousTriosExcluding` :
```ts
case 'canonniere':
  for (const trio of contiguousTriosExcluding(s, me)) {
    if (trio.some((id) => amiralImmuneFrom(s, me, id))) continue;
    actions.push({ type: 'CANONNIERE_FIRE', playerId: me, character: 'canonniere', targetIds: trio });
  }
  break;
```
Pour le Médecin (itère `s.players.filter(p=>p.alive)`), exclure aussi : `if (amiralImmuneFrom(s, me, t.id)) continue;`.

- [ ] **Step 4 : garde dans `applyAbility` (`abilities.ts`)**

Défense en profondeur : avant d'appliquer un effet ciblé, rejeter si la cible est un Amiral immunisé vis-à-vis de l'acteur. Ajouter dans `requireAliveTarget` une variante, ou un check explicite dans chaque case ciblé. Le plus DRY : modifier `requireAliveTarget(s, targetId)` n'a pas l'acteur ; ajouter un helper `requireTargetable(s, actorId, targetId)` :
```ts
function requireTargetable(s: GameState, actorId: string, targetId: string): PlayerState {
  const t = requireAliveTarget(s, targetId);
  if (amiralImmuneFrom(s, actorId, targetId)) throw new Error('Cible protegee par l Amiral (voisin immunise)');
  return t;
}
```
Remplacer `requireAliveTarget(s, action.targetId)` par `requireTargetable(s, action.playerId, action.targetId)` dans les cases offensifs/ciblés (flibustier, gouverneur DRAIN, oracle, singe, cache_sang, sorciere, sirene, medecin). Pour la Canonnière, vérifier chaque id du trio. Pour la Voleuse, vérifier `fromId`.

- [ ] **Step 5 : garde dans `isVotableTarget` (`voting.ts`)**
```ts
import { amiralImmuneFrom } from './board.js';
export function isVotableTarget(s: GameState, voterId: string, targetId: string): boolean {
  const t = s.players.find((p) => p.id === targetId);
  return !!t && t.alive && t.id !== voterId && t.character !== 'gouverneur'
    && s.islandMods?.sacrificedId !== targetId
    && !amiralImmuneFrom(s, voterId, targetId);
}
```

- [ ] **Step 6 : test + typecheck + commit**
```bash
npm run -w @oye/engine test amiral && npm run -w @oye/engine typecheck
git add packages/engine/src/board.ts packages/engine/src/abilities.ts packages/engine/src/voting.ts packages/engine/src/amiral.test.ts
git commit -m "feat(engine): passif Amiral (immunise aux capacites et votes de ses 2 voisins)"
```
> Suite complète : aucune régression. ⚠️ Vérifier que les tests existants de capacités/vote ne supposaient pas un Amiral ciblable par un voisin (peu probable : l'Amiral n'apparaît qu'à n≥16).

---

## Task 3 : Moine des Récifs (fenêtre de don à l'entrée de Navigation)

**Files:**
- Modify: `packages/engine/src/types.ts` (request `MOINE_GIVE`, action `MOINE_GIVE_ACTION`/`MOINE_SKIP`, event)
- Modify: `packages/engine/src/phase-passives.ts` (scan des fenêtres Navigation)
- Modify: `packages/engine/src/phases.ts` (poser la requête après Mendiante)
- Modify: `packages/engine/src/actions.ts` (routage + énumération)
- Create: `packages/engine/src/moine.test.ts`

**Contexte :** « À tout moment, peut donner autant d'or qu'il veut à un autre joueur. » Modélisé par une **fenêtre à l'entrée de Navigation** (après les gains Mendiante, avant l'appel du Jour). Établit le **pattern de scan des fenêtres de phase Navigation** (réutilisé par le Marchand en Task 6).

- [ ] **Step 1 : types** — `types.ts`

`ActionRequest` :
```ts
  | { type: 'MOINE_GIVE'; playerId: string }
```
`Action` :
```ts
  | { type: 'MOINE_GIVE_ACTION'; playerId: string; targetId: string; amount: number }
  | { type: 'MOINE_SKIP'; playerId: string }
```
`GameEvent` : réutiliser `GOLD_CHANGED` + `PASSIVE_TRIGGERED`. Ajouter un marqueur interne sur `GameState` pour le scan des fenêtres Navigation :
```ts
  /** Index de scan des fenetres de passifs a l'entree de Navigation (Moine, Marchand). */
  _naviIndex?: number;
```

- [ ] **Step 2 : Test (TDD)** — `moine.test.ts`

Cases : (1) à l'entrée de Navigation, un Moine vivant reçoit une requête `MOINE_GIVE` ; (2) `enumerateLegalActions` propose `MOINE_SKIP` + des `MOINE_GIVE_ACTION` (au moins une par bénéficiaire vivant ≠ lui, montant exemple) ; (3) `MOINE_GIVE_ACTION amount=3` → Moine −3, bénéficiaire +3 (NEUTRAL) ; (4) `MOINE_SKIP` → rien, on passe à l'appel du Jour ; (5) montant > or du Moine → rejeté ; (6) après la fenêtre Moine, la machine pose bien la 1re requête ABILITY du Jour. Construire un état entrant en NAVIGATION.

- [ ] **Step 3 : scan des fenêtres Navigation** — `phase-passives.ts`

Définir l'ordre des fenêtres et un scanner type `scanCallOrder` :
```ts
import type { GameState, GameEvent, ActionRequest } from './types.js';

/** Personnages a fenetre interactive a l'entree de Navigation, dans l'ordre. */
const NAVI_WINDOW_ORDER = ['moine', 'marchand'] as const; // marchand branche en Task 6

/**
 * Parcourt les fenetres de passifs Navigation a partir de `s._naviIndex` et
 * renvoie la requete pour le premier porteur vivant, ou null si epuise.
 */
export function scanNavigationWindows(s: GameState): ActionRequest | null {
  s._naviIndex ??= 0;
  while (s._naviIndex < NAVI_WINDOW_ORDER.length) {
    const charId = NAVI_WINDOW_ORDER[s._naviIndex]!;
    const holder = s.players.find((p) => p.alive && p.character === charId);
    if (!holder) { s._naviIndex++; continue; }
    if (charId === 'moine') return { type: 'MOINE_GIVE', playerId: holder.id };
    // 'marchand' : branche en Task 6 (placeholder : passer pour l'instant)
    s._naviIndex++;
  }
  return null;
}

/** Avance le scan des fenetres Navigation apres resolution d'une fenetre. */
export function finishNavigationWindow(s: GameState): void {
  s._naviIndex = (s._naviIndex ?? 0) + 1;
  s.awaiting = null;
}
```

- [ ] **Step 4 : poser la fenêtre dans `phases.ts`**

Le `case 'NAVIGATION'` doit d'abord épuiser les fenêtres de passifs **avant** le scan du Jour. Restructurer :
```ts
import { scanNavigationWindows } from './phase-passives.js';
// ...
case 'NAVIGATION': {
  if (s.islandMods?.skipNavigation) { s._callIndex = 0; s._naviIndex = undefined; enter(s, 'NUIT'); break; }
  // Fenetres de passifs (Moine, Marchand) avant l'appel du Jour.
  if (s._naviIndex === undefined || s._naviIndex < 2) {
    const win = scanNavigationWindows(s);
    if (win) { s.awaiting = win; return s; }
  }
  const next = scanCallOrder(s, DAY_CALL_ORDER);
  if (next) { s.awaiting = next; return s; }
  s._callIndex = 0;
  s._naviIndex = undefined;
  enter(s, 'NUIT');
  break;
}
```
> `_naviIndex` est réinitialisé dans `startNextRound` (ajouter `s._naviIndex = undefined;`) et remis à `undefined` en quittant NAVIGATION.

- [ ] **Step 5 : routage + énumération + application** — `actions.ts` + `phase-passives.ts`

Dans `actions.ts`, router `MOINE_GIVE_ACTION`/`MOINE_SKIP` vers un `applyMoine(s, action)` de `phase-passives.ts` ; et `enumerateLegalActions` pour `MOINE_GIVE`. Dans `phase-passives.ts` :
```ts
import { changeGold } from './gold.js';
import type { Action } from './types.js';

export function enumerateMoineActions(s: GameState): Action[] {
  const req = s.awaiting;
  if (!req || req.type !== 'MOINE_GIVE') return [];
  const me = req.playerId;
  const moine = s.players.find((p) => p.id === me);
  const actions: Action[] = [{ type: 'MOINE_SKIP', playerId: me }];
  if (!moine || moine.gold <= 0) return actions;
  for (const t of s.players.filter((p) => p.alive && p.id !== me)) {
    // Une action representative par bénéficiaire : donner tout l'or du Moine.
    actions.push({ type: 'MOINE_GIVE_ACTION', playerId: me, targetId: t.id, amount: moine.gold });
  }
  return actions;
}

export function applyMoine(s: GameState, action: Action): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'MOINE_GIVE' || req.playerId !== action.playerId) throw new Error('Don du Moine inattendu');
  const events: GameEvent[] = [];
  if (action.type === 'MOINE_SKIP') { finishNavigationWindow(s); return events; }
  if (action.type !== 'MOINE_GIVE_ACTION') throw new Error('Action Moine invalide');
  const moine = s.players.find((p) => p.id === action.playerId)!;
  const target = s.players.find((p) => p.id === action.targetId);
  if (!target || !target.alive) throw new Error('Beneficiaire invalide (Moine)');
  if (target.id === moine.id) throw new Error('Le Moine ne se donne pas a lui-meme');
  if (!Number.isInteger(action.amount) || action.amount < 0 || action.amount > moine.gold) throw new Error('Montant invalide (Moine)');
  if (action.amount > 0) {
    changeGold(s, moine, -action.amount, events, 'NEUTRAL');
    changeGold(s, target, +action.amount, events, 'NEUTRAL');
    events.push({ type: 'PASSIVE_TRIGGERED', passive: 'moine', playerId: moine.id });
  }
  finishNavigationWindow(s);
  return events;
}
```
> Note `enumerateMoineActions` ne liste qu'**une** action « donner tout » par bénéficiaire (l'UI/IA choisira le montant exact via une action arbitraire 0..gold ; le moteur accepte tout montant valide). C'est suffisant pour l'énumération (bots/tests). Documenter.

Dans `actions.ts` :
```ts
import { applyMoine, enumerateMoineActions } from './phase-passives.js';
// isPhasePassiveAction helper : true pour MOINE_SKIP/MOINE_GIVE_ACTION (et futurs)
```
Router : si `action.type` ∈ {MOINE_SKIP, MOINE_GIVE_ACTION} → `applyMoine`. Dans `enumerateLegalActions`, `if (a.type === 'MOINE_GIVE') return enumerateMoineActions(state);`.

- [ ] **Step 6 : test + typecheck + commit**
```bash
npm run -w @oye/engine test moine && npm run -w @oye/engine typecheck
git add packages/engine/src/types.ts packages/engine/src/phase-passives.ts packages/engine/src/phases.ts packages/engine/src/actions.ts packages/engine/src/moine.test.ts
git commit -m "feat(engine): passif Moine des Recifs (fenetre de don a l'entree de Navigation)"
```

---

## Task 4 : Demoiselle (voler 1 or pour payer son vote)

**Files:**
- Modify: `packages/engine/src/types.ts` (request `DEMOISELLE_STEAL`, actions `DEMOISELLE_STEAL_ACTION`/`DEMOISELLE_DECLINE`)
- Modify: `packages/engine/src/voting.ts` (intégration dans `promptNext`)
- Modify: `packages/engine/src/actions.ts` (routage + énumération)
- Create: `packages/engine/src/demoiselle.test.ts`

**Contexte :** « Phase Planche : si <1 or, peut voler 1 or à un joueur ayant ≥2 pour payer son vote. » Interprétation alignée sur la règle « il faut > coût pour voter » : si, au moment de déclarer, la Demoiselle a **≤ coût** (donc ne peut pas voter normalement), on lui propose **DEMOISELLE_STEAL** (voler 1 or à un joueur ayant ≥2) ; après le vol elle a de quoi payer et **vote** (on enchaîne sur `VOTE_DECLARE`/`VOTE_TARGET` normal). Si elle décline ou n'a aucune cible de vol valide, elle est traitée comme un déclinant.

- [ ] **Step 1 : types** — `types.ts`

`ActionRequest` : `| { type: 'DEMOISELLE_STEAL'; playerId: string }`.
`Action` : `| { type: 'DEMOISELLE_STEAL_ACTION'; playerId: string; fromId: string }` et `| { type: 'DEMOISELLE_DECLINE'; playerId: string }`.
`GameEvent` : réutiliser `GOLD_CHANGED`, `PASSIVE_TRIGGERED`.

- [ ] **Step 2 : Test (TDD)** — `demoiselle.test.ts`

Cases : (1) en Planche, la Demoiselle a 1 or, coût 1 → au lieu de `VOTE_DECLARE` on lui pose `DEMOISELLE_STEAL` ; (2) `enumerate` propose `DEMOISELLE_DECLINE` + un `DEMOISELLE_STEAL_ACTION` par joueur ayant ≥2 or (hors elle) ; (3) `DEMOISELLE_STEAL_ACTION` → victime −1, Demoiselle +1, puis `awaiting = VOTE_DECLARE` pour la Demoiselle (elle peut désormais voter) ; (4) `DEMOISELLE_DECLINE` → elle est marquée déclinante, on passe au votant suivant ; (5) Demoiselle à 1 or mais **aucune** victime ≥2 → pas de requête de vol, elle est traitée comme déclinante (ou `VOTE_DECLARE` ne propose que willVote=false — choisir : ici, pas de vol possible ⇒ on la fait décliner directement) ; (6) Demoiselle à ≥2 or → flux de vote normal (pas de requête de vol). Construire un état Planche (cf. `voting.test.ts`).

- [ ] **Step 3 : intégration dans `promptNext` (`voting.ts`)**

Quand on s'apprête à poser `VOTE_DECLARE` sur la Demoiselle et qu'elle ne peut pas payer (`gold <= cost`), poser plutôt `DEMOISELLE_STEAL` **si** une cible de vol valide existe ; sinon la faire décliner. Modifier `promptNext` :
```ts
function promptNext(s: GameState): void {
  for (;;) {
    const next = nextVoter(s);
    if (!next) { s.awaiting = null; return; }
    if (next.forcedVoteTarget) { resolveForcedVote(s, next); continue; }
    const cost = s.vote!.cost;
    if (next.character === 'demoiselle' && next.gold <= cost) {
      if (hasStealTarget(s, next.id)) { s.awaiting = { type: 'DEMOISELLE_STEAL', playerId: next.id }; return; }
      addDeclined(s, next.id); continue; // pas de vol possible -> decline
    }
    s.awaiting = { type: 'VOTE_DECLARE', playerId: next.id };
    return;
  }
}

/** Un joueur ayant >=2 or, distinct de la Demoiselle (pour lui voler 1). */
function hasStealTarget(s: GameState, demoiselleId: string): boolean {
  return s.players.some((p) => p.alive && p.id !== demoiselleId && p.gold >= 2);
}
```
> `next.gold <= cost` : avec le coût par défaut 1, cela couvre 0 et 1 or (« <1 or » du livret + le cas =coût qui empêche aussi de voter par la règle « il faut > coût »). Annoté #22.

- [ ] **Step 4 : application** — `voting.ts` (exporter `applyDemoiselle`) + routage `actions.ts`

```ts
export function applyDemoiselleSteal(s: GameState, playerId: string, fromId: string): GameEvent[] {
  if (s.awaiting?.type !== 'DEMOISELLE_STEAL' || s.awaiting.playerId !== playerId) throw new Error('Vol Demoiselle inattendu');
  const dem = s.players.find((p) => p.id === playerId)!;
  const victim = s.players.find((p) => p.id === fromId);
  if (!victim || !victim.alive || victim.id === playerId || victim.gold < 2) throw new Error('Cible de vol invalide (Demoiselle)');
  const events: GameEvent[] = [];
  applyGoldDelta(s, victim, -1, events);
  applyGoldDelta(s, dem, +1, events);
  events.push({ type: 'PASSIVE_TRIGGERED', passive: 'demoiselle', playerId: dem.id });
  // Elle peut maintenant payer son vote : enchainer sur la declaration.
  s.awaiting = { type: 'VOTE_DECLARE', playerId };
  return events;
}

export function applyDemoiselleDecline(s: GameState, playerId: string): GameEvent[] {
  if (s.awaiting?.type !== 'DEMOISELLE_STEAL' || s.awaiting.playerId !== playerId) throw new Error('Refus Demoiselle inattendu');
  addDeclined(s, playerId);
  promptNext(s);
  return [];
}
```
> Le vol utilise `applyGoldDelta` (NEUTRAL de fait : transfert). Le +1 garantit qu'au `VOTE_DECLARE` suivant elle a `gold > cost` (1+1=2 > 1).

Dans `actions.ts`, router `DEMOISELLE_STEAL_ACTION` → `applyDemoiselleSteal`, `DEMOISELLE_DECLINE` → `applyDemoiselleDecline`. `enumerateLegalActions` pour `DEMOISELLE_STEAL` :
```ts
case 'DEMOISELLE_STEAL': {
  const me = a.playerId;
  const acts: Action[] = [{ type: 'DEMOISELLE_DECLINE', playerId: me }];
  for (const v of state.players.filter((p) => p.alive && p.id !== me && p.gold >= 2)) {
    acts.push({ type: 'DEMOISELLE_STEAL_ACTION', playerId: me, fromId: v.id });
  }
  return acts;
}
```

- [ ] **Step 5 : test + typecheck + commit**
```bash
npm run -w @oye/engine test demoiselle && npm run -w @oye/engine typecheck
git add packages/engine/src/types.ts packages/engine/src/voting.ts packages/engine/src/actions.ts packages/engine/src/demoiselle.test.ts
git commit -m "feat(engine): passif Demoiselle (vole 1 or pour financer son vote)"
```

---

## Task 5 : Cartographe + Navigateur (révélation d'Île interactive, effet différé)

**Files:**
- Modify: `packages/engine/src/types.ts` (requests `CARTOGRAPHE_CHOOSE`/`NAVIGATEUR_REDRAW`, actions, champs `_islandStage`/`_islandCandidates`, events)
- Modify: `packages/engine/src/phases.ts` (scinder `drawIsland` → `revealIsland` + `applyRevealedIsland` ; sous-machine DECOUVERTE)
- Modify: `packages/engine/src/phase-passives.ts` (helpers Cartographe/Navigateur)
- Modify: `packages/engine/src/actions.ts` (routage + énumération)
- Create: `packages/engine/src/cartographe.test.ts`, `packages/engine/src/navigateur.test.ts`

**Contexte :** Tâche **coupée/critique** (opus). On rend la révélation de la Carte Île interactive en **différant l'application de l'effet** : `revealIsland` tire la (les) carte(s) et pose `currentIsland` **sans** appliquer l'effet ; l'effet est appliqué par `applyRevealedIsland` **après** les décisions Cartographe (choix de 1 parmi 2) puis Navigateur (re-tirage payant). Invariant de non-régression : **sans Cartographe ni Navigateur vivant**, la séquence reste identique (1er tirage RNG inchangé, effet appliqué dans la même passe d'`advance`).

**Déterminisme :** créer **un** `Rng` par tour via `createRng(roundSeed(s.rngSeed, s.round, ISLAND_SALT))` et tirer les candidats successifs depuis ce flux. Le **1er** `int(N)` reste le candidat primaire (identique à l'actuel). Cartographe : tirer un 2e candidat distinct. Navigateur : tirer un candidat de remplacement. Persister les tirages déjà consommés (`_islandCandidates`) pour rester déterministe à travers les `awaiting`.

- [ ] **Step 1 : types** — `types.ts`

```ts
// ActionRequest
  | { type: 'CARTOGRAPHE_CHOOSE'; playerId: string; candidates: string[] }
  | { type: 'NAVIGATEUR_REDRAW'; playerId: string }
// Action
  | { type: 'CARTOGRAPHE_PICK'; playerId: string; islandId: string }
  | { type: 'NAVIGATEUR_DECISION'; playerId: string; redraw: boolean }
// GameState (champs internes)
  /** Etape de resolution de la Carte Ile a la Decouverte. */
  _islandStage?: 'CARTO' | 'NAV' | 'APPLIED';
  /** Candidats d'Ile deja tires ce tour (ordre de tirage), pour le determinisme. */
  _islandCandidates?: string[];
// GameEvent
  | { type: 'ISLAND_CHOSEN'; islandId: string; byPlayerId: string }
  | { type: 'ISLAND_REDRAWN'; islandId: string; byPlayerId: string }
```

- [ ] **Step 2 : Tests (TDD)** — `cartographe.test.ts` et `navigateur.test.ts`

`cartographe.test.ts` : (1) avec un Cartographe vivant, à la Découverte `advance` pose `CARTOGRAPHE_CHOOSE` avec **2 candidats** (et l'effet n'est PAS encore appliqué : `islandMods` neutre, aucun GOLD_CHANGED d'Île) ; (2) `enumerate` propose un `CARTOGRAPHE_PICK` par candidat ; (3) `CARTOGRAPHE_PICK` → `currentIsland` = choix, effet appliqué (event `ISLAND_CHOSEN` + effet visible), on entre en NAVIGATION ; (4) **sans** Cartographe → comportement identique à l'actuel (île tirée + effet appliqué, pas de requête). Vérifier le déterminisme : même seed/round ⇒ mêmes 2 candidats.

`navigateur.test.ts` : (1) avec un Navigateur vivant >1 or, après révélation (et après Cartographe s'il y en a un) `advance` pose `NAVIGATEUR_REDRAW` **avant** l'application de l'effet ; (2) `NAVIGATEUR_DECISION redraw=true` → −1 or, `currentIsland` remplacé par un nouveau tirage (event `ISLAND_REDRAWN`), puis effet appliqué ; (3) `redraw=false` → effet de l'île courante appliqué tel quel ; (4) Navigateur à ≤1 or → pas de requête (ne peut payer) ; (5) **sans** Navigateur → identique à l'actuel. Tester Cartographe + Navigateur ensemble : ordre CARTO puis NAV.

- [ ] **Step 3 : scinder `drawIsland` (`phases.ts`)**

Remplacer `drawIsland` par une **révélation sans effet** + une **application différée** :
```ts
import { revealIsland, applyRevealedIsland, islandNeedsCarto, islandNeedsNav } from './phase-passives.js';
```
```ts
/** Tire le candidat primaire (1er tirage RNG, inchangé) SANS appliquer l'effet. */
function revealPrimaryIsland(s: GameState): void {
  const rng = createRng(roundSeed(s.rngSeed, s.round, ISLAND_SALT));
  const idx = rng.int(ISLANDS.length);
  const island = ISLANDS[idx]!;
  s.currentIsland = island.id;
  s._islandCandidates = [island.id];
  s.islandMods = defaultIslandMods();
  s._islandStage = 'CARTO';
  s.log.push({ type: 'ISLAND_DRAWN', islandId: island.id });
}
```
> NB : on NE crée plus l'effet ici. `startNextRound` et le cas DECOUVERTE appellent `revealPrimaryIsland` au lieu de `drawIsland`.

- [ ] **Step 4 : sous-machine DECOUVERTE (`phases.ts`)**

Réécrire le `case 'DECOUVERTE'` :
```ts
case 'DECOUVERTE': {
  if (s.currentIsland === null) revealPrimaryIsland(s);
  s._islandStage ??= 'CARTO';
  // Etape Cartographe : tire un 2e candidat et laisse choisir.
  if (s._islandStage === 'CARTO') {
    const carto = s.players.find((p) => p.alive && p.character === 'cartographe');
    if (carto) {
      const req = ensureCartoChoice(s); // tire le 2e candidat si besoin, renvoie la requete
      if (req) { s.awaiting = req; return s; }
    }
    s._islandStage = 'NAV';
  }
  // Etape Navigateur : re-tirage payant avant l'effet.
  if (s._islandStage === 'NAV') {
    const nav = s.players.find((p) => p.alive && p.character === 'navigateur');
    if (nav && nav.gold > 1) { s.awaiting = { type: 'NAVIGATEUR_REDRAW', playerId: nav.id }; return s; }
    s._islandStage = 'APPLIED';
  }
  // Effet applique une fois les decisions prises.
  if (s._islandStage === 'APPLIED') {
    applyRevealedIsland(s, s.log); // applique l'effet de s.currentIsland
  }
  applyNavigationStartGains(s, s.log);
  enter(s, 'NAVIGATION');
  break;
}
```
> Helpers dans `phase-passives.ts` (Step 5). `applyRevealedIsland` appelle `applyIslandEffect(s, s.currentIsland!, events)` (idempotence : ne ré-applique pas si déjà appliqué — protégé par `_islandStage`). Réinitialiser `_islandStage`/`_islandCandidates` dans `startNextRound` (à `undefined`).

- [ ] **Step 5 : helpers (`phase-passives.ts`)**

```ts
import { ISLANDS } from '@oye/content';
import { createRng, roundSeed, ISLAND_SALT } from './rng.js';
import { applyIslandEffect } from './island-effects.js';
import { defaultIslandMods } from './gold.js';

/** Tire un nouveau candidat d'Ile distinct des deja-tires, deterministe. */
function drawCandidate(s: GameState): string {
  const drawn = s._islandCandidates ?? [];
  const rng = createRng(roundSeed(s.rngSeed, s.round, ISLAND_SALT));
  // Rejouer les tirages deja consommes pour avancer le flux RNG au bon point.
  for (let k = 0; k < drawn.length; k++) rng.int(ISLANDS.length);
  // Tirer jusqu'a obtenir un id non deja present (borne de securite).
  for (let guard = 0; guard < 100; guard++) {
    const id = ISLANDS[rng.int(ISLANDS.length)]!.id;
    if (!drawn.includes(id)) return id;
  }
  return ISLANDS[0]!.id;
}

/** Etape Cartographe : garantit un 2e candidat tire et renvoie la requete de choix. */
export function ensureCartoChoice(s: GameState): { type: 'CARTOGRAPHE_CHOOSE'; playerId: string; candidates: string[] } | null {
  const carto = s.players.find((p) => p.alive && p.character === 'cartographe');
  if (!carto) return null;
  s._islandCandidates ??= s.currentIsland ? [s.currentIsland] : [];
  if (s._islandCandidates.length < 2) {
    const second = drawCandidate(s);
    s._islandCandidates.push(second);
  }
  return { type: 'CARTOGRAPHE_CHOOSE', playerId: carto.id, candidates: [...s._islandCandidates] };
}

/** Applique l'effet de l'Ile courante (une seule fois). */
export function applyRevealedIsland(s: GameState, events: GameEvent[]): void {
  s.islandMods = defaultIslandMods();
  applyIslandEffect(s, s.currentIsland!, events);
}
```

> ⚠️ Déterminisme du `drawCandidate` : on recrée le rng et on **rejoue** `drawn.length` tirages pour repositionner le flux, puis on tire. Le 1er candidat (primaire) consomme 1 tirage ; le 2e (Cartographe) consomme le 2e ; un re-tirage Navigateur consomme le suivant. Ainsi chaque tirage est déterministe et reproductible à travers les `awaiting` (qui clonent l'état). Documenter ce point.

- [ ] **Step 6 : application des actions** — `phase-passives.ts` + `actions.ts`

```ts
export function applyCartographe(s: GameState, playerId: string, islandId: string): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'CARTOGRAPHE_CHOOSE' || req.playerId !== playerId) throw new Error('Choix Cartographe inattendu');
  if (!req.candidates.includes(islandId)) throw new Error('Carte choisie hors candidats');
  s.currentIsland = islandId;
  s._islandStage = 'NAV';
  s.awaiting = null;
  return [{ type: 'ISLAND_CHOSEN', islandId, byPlayerId: playerId }];
}

export function applyNavigateur(s: GameState, playerId: string, redraw: boolean): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'NAVIGATEUR_REDRAW' || req.playerId !== playerId) throw new Error('Decision Navigateur inattendue');
  const nav = s.players.find((p) => p.id === playerId)!;
  const events: GameEvent[] = [];
  if (redraw) {
    if (nav.gold <= 1) throw new Error('Or insuffisant pour re-tirer (Navigateur)');
    changeGold(s, nav, -1, events, 'NEUTRAL');
    const fresh = drawCandidateExported(s); // tire un nouveau candidat
    s._islandCandidates = [...(s._islandCandidates ?? []), fresh];
    s.currentIsland = fresh;
    events.push({ type: 'ISLAND_REDRAWN', islandId: fresh, byPlayerId: playerId });
  }
  s._islandStage = 'APPLIED';
  s.awaiting = null;
  return events;
}
```
> Exporter une version utilisable de `drawCandidate` (renommer ou exporter). Après `applyCartographe`/`applyNavigateur`, `advance` reprend la sous-machine DECOUVERTE et applique l'effet quand `_islandStage === 'APPLIED'`.

Dans `actions.ts` : router `CARTOGRAPHE_PICK` → `applyCartographe`, `NAVIGATEUR_DECISION` → `applyNavigateur`. Énumération :
```ts
case 'CARTOGRAPHE_CHOOSE':
  return a.candidates.map((islandId) => ({ type: 'CARTOGRAPHE_PICK' as const, playerId: a.playerId, islandId }));
case 'NAVIGATEUR_REDRAW':
  return [
    { type: 'NAVIGATEUR_DECISION', playerId: a.playerId, redraw: false },
    { type: 'NAVIGATEUR_DECISION', playerId: a.playerId, redraw: true },
  ];
```

- [ ] **Step 7 : resets** — `phases.ts` `startNextRound` : `s._islandStage = undefined; s._islandCandidates = undefined;` et appeler `revealPrimaryIsland(s)` au lieu de `drawIsland(s)`. Supprimer l'ancien `drawIsland` (ou le conserver inutilisé → le supprimer pour éviter le code mort).

- [ ] **Step 8 : tests + typecheck + commit**
```bash
npm run -w @oye/engine test cartographe navigateur && npm run -w @oye/engine typecheck
npm run -w @oye/engine test   # suite complete : verifier la non-regression des golden d'Iles
git add packages/engine/src/types.ts packages/engine/src/phases.ts packages/engine/src/phase-passives.ts packages/engine/src/actions.ts packages/engine/src/cartographe.test.ts packages/engine/src/navigateur.test.ts
git commit -m "feat(engine): passifs Cartographe + Navigateur (revelation d'Ile interactive, effet differe)"
```
> ⚠️ Si un golden d'Île asserte un effet précis à n≥13 (Cartographe présent) et que le bot choisit le 2e candidat, l'effet peut différer : ces golden assertent des **invariants**, donc OK. Si un test échoue sur un effet précis, l'analyser : soit le test ne supposait pas de Cartographe (n<13, intact), soit ajuster. NE PAS forcer : comprendre la cause.

---

## Task 6 : Marchand (échange de Carte Personnage négocié)

**Files:**
- Modify: `packages/engine/src/types.ts` (requests `MARCHAND_OFFER`/`MARCHAND_RESPOND`, actions, events)
- Modify: `packages/engine/src/phase-passives.ts` (fenêtre Marchand + négociation)
- Modify: `packages/engine/src/actions.ts` (routage + énumération)
- Create: `packages/engine/src/marchand.test.ts`

**Contexte :** « Phase Navigation : propose de l'or pour échanger sa Carte Personnage ; la cible peut refuser/négocier. S'il obtient l'échange, il peut utiliser la nouvelle capacité ce tour. » Modélisé en **deux étapes** : (a) fenêtre `MARCHAND_OFFER` (le Marchand désigne cible + montant offert, ou passe) ; (b) `MARCHAND_RESPOND` (la cible accepte/refuse). Si accepté : transfert d'or (Marchand→cible, NEUTRAL) + **échange des Cartes Personnage**. L'échange ayant lieu **avant le scan du Jour**, la nouvelle capacité du Marchand est appelée normalement ce tour. La fenêtre Marchand vient **après** la fenêtre Moine (ordre `NAVI_WINDOW_ORDER = ['moine','marchand']`). Le **Gouverneur n'est pas échangeable**.

- [ ] **Step 1 : types** — `types.ts`

```ts
// ActionRequest
  | { type: 'MARCHAND_OFFER'; playerId: string }
  | { type: 'MARCHAND_RESPOND'; playerId: string; fromId: string; amount: number }
// Action
  | { type: 'MARCHAND_PROPOSE'; playerId: string; targetId: string; amount: number }
  | { type: 'MARCHAND_SKIP'; playerId: string }
  | { type: 'MARCHAND_ANSWER'; playerId: string; accept: boolean }
// GameEvent
  | { type: 'PERSONA_TRADED'; marchandId: string; targetId: string; amount: number }
  | { type: 'TRADE_REFUSED'; marchandId: string; targetId: string }
// GameState : un marqueur de l'offre en cours
  /** Offre du Marchand en attente de reponse de la cible. */
  _marchandOffer?: { marchandId: string; targetId: string; amount: number };
```

- [ ] **Step 2 : Test (TDD)** — `marchand.test.ts`

Cases : (1) à l'entrée de Navigation (après la fenêtre Moine), un Marchand vivant reçoit `MARCHAND_OFFER` ; (2) `enumerate` propose `MARCHAND_SKIP` + des `MARCHAND_PROPOSE` (par cible vivante ≠ lui, ≠ Gouverneur ; montant 0..son or) ; (3) `MARCHAND_PROPOSE {target, amount}` → pose `MARCHAND_RESPOND` à la cible (`enumerate` : ACCEPT/REFUSE) ; (4) `MARCHAND_ANSWER accept=true` → or transféré (Marchand−amount, cible+amount), Cartes Personnage échangées (events `PERSONA_TRADED`), fenêtre close → on passe au scan du Jour, et **le Marchand (qui détient la nouvelle carte) est appelé** si c'est un actif Jour non encore appelé ; (5) `accept=false` → `TRADE_REFUSED`, aucun échange, fenêtre close ; (6) `MARCHAND_SKIP` → rien ; (7) le Gouverneur n'est pas proposable ; (8) montant > or du Marchand rejeté. Construire un état entrant en NAVIGATION avec Moine absent (pour aller direct au Marchand) ou présent (et SKIP).

- [ ] **Step 3 : fenêtre Marchand dans le scan (`phase-passives.ts`)**

Brancher `'marchand'` dans `scanNavigationWindows` :
```ts
if (charId === 'marchand') return { type: 'MARCHAND_OFFER', playerId: holder.id };
```
(Retirer le placeholder de la Task 3.)

- [ ] **Step 4 : application** — `phase-passives.ts`

```ts
export function enumerateMarchandOffer(s: GameState): Action[] {
  const req = s.awaiting; if (!req || req.type !== 'MARCHAND_OFFER') return [];
  const me = req.playerId;
  const m = s.players.find((p) => p.id === me);
  const acts: Action[] = [{ type: 'MARCHAND_SKIP', playerId: me }];
  if (!m) return acts;
  for (const t of s.players.filter((p) => p.alive && p.id !== me && p.character !== 'gouverneur')) {
    acts.push({ type: 'MARCHAND_PROPOSE', playerId: me, targetId: t.id, amount: Math.min(1, m.gold) });
  }
  return acts;
}

export function enumerateMarchandRespond(s: GameState): Action[] {
  const req = s.awaiting; if (!req || req.type !== 'MARCHAND_RESPOND') return [];
  return [
    { type: 'MARCHAND_ANSWER', playerId: req.playerId, accept: true },
    { type: 'MARCHAND_ANSWER', playerId: req.playerId, accept: false },
  ];
}

export function applyMarchandOffer(s: GameState, action: Action): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'MARCHAND_OFFER' || req.playerId !== action.playerId) throw new Error('Offre Marchand inattendue');
  if (action.type === 'MARCHAND_SKIP') { finishNavigationWindow(s); return []; }
  if (action.type !== 'MARCHAND_PROPOSE') throw new Error('Action Marchand invalide');
  const m = s.players.find((p) => p.id === action.playerId)!;
  const target = s.players.find((p) => p.id === action.targetId);
  if (!target || !target.alive || target.id === m.id) throw new Error('Cible d echange invalide (Marchand)');
  if (target.character === 'gouverneur') throw new Error('Le Gouverneur ne s echange pas');
  if (!Number.isInteger(action.amount) || action.amount < 0 || action.amount > m.gold) throw new Error('Montant invalide (Marchand)');
  s._marchandOffer = { marchandId: m.id, targetId: target.id, amount: action.amount };
  s.awaiting = { type: 'MARCHAND_RESPOND', playerId: target.id, fromId: m.id, amount: action.amount };
  return [];
}

export function applyMarchandAnswer(s: GameState, action: Action): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'MARCHAND_RESPOND' || req.playerId !== action.playerId) throw new Error('Reponse Marchand inattendue');
  if (action.type !== 'MARCHAND_ANSWER') throw new Error('Action de reponse invalide');
  const offer = s._marchandOffer!;
  const m = s.players.find((p) => p.id === offer.marchandId)!;
  const target = s.players.find((p) => p.id === offer.targetId)!;
  const events: GameEvent[] = [];
  if (action.accept) {
    if (offer.amount > 0) {
      changeGold(s, m, -offer.amount, events, 'NEUTRAL');
      changeGold(s, target, +offer.amount, events, 'NEUTRAL');
    }
    const tmp = m.character; m.character = target.character; target.character = tmp;
    events.push({ type: 'PERSONA_TRADED', marchandId: m.id, targetId: target.id, amount: offer.amount });
  } else {
    events.push({ type: 'TRADE_REFUSED', marchandId: m.id, targetId: target.id });
  }
  delete s._marchandOffer;
  // La fenetre Marchand est close ; on rend la main a la machine de Navigation.
  // _naviIndex pointe sur 'marchand' : avancer apres la fenetre.
  s.awaiting = null;
  s._naviIndex = (s._naviIndex ?? 0) + 1;
  return events;
}
```
> Subtilité : la réponse vient de la **cible**, pas du Marchand, mais la fenêtre était indexée sur le Marchand. On clôt en avançant `_naviIndex`. Comme l'échange a lieu avant le scan du Jour (`_callIndex` encore à 0 pour le Jour... ATTENTION : `_callIndex` sert au scan Jour/Nuit ; il vaut 0 en début de NAVIGATION), le Marchand portant la nouvelle carte sera appelé par `scanCallOrder` si c'est un actif Jour. **Vérifier** : `_callIndex` n'est pas avancé par le scan des fenêtres (qui utilise `_naviIndex`). OK.

Dans `actions.ts` : router `MARCHAND_SKIP`/`MARCHAND_PROPOSE` → `applyMarchandOffer` ; `MARCHAND_ANSWER` → `applyMarchandAnswer`. Énumération : `MARCHAND_OFFER` → `enumerateMarchandOffer`, `MARCHAND_RESPOND` → `enumerateMarchandRespond`.

- [ ] **Step 5 : reset** — `startNextRound` : `delete s._marchandOffer;` (ou `s._marchandOffer = undefined` selon exactOptionalPropertyTypes → utiliser `delete`).

- [ ] **Step 6 : test + typecheck + commit**
```bash
npm run -w @oye/engine test marchand && npm run -w @oye/engine typecheck
git add packages/engine/src/types.ts packages/engine/src/phase-passives.ts packages/engine/src/actions.ts packages/engine/src/marchand.test.ts
git commit -m "feat(engine): passif Marchand (echange de Carte Personnage negocie en Navigation)"
```

---

## Task 7 : Golden d'intégration + revue finale

**Files:**
- Modify: `packages/engine/src/game-passifs.golden.test.ts` (ajouter une boucle pilotant aussi les requêtes de phase) ou créer `game-passifs-phase.golden.test.ts`
- Modify: `packages/engine/src/index.ts` (exports de types si utile)

**Contexte :** Le golden existant (Plan 3b) pilote `enumerateLegalActions[0]`. Avec le Plan 3c, les nouvelles requêtes (CARTOGRAPHE_CHOOSE, NAVIGATEUR_REDRAW, MOINE_GIVE, MARCHAND_OFFER, MARCHAND_RESPOND, DEMOISELLE_STEAL) doivent **toutes** avoir ≥1 action légale (jamais de blocage). Le golden à **n=26** (roster complet : Cartographe, Navigateur, Moine, Marchand, Mendiante, Amiral, Demoiselle tous présents) valide le framework de phase de bout en bout.

- [ ] **Step 1 : étendre le golden** — confirmer que la boucle d'auto-jeu existante (`autoPlay`) gère déjà les nouvelles requêtes (elle prend `enumerateLegalActions[0]` quel que soit le type d'`awaiting`). Vérifier que les invariants tiennent et qu'**aucune requête n'a 0 action légale** (l'assertion `legal.length > 0` est déjà dans la boucle). Ajouter une assertion : sur n=26, vérifier qu'au moins une requête de phase (MOINE_GIVE / CARTOGRAPHE_CHOOSE / etc.) a bien été rencontrée (sinon le test ne prouve rien) — compter via un compteur dans la boucle.

- [ ] **Step 2 : Test** — adapter `game-passifs.golden.test.ts` :
  - Le compteur des types d'`awaiting` rencontrés ; asserter que `CARTOGRAPHE_CHOOSE` et `MOINE_GIVE` (présents à n=26) apparaissent.
  - Conserver les invariants : or ∈ [0,max], pas d'interruption non drainée hors PASSIVE, Gouverneur jamais mort par Planche, jamais 0 action légale.
  - Bornes MAX_STEPS inchangées.

- [ ] **Step 3 : exports** — `index.ts` : exporter les nouveaux types publics utiles au serveur/IA (`ActionRequest` couvre déjà les nouvelles variantes ; rien de spécifique sauf si un type nommé est requis).

- [ ] **Step 4 : suite complète + typecheck + content**
```bash
npm run -w @oye/engine test && npm run -w @oye/engine typecheck && npm run -w @oye/content test
```
Attendu : tous verts (existants + ~6 nouveaux fichiers de passifs + golden enrichi).

- [ ] **Step 5 : commit**
```bash
git add packages/engine/src/game-passifs.golden.test.ts packages/engine/src/index.ts
git commit -m "test(engine): golden passifs de phase (n=26) + exports"
```

- [ ] **Step 6 : revue finale** — dispatcher un sous-agent de revue sur `git diff feat/plan-3b-passifs-reactifs..HEAD`, focalisé sur : exactitude du **déterminisme** du tirage d'Île (Cartographe/Navigateur), non-régression des effets d'Île quand aucun Carto/Nav, intégrité de la sous-machine DECOUVERTE (effet appliqué **exactement une fois**), absence de blocage (toute requête a ≥1 action), gardes Amiral correctes, et respect des décisions de design 18–24.

---

## Self-Review (auteur du plan)

- **Couverture spec §3.3 (les 7 restants) :** Mendiante ✅ (T1), Amiral ✅ (T2), Moine ✅ (T3), Demoiselle ✅ (T4), Cartographe ✅ (T5), Navigateur ✅ (T5), Marchand ✅ (T6). Avec les 7 réactifs du Plan 3b → **14/14 passifs**.
- **Cohérence des types :** chaque nouvelle `ActionRequest` a son énumération (`enumerateLegalActions`) et son application routée dans `actions.ts` ; chaque application clôt correctement (`finishNavigationWindow`, `_islandStage`, `promptNext`).
- **Non-régression :** invariant explicite — sans Cartographe/Navigateur, le tirage d'Île et l'effet restent identiques (1er tirage RNG inchangé, effet dans la même passe). Tâche T5 marquée critique (opus) avec tests de déterminisme.
- **Resets :** `startNextRound` réinitialise `_naviIndex`, `_islandStage`, `_islandCandidates`, `_marchandOffer`.
- **Pas de placeholder de code** : chaque effet a son code ; les `baseState()`/helpers de test sont délégués à l'implémenteur **avec consigne de calquer les tests voisins**.
- **Point de design majeur à surveiller :** le **stalemate de fin de partie** (#17) n'est PAS résolu par ce plan (c'est une règle à trancher) ; le golden borne par MAX_STEPS.
