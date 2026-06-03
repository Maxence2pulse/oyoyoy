# Plan 3b — Passifs réactifs (framework d'interruptions + 7 passifs déclenchés)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Doter le moteur d'un framework d'**interruptions de capacités passives** (file `pendingInterrupts` + requête `PASSIVE` drainée par `advance`), puis implémenter les **7 passifs réactifs** déclenchés par un événement (mort, perte/gain d'or) : Croque-Mort, Pirate Vengeur, Ange Gardien, Capitaine, Maître de la Poudre, Gardien de l'Ancre, Banquier.

**Architecture :** Les passifs ne sont pas dans l'ordre d'appel Jour/Nuit. Ils s'activent comme des **interruptions** : un site de mutation qui possède le contexte (mort dans `applyGoldDelta`/`eliminate`, perte par capacité dans `damage`, gain dans `changeGold`) **empile une `PassiveOffer`** dans `s.pendingInterrupts`. À chaque itération, **avant l'évaluation de la victoire et la logique de phase**, `advance` **draine** la file : il dépile en tête, **revalide** l'offre contre l'état courant (la cascade a pu l'invalider), et si elle tient, pose `awaiting = { type:'PASSIVE', … }` puis rend la main pour que le joueur réponde. La réponse (`applyPassive`) applique l'effet (qui peut produire de nouveaux événements → de nouvelles offres → cascade), puis `advance` re-draine. Les passifs purement déterministes (Croque-Mort +1) sont appliqués **inline** au site de mort, sans offre.

**Tech Stack :** TypeScript 5 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Vitest, ESM (imports `.js`), monorepo npm workspaces. Paquet cible : `packages/engine`.

**Décisions de design (défauts, annotées dans la mémoire `oye-decisions-regles` points 10–15) :**
- Drainage des interruptions **avant** l'évaluation de la victoire.
- Croque-Mort : +1 **uniquement sur mort par 0 or** (pas Planche).
- Riposte Pirate Vengeur **avant** résurrection Ange Gardien.
- Maître de la Poudre / Gardien de l'Ancre / Capitaine : **uniquement sur pertes causées par une capacité** (`damage`).
- Ordre sur une même perte par capacité : **Gardien de l'Ancre → Maître de la Poudre → Capitaine**.
- Gardien de l'Ancre = **redirection rétroactive** (restaure la victime, ressuscite si besoin, le Gardien subit le montant).
- Banquier : déclenché sur gains **hors application d'effet d'Île** ; opter pose `cannotVote` ce tour.

**Préalable commun à tous les tests :** une partie de test se crée via `createGame` (voir `setup.ts`) puis `advance`. Pour piloter des personnages précis, les tests existants (ex. `flibustier.test.ts`, `medecin.test.ts`) construisent un `GameState` à la main ou forcent `players[i].character`. Suivre le **même style que les tests voisins** du fichier ciblé. Quand un test isolé dépend de l'absence d'effet d'Île, réinitialiser `s.islandMods = defaultIslandMods()` après le setup (cf. `medecin.test.ts`).

---

## File Structure

- `packages/engine/src/types.ts` — **Modify** : `DeathCause`, `PassiveOffer` (union), champ `pendingInterrupts` sur `GameState`, variante `PASSIVE` de `ActionRequest`, variantes d'`Action` passives, événements `PASSIVE_TRIGGERED`/`PASSIVE_SKIPPED`/`PLAYER_REVIVED`.
- `packages/engine/src/gold.ts` — **Modify** : `applyGoldDelta` prend `s` en 1er argument et appelle `onDeath` ; `changeGold` propage `s` ; ajout du hook gain Banquier ; ajout de `onDeath`.
- `packages/engine/src/passives.ts` — **Create** : `applyPassive`, `enumeratePassiveActions`, `isPassiveAction`, `offerValid`, `drainInterrupts` (helper appelé par `advance`), et les helpers d'empilage (`enqueueDeathOffers`, `enqueueAbilityLossOffers`, `enqueueNeighborGainOffer`).
- `packages/engine/src/abilities.ts` — **Modify** : `damage` empile les offres de perte par capacité ; mise à jour des appels `applyGoldDelta`.
- `packages/engine/src/voting.ts` — **Modify** : `eliminate` appelle `onDeath(... 'PLANCHE')` ; mise à jour des appels `applyGoldDelta`.
- `packages/engine/src/phases.ts` — **Modify** : `advance` draine les interruptions en tête de boucle.
- `packages/engine/src/actions.ts` — **Modify** : `applyAction` route les actions passives vers `applyPassive` ; `enumerateLegalActions` gère `PASSIVE`.
- `packages/engine/src/board.ts` — **Read only** (utilise `neighbors`).
- Tests : un fichier par passif + un fichier framework + un golden d'intégration.

---

## Task 1 : Framework d'interruptions (types, file, drainage, dispatch)

**Files:**
- Modify: `packages/engine/src/types.ts`
- Modify: `packages/engine/src/gold.ts`
- Create: `packages/engine/src/passives.ts`
- Modify: `packages/engine/src/voting.ts`
- Modify: `packages/engine/src/abilities.ts`
- Modify: `packages/engine/src/phases.ts`
- Modify: `packages/engine/src/actions.ts`
- Test: `packages/engine/src/passives.test.ts`

**Contexte :** Ce socle n'implémente **aucun** passif concret encore — il met en place la plomberie : la file, la requête `PASSIVE`, le drainage par `advance`, le dispatch `applyPassive`/`enumeratePassiveActions`, la revalidation, et le branchement de `onDeath` (qui pour l'instant n'empile rien, sauf un crochet vide). Le but : prouver qu'une offre posée manuellement dans `pendingInterrupts` est bien drainée, qu'elle pose `awaiting`, qu'un `PASSIVE_SKIP` la consomme, et qu'**aucun test existant ne régresse**.

- [ ] **Step 1 : Types**

Dans `packages/engine/src/types.ts` :

Ajouter le type de cause (réutilisé par les events) :
```ts
export type DeathCause = 'PLANCHE' | 'ZERO_GOLD';
```

Ajouter l'union des offres passives (au-dessus de `PlayerState` ou près des types d'action) :
```ts
/**
 * Offre de capacite passive en attente de resolution (interruption).
 * Empilee au site de mutation qui possede le contexte ; drainee par `advance`.
 * `playerId` = le porteur du passif a qui l'offre est faite.
 */
export type PassiveOffer =
  | { kind: 'PIRATE_VENGEUR'; playerId: string }
  | { kind: 'ANGE_GARDIEN'; playerId: string; deadId: string }
  | { kind: 'CAPITAINE'; playerId: string; killerId: string; victimId: string }
  | { kind: 'MAITRE_POUDRE'; playerId: string; victimId: string }
  | { kind: 'GARDIEN_ANCRE'; playerId: string; victimId: string; amount: number; preGold: number; lethal: boolean }
  | { kind: 'BANQUIER'; playerId: string; neighborId: string };
```

Sur `GameState`, ajouter le champ (optionnel, comme les autres marqueurs internes) :
```ts
  /** File FIFO des offres de capacites passives a resoudre (interruptions). Reset chaque tour. */
  pendingInterrupts?: PassiveOffer[];
```

Étendre `ActionRequest` :
```ts
  | { type: 'PASSIVE'; playerId: string; offer: PassiveOffer }
```

Étendre `Action` (après les actions de vote) :
```ts
  // Passifs reactifs (Plan 3b)
  | { type: 'PASSIVE_SKIP'; playerId: string }
  | { type: 'PIRATE_VENGEUR_STRIKE'; playerId: string; targetId: string }
  | { type: 'ANGE_GARDIEN_REVIVE'; playerId: string; deadId: string }
  | { type: 'CAPITAINE_TAKE'; playerId: string; killerId: string }
  | { type: 'MAITRE_POUDRE_SPEND'; playerId: string; victimId: string; amount: number }
  | { type: 'GARDIEN_ANCRE_ABSORB'; playerId: string; victimId: string }
  | { type: 'BANQUIER_GAIN'; playerId: string }
```

Étendre `GameEvent` :
```ts
  // Passifs (Plan 3b)
  | { type: 'PASSIVE_TRIGGERED'; passive: CharacterId; playerId: string }
  | { type: 'PASSIVE_SKIPPED'; passive: CharacterId; playerId: string }
  | { type: 'PLAYER_REVIVED'; playerId: string; byPlayerId: string; gold: number }
```

Remplacer, dans l'event existant `PLAYER_DIED`, le type littéral de `cause` par `DeathCause` (équivalent, plus DRY) :
```ts
  | { type: 'PLAYER_DIED'; playerId: string; cause: DeathCause }
```

- [ ] **Step 2 : `applyGoldDelta` prend `s` et appelle `onDeath`**

Dans `packages/engine/src/gold.ts`, modifier la signature et le corps (le `cause` d'une mort par or est toujours `ZERO_GOLD`) :
```ts
import type { PlayerState, GameEvent, GameState, IslandMods } from './types.js';
import { onDeath, enqueueNeighborGainOffer } from './passives.js';

// ... defaultIslandMods inchange ...

export function changeGold(s: GameState, player: PlayerState, rawDelta: number, events: GameEvent[], kind: GoldKind): void {
  const m = s.islandMods;
  let delta = rawDelta;
  if (m) {
    if (kind === 'GAIN' && rawDelta > 0) {
      delta = m.noGoldGain ? 0 : Math.floor(rawDelta * m.goldGainMultiplier) + m.goldGainBonus;
    } else if (kind === 'LOSS' && rawDelta < 0) {
      delta = rawDelta - m.extraLossPerLoss;
    }
  }
  const before = player.gold;
  applyGoldDelta(s, player, delta, events);
  // Hook Banquier : un voisin a gagne de l'or (hors application d'effet d'Ile).
  if (kind === 'GAIN' && player.gold > before) {
    enqueueNeighborGainOffer(s, player.id);
  }
}

export function applyGoldDelta(s: GameState, player: PlayerState, delta: number, events: GameEvent[]): void {
  if (!player.alive) return;
  const before = player.gold;
  const after = Math.max(0, Math.min(player.maxGold, before + delta));
  const realDelta = after - before;
  if (realDelta === 0) return;
  player.gold = after;
  events.push({ type: 'GOLD_CHANGED', playerId: player.id, delta: realDelta, gold: after });
  if (after === 0) {
    player.alive = false;
    events.push({ type: 'PLAYER_DIED', playerId: player.id, cause: 'ZERO_GOLD' });
    onDeath(s, player.id, 'ZERO_GOLD', events);
  }
}
```

> Note : `gold.ts` et `passives.ts` s'importent mutuellement. C'est sans danger en ESM tant qu'aucun appel n'a lieu au niveau module (uniquement dans les fonctions). Garder les `import` en tête.

- [ ] **Step 3 : Créer `passives.ts` (socle)**

Créer `packages/engine/src/passives.ts` :
```ts
// packages/engine/src/passives.ts
import type { Action, GameState, GameEvent, PassiveOffer, DeathCause, PlayerState } from './types.js';

const PASSIVE_ACTION_TYPES = new Set<Action['type']>([
  'PASSIVE_SKIP', 'PIRATE_VENGEUR_STRIKE', 'ANGE_GARDIEN_REVIVE',
  'CAPITAINE_TAKE', 'MAITRE_POUDRE_SPEND', 'GARDIEN_ANCRE_ABSORB', 'BANQUIER_GAIN',
]);

export function isPassiveAction(action: Action): boolean {
  return PASSIVE_ACTION_TYPES.has(action.type);
}

const livingHolder = (s: GameState, id: string): PlayerState | undefined =>
  s.players.find((p) => p.alive && p.id === id);

/**
 * Crochet appele a chaque mort (par 0 or ou Planche), au site de mutation.
 * Empile les offres passives declenchees par la mort et applique les effets
 * deterministes (Croque-Mort). Les passifs concrets sont branches aux taches 2+.
 */
export function onDeath(s: GameState, deadId: string, cause: DeathCause, events: GameEvent[]): void {
  // (Branche par les taches suivantes : Croque-Mort, Pirate Vengeur, Ange Gardien.)
  void deadId; void cause; void events; void s;
}

/** Empile l'offre Banquier si un voisin du Banquier a gagne de l'or (branche tache 8). */
export function enqueueNeighborGainOffer(s: GameState, gainerId: string): void {
  void s; void gainerId;
}

/**
 * Revalide une offre contre l'etat courant : la cascade a pu l'invalider
 * (porteur mort, victime ressuscitee, etc.). Renvoie false => l'offre est jetee.
 * Chaque tache concrete enrichit ce switch.
 */
export function offerValid(s: GameState, offer: PassiveOffer): boolean {
  switch (offer.kind) {
    // Branche par les taches concretes. Par defaut : le porteur doit etre defini.
    default:
      return s.players.some((p) => p.id === offer.playerId);
  }
}

/** id -> CharacterId du passif (pour les events). */
function passiveCharacter(offer: PassiveOffer): Action['type'] extends never ? never : import('@oye/content').CharacterId {
  switch (offer.kind) {
    case 'PIRATE_VENGEUR': return 'pirate_vengeur';
    case 'ANGE_GARDIEN': return 'ange_gardien';
    case 'CAPITAINE': return 'capitaine';
    case 'MAITRE_POUDRE': return 'maitre_poudre';
    case 'GARDIEN_ANCRE': return 'gardien_ancre';
    case 'BANQUIER': return 'banquier';
  }
}

/**
 * Draine la file d'interruptions : jette les offres invalides, et pose
 * awaiting = PASSIVE sur la premiere offre valide. Appelee par `advance`.
 * Ne consomme PAS l'offre (c'est applyPassive qui la depile).
 */
export function drainInterrupts(s: GameState): void {
  const q = s.pendingInterrupts;
  if (!q) return;
  while (q.length > 0) {
    const offer = q[0]!;
    if (!offerValid(s, offer)) { q.shift(); continue; }
    s.awaiting = { type: 'PASSIVE', playerId: offer.playerId, offer };
    return;
  }
}

/**
 * Applique une action passive : valide qu'une offre PASSIVE est attendue de ce
 * joueur, depile l'offre en tete, applique l'effet (ou SKIP), pousse les events.
 * NE draine PAS (c'est `advance` qui re-draine apres).
 */
export function applyPassive(s: GameState, action: Action): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'PASSIVE') throw new Error('Aucune capacite passive attendue');
  if (action.playerId !== req.playerId) throw new Error(`Action passive inattendue de ${action.playerId}`);
  const offer = req.offer;
  const events: GameEvent[] = [];
  s.awaiting = null;
  s.pendingInterrupts?.shift(); // retire l'offre en tete (celle qu'on a proposee)

  if (action.type === 'PASSIVE_SKIP') {
    events.push({ type: 'PASSIVE_SKIPPED', passive: passiveCharacter(offer), playerId: offer.playerId });
    return events;
  }

  // Dispatch concret ajoute par les taches 2+.
  switch (action.type) {
    default:
      throw new Error(`Action passive non geree: ${action.type}`);
  }
}

/** Enumere les actions legales pour l'offre PASSIVE courante (toujours SKIP + options). */
export function enumeratePassiveActions(s: GameState): Action[] {
  const req = s.awaiting;
  if (!req || req.type !== 'PASSIVE') return [];
  const me = req.playerId;
  const actions: Action[] = [{ type: 'PASSIVE_SKIP', playerId: me }];
  // Options concretes ajoutees par les taches 2+ selon req.offer.kind.
  return actions;
}

export { livingHolder };
```

> Le type de retour bricolé de `passiveCharacter` est inutilement compliqué : remplacer par un type simple. Corriger en :
> ```ts
> import type { CharacterId } from '@oye/content';
> function passiveCharacter(offer: PassiveOffer): CharacterId { /* switch ci-dessus */ }
> ```
> et ajouter `CharacterId` à l'import de `@oye/content` en tête du fichier.

- [ ] **Step 4 : Brancher le drainage dans `advance`**

Dans `packages/engine/src/phases.ts`, importer puis appeler le drainage en tête de boucle, **avant** l'évaluation de la victoire :
```ts
import { drainInterrupts } from './passives.js';
```
Dans la boucle `for` d'`advance`, juste après `if (s.phase === 'TERMINE' || s.awaiting) return s;` :
```ts
    // Resoudre les interruptions de passifs avant toute progression / victoire.
    if (s.pendingInterrupts && s.pendingInterrupts.length > 0) {
      drainInterrupts(s);
      if (s.awaiting) return s;
    }
```

- [ ] **Step 5 : Router dans `actions.ts`**

Dans `packages/engine/src/actions.ts` :
```ts
import { applyAbility, isAbilityAction, enumerateAbilityActions } from './abilities.js';
import { applyPassive, isPassiveAction, enumeratePassiveActions } from './passives.js';
```
Dans `applyAction`, ajouter une branche avant le `if (isAbilityAction…)` :
```ts
  if (isPassiveAction(action)) {
    events.push(...applyPassive(s, action));
  } else if (isAbilityAction(action)) {
    events.push(...applyAbility(s, action));
  } else {
    // switch vote inchange
  }
```
Dans `enumerateLegalActions`, gérer le cas `PASSIVE` :
```ts
  if (a.type === 'ABILITY') return enumerateAbilityActions(state);
  if (a.type === 'PASSIVE') return enumeratePassiveActions(state);
```

- [ ] **Step 6 : Mettre à jour les appels `applyGoldDelta` (signature `s` en tête)**

Dans `packages/engine/src/voting.ts`, les deux appels (`resolveForcedVote`, `declareVote`) passent désormais `s` :
```ts
applyGoldDelta(s, voter, -vote.cost, events);
// ...
applyGoldDelta(s, player, -vote.cost, events);
```
Et `eliminate` appelle `onDeath` (la mort Planche met l'or à 0 puis tue) :
```ts
import { onDeath } from './passives.js';
// dans eliminate, apres avoir mis alive=false/gold=0 et construit l'event :
function eliminate(s: GameState, targetId: string): GameEvent[] {
  const target = s.players.find((p) => p.id === targetId)!;
  target.alive = false;
  target.gold = 0;
  const events: GameEvent[] = [{ type: 'PLAYER_DIED', playerId: targetId, cause: 'PLANCHE' }];
  onDeath(s, targetId, 'PLANCHE', events);
  return events;
}
```
> `eliminate` retournait un littéral ; le réécrire comme ci-dessus pour pouvoir appeler `onDeath`.

Dans `packages/engine/src/abilities.ts`, mettre à jour les appels `changeGold` (inchangés, ils passent déjà `s`) — rien à faire ici sauf à la Task 5.

- [ ] **Step 7 : Test framework (TDD)**

Créer `packages/engine/src/passives.test.ts`. Construire un `GameState` minimal (s'inspirer du setup des tests voisins) et vérifier le drainage générique avec une offre factice valide (utiliser `PIRATE_VENGEUR` dont la validité par défaut = porteur existe) :

```ts
import { describe, it, expect } from 'vitest';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { drainInterrupts } from './passives.js';
import type { GameState } from './types.js';

function baseState(): GameState {
  // Reutiliser le helper de creation des tests voisins ; a minima un etat NUIT
  // sans awaiting, avec 2+ joueurs vivants. Adapter au style du fichier.
  // ... (l'implementeur construit un GameState coherent) ...
}

describe('framework interruptions', () => {
  it('drainInterrupts pose awaiting=PASSIVE sur la premiere offre valide', () => {
    const s = baseState();
    s.pendingInterrupts = [{ kind: 'PIRATE_VENGEUR', playerId: s.players[0]!.id }];
    drainInterrupts(s);
    expect(s.awaiting).toEqual({ type: 'PASSIVE', playerId: s.players[0]!.id, offer: { kind: 'PIRATE_VENGEUR', playerId: s.players[0]!.id } });
  });

  it('PASSIVE_SKIP consomme l offre et libere awaiting', () => {
    const s = baseState();
    s.pendingInterrupts = [{ kind: 'PIRATE_VENGEUR', playerId: s.players[0]!.id }];
    const drained = advance(s);
    expect(drained.awaiting?.type).toBe('PASSIVE');
    const actions = enumerateLegalActions(drained, s.players[0]!.id);
    expect(actions).toContainEqual({ type: 'PASSIVE_SKIP', playerId: s.players[0]!.id });
    const { state } = applyAction(drained, { type: 'PASSIVE_SKIP', playerId: s.players[0]!.id });
    expect(state.awaiting?.type).not.toBe('PASSIVE');
    expect(state.pendingInterrupts?.length ?? 0).toBe(0);
  });
});
```

- [ ] **Step 8 : `startNextRound` réinitialise la file**

Dans `packages/engine/src/phases.ts`, `startNextRound` : ajouter `s.pendingInterrupts = [];` à côté des autres resets per-tour.

- [ ] **Step 9 : Lancer toute la suite + typecheck**

```bash
npm run -w @oye/engine test && npm run -w @oye/engine typecheck
```
Attendu : 150 tests existants toujours verts + les nouveaux du framework. 0 erreur de type.

- [ ] **Step 10 : Commit**
```bash
git add packages/engine/src/types.ts packages/engine/src/gold.ts packages/engine/src/passives.ts packages/engine/src/passives.test.ts packages/engine/src/voting.ts packages/engine/src/abilities.ts packages/engine/src/phases.ts packages/engine/src/actions.ts
git commit -m "feat(engine): framework d'interruptions de passifs (file + drainage + dispatch)"
```

---

## Task 2 : Croque-Mort (+1 or à chaque mort par 0 or)

**Files:**
- Modify: `packages/engine/src/passives.ts` (dans `onDeath`)
- Test: `packages/engine/src/croque_mort.test.ts`

**Contexte :** « Chaque fois qu'un joueur meurt à 0 or : +1 or. » **Déterministe, sans choix** → appliqué inline dans `onDeath`, pas d'offre. Uniquement sur `cause === 'ZERO_GOLD'` (décision : pas sur Planche). Tous les Croque-Mort vivants (≠ le mort) gagnent +1 via `changeGold` GAIN (respecte `islandMods`). Le gain peut lui-même déclencher le Banquier (Task 8) — cohérent via la file.

- [ ] **Step 1 : Test (TDD)** — `croque_mort.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import { changeGold } from './gold.js';
import { defaultIslandMods } from './gold.js';
// construire un GameState avec un croque_mort vivant et une victime a 1 or ;
// infliger -1 via changeGold LOSS => victime morte (0) => croque_mort +1.
```
Cas couverts :
1. Une mort par 0 or → chaque Croque-Mort vivant gagne +1.
2. Le Croque-Mort qui meurt lui-même ne se crédite pas.
3. Une mort en Planche (`onDeath(..., 'PLANCHE')`) ne crédite **pas** le Croque-Mort.
4. Le Croque-Mort à 7 or (max) ne dépasse pas (no-op).

- [ ] **Step 2 : Implémentation** — dans `onDeath` (`passives.ts`)

Ajouter en tête de `onDeath`, avant les empilages d'offres :
```ts
import { changeGold } from './gold.js';
// ...
export function onDeath(s: GameState, deadId: string, cause: DeathCause, events: GameEvent[]): void {
  if (cause === 'ZERO_GOLD') {
    for (const cm of s.players.filter((p) => p.alive && p.character === 'croque_mort' && p.id !== deadId)) {
      changeGold(s, cm, +1, events, 'GAIN');
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'croque_mort', playerId: cm.id });
    }
  }
  // (Pirate Vengeur / Ange Gardien : taches 3-4.)
}
```
> Attention au cycle d'import `passives.ts` ↔ `gold.ts` : l'import de `changeGold` est utilisé uniquement dans le corps de fonction (pas au top-level), donc OK en ESM.

- [ ] **Step 3 : Lancer test + typecheck**
```bash
npm run -w @oye/engine test croque_mort && npm run -w @oye/engine typecheck
```
- [ ] **Step 4 : Commit**
```bash
git add packages/engine/src/passives.ts packages/engine/src/croque_mort.test.ts
git commit -m "feat(engine): passif Croque-Mort (+1 or a chaque mort par 0 or)"
```

---

## Task 3 : Pirate Vengeur (à sa mort, −5 or à une cible)

**Files:**
- Modify: `packages/engine/src/types.ts` (rien de plus — variantes déjà ajoutées Task 1)
- Modify: `packages/engine/src/passives.ts` (`onDeath`, `offerValid`, `applyPassive`, `enumeratePassiveActions`)
- Test: `packages/engine/src/pirate_vengeur.test.ts`

**Contexte :** « À sa mort : −5 or au personnage de son choix, immédiatement. » Déclenché par la mort **du Pirate Vengeur lui-même**, quelle qu'en soit la cause. Le Vengeur est mort mais agit (offre référencée par son id). Cible : tout joueur **vivant ≠ lui** ; **le Gouverneur reste ciblable** par une perte d'or (l'immunité Gouverneur ne concerne que la Planche). La perte de −5 utilise `changeGold` LOSS (peut tuer la cible → cascade). Empilé **avant** l'Ange Gardien (Task 4).

- [ ] **Step 1 : Test (TDD)** — `pirate_vengeur.test.ts`

1. Le Pirate Vengeur meurt (à 0 or) → `advance` pose `awaiting = PASSIVE` (kind `PIRATE_VENGEUR`, playerId = vengeur).
2. `enumerateLegalActions` propose `PASSIVE_SKIP` + une `PIRATE_VENGEUR_STRIKE` par cible vivante ≠ lui (Gouverneur inclus).
3. `PIRATE_VENGEUR_STRIKE` sur une cible à 6 or → cible passe à 1 ; event `GOLD_CHANGED delta -5`.
4. Cible à 3 or → meurt (0), `PLAYER_DIED ZERO_GOLD` ; si un Croque-Mort vit, il gagne +1 (cascade).
5. `PASSIVE_SKIP` → aucune perte.

- [ ] **Step 2 : `onDeath` empile l'offre**

Dans `onDeath`, après le bloc Croque-Mort :
```ts
  s.pendingInterrupts ??= [];
  const dead = s.players.find((p) => p.id === deadId);
  if (dead && dead.character === 'pirate_vengeur') {
    s.pendingInterrupts.push({ kind: 'PIRATE_VENGEUR', playerId: dead.id });
  }
```

- [ ] **Step 3 : `offerValid`** — cas `PIRATE_VENGEUR`

```ts
    case 'PIRATE_VENGEUR':
      // Le vengeur est mort ; l'offre tient s'il existe au moins une cible vivante.
      return s.players.some((p) => p.alive && p.id !== offer.playerId);
```

- [ ] **Step 4 : `enumeratePassiveActions`** — options `PIRATE_VENGEUR`

```ts
  const offer = req.offer;
  if (offer.kind === 'PIRATE_VENGEUR') {
    for (const t of s.players.filter((p) => p.alive && p.id !== me)) {
      actions.push({ type: 'PIRATE_VENGEUR_STRIKE', playerId: me, targetId: t.id });
    }
  }
```

- [ ] **Step 5 : `applyPassive`** — cas `PIRATE_VENGEUR_STRIKE`

```ts
    case 'PIRATE_VENGEUR_STRIKE': {
      const target = s.players.find((p) => p.id === action.targetId);
      if (!target || !target.alive) throw new Error('Cible invalide (Pirate Vengeur)');
      changeGold(s, target, -5, events, 'LOSS');
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'pirate_vengeur', playerId: offer.playerId });
      return events;
    }
```

- [ ] **Step 6 : test + typecheck + commit**
```bash
npm run -w @oye/engine test pirate_vengeur && npm run -w @oye/engine typecheck
git add packages/engine/src/passives.ts packages/engine/src/pirate_vengeur.test.ts
git commit -m "feat(engine): passif Pirate Vengeur (-5 or a sa mort)"
```

---

## Task 4 : Ange Gardien (ressuscite un mort par 0 or à 2 or contre 4)

**Files:**
- Modify: `packages/engine/src/passives.ts`
- Test: `packages/engine/src/ange_gardien.test.ts`

**Contexte :** « Quand un autre joueur meurt à 0 or (hors Planche, hors Gouverneur) : sacrifie 4 or pour le ressusciter à 2 or. Peut y laisser sa propre vie. » Offre faite à chaque Ange Gardien vivant ayant **≥4 or** (≠ le mort), uniquement si `cause === 'ZERO_GOLD'` et `mort.character !== 'gouverneur'`. La résurrection : le mort repasse `alive=true`, `gold=2` (event `PLAYER_REVIVED`) ; l'Ange perd 4 (`changeGold` LOSS → s'il tombe à 0, il meurt à son tour → cascade, « peut y laisser sa propre vie »). Empilé **après** le Pirate Vengeur.

- [ ] **Step 1 : Test (TDD)** — `ange_gardien.test.ts`

1. Un joueur (≠ Gouverneur) meurt à 0 or, un Ange Gardien vivant a 5 or → `awaiting = PASSIVE` kind `ANGE_GARDIEN`.
2. `ANGE_GARDIEN_REVIVE` → mort ressuscité (`alive=true`, `gold=2`, event `PLAYER_REVIVED`), Ange passe de 5 à 1.
3. Ange avec exactement 4 or → après résurrection il tombe à 0 → meurt (`PLAYER_DIED ZERO_GOLD`). (Et déclenche un éventuel Croque-Mort/Ange Gardien tiers en cascade.)
4. Mort en Planche → **aucune** offre Ange Gardien.
5. Mort du Gouverneur → **aucune** offre.
6. Ange avec 3 or → pas d'offre (non solvable).
7. `PASSIVE_SKIP` → le mort reste mort.

- [ ] **Step 2 : `onDeath` empile l'offre**

Après l'empilage Pirate Vengeur :
```ts
  if (cause === 'ZERO_GOLD' && dead && dead.character !== 'gouverneur') {
    for (const ag of s.players.filter((p) => p.alive && p.character === 'ange_gardien' && p.id !== deadId && p.gold >= 4)) {
      s.pendingInterrupts.push({ kind: 'ANGE_GARDIEN', playerId: ag.id, deadId });
    }
  }
```

- [ ] **Step 3 : `offerValid`** — cas `ANGE_GARDIEN`

```ts
    case 'ANGE_GARDIEN': {
      const ange = s.players.find((p) => p.id === offer.playerId);
      const dead = s.players.find((p) => p.id === offer.deadId);
      // Tient si l'Ange est vivant & solvable et que la cible est toujours morte.
      return !!ange && ange.alive && ange.gold >= 4 && !!dead && !dead.alive;
    }
```

- [ ] **Step 4 : `enumeratePassiveActions`** — option `ANGE_GARDIEN`

```ts
  if (offer.kind === 'ANGE_GARDIEN') {
    actions.push({ type: 'ANGE_GARDIEN_REVIVE', playerId: me, deadId: offer.deadId });
  }
```

- [ ] **Step 5 : `applyPassive`** — cas `ANGE_GARDIEN_REVIVE`

```ts
    case 'ANGE_GARDIEN_REVIVE': {
      const ange = s.players.find((p) => p.id === offer.playerId)!;
      const dead = s.players.find((p) => p.id === (offer as { deadId: string }).deadId);
      if (!dead || dead.alive) throw new Error('Cible deja vivante (Ange Gardien)');
      if (ange.gold < 4) throw new Error('Or insuffisant (Ange Gardien)');
      dead.alive = true;
      dead.gold = 2;
      events.push({ type: 'PLAYER_REVIVED', playerId: dead.id, byPlayerId: ange.id, gold: 2 });
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'ange_gardien', playerId: ange.id });
      changeGold(s, ange, -4, events, 'LOSS'); // peut tuer l'Ange (cascade)
      return events;
    }
```
> `offer.deadId` n'est accessible que sur la variante `ANGE_GARDIEN` ; comme le `switch` est sur `action.type`, récupérer `deadId` depuis `action` (qui le porte) plutôt que `offer` : utiliser `action.deadId`. Préférer `action.deadId` pour le type-narrowing propre.

Donc corriger en :
```ts
      const dead = s.players.find((p) => p.id === action.deadId);
```

- [ ] **Step 6 : test + typecheck + commit**
```bash
npm run -w @oye/engine test ange_gardien && npm run -w @oye/engine typecheck
git add packages/engine/src/passives.ts packages/engine/src/ange_gardien.test.ts
git commit -m "feat(engine): passif Ange Gardien (resurrection a 2 or contre 4)"
```

---

## Task 5 : Capitaine + empilage des offres de perte par capacité (`damage`)

**Files:**
- Modify: `packages/engine/src/abilities.ts` (`damage`)
- Modify: `packages/engine/src/passives.ts` (`enqueueAbilityLossOffers`, `offerValid`, `applyPassive`, `enumeratePassiveActions`)
- Test: `packages/engine/src/capitaine.test.ts`

**Contexte :** « Quand un joueur en tue un autre via une capacité : peut lui prendre 1 or, immédiatement. » Déclenché quand `damage` rend une cible **morte** (perte par capacité mortelle). Le tueur = `attackerId`. Chaque Capitaine vivant (≠ tueur, ≠ victime) peut prendre **1 or au tueur** (transfert NEUTRAL : −1 tueur, +1 Capitaine). Cette tâche pose aussi le **point d'empilage commun** des trois passifs de perte par capacité (`enqueueAbilityLossOffers`), dans l'ordre **Gardien de l'Ancre → Maître de la Poudre → Capitaine** (les deux premiers sont branchés Tasks 6-7, mais on crée la fonction ici en n'empilant que le Capitaine, avec des `TODO` clairs).

> Ordre d'empilage dans `damage` : la **mort** (via `changeGold`→`applyGoldDelta`→`onDeath`) empile déjà Pirate Vengeur/Ange Gardien **pendant** l'appel `changeGold`. On empile ensuite les offres de perte. La file résultante : `[…morts…, GARDIEN_ANCRE, MAITRE_POUDRE, CAPITAINE]`.

- [ ] **Step 1 : Test (TDD)** — `capitaine.test.ts`

1. Un Flibustier tire (−3) sur une cible à 3 or → cible meurt → `awaiting` cascade contient une offre `CAPITAINE` (après résolution des éventuelles offres de mort). Vérifier qu'à terme une offre `CAPITAINE { killerId: flibustier, victimId: cible }` est présentée à un Capitaine vivant.
2. `CAPITAINE_TAKE` → tueur −1, Capitaine +1 (events `GOLD_CHANGED`).
3. Perte **non mortelle** par capacité → **pas** d'offre Capitaine.
4. Tueur = le Capitaine lui-même → pas d'offre (`killerId === capitaine.id` exclu).
5. `PASSIVE_SKIP` → pas de transfert.

> Pour isoler : `s.islandMods = defaultIslandMods()` (pas de Œil-pour-œil), un seul Capitaine, pas d'autres passifs.

- [ ] **Step 2 : `enqueueAbilityLossOffers`** dans `passives.ts`

```ts
/**
 * Empile les offres des passifs reactifs a une PERTE causee par une capacite.
 * Ordre : Gardien de l'Ancre -> Maitre de la Poudre -> Capitaine.
 * @param preGold or de la victime AVANT le coup ; `realized` la perte effective.
 */
export function enqueueAbilityLossOffers(
  s: GameState, attackerId: string, victimId: string, preGold: number, realized: number,
): void {
  if (realized <= 0) return;
  const victim = s.players.find((p) => p.id === victimId);
  const lethal = !!victim && !victim.alive;
  s.pendingInterrupts ??= [];
  // Gardien de l'Ancre : tache 7 (empilage ajoute la-bas).
  // Maitre de la Poudre : tache 6 (empilage ajoute la-bas).
  // Capitaine : si la victime est morte du coup.
  if (lethal) {
    for (const cap of s.players.filter((p) => p.alive && p.character === 'capitaine' && p.id !== attackerId && p.id !== victimId)) {
      s.pendingInterrupts.push({ kind: 'CAPITAINE', playerId: cap.id, killerId: attackerId, victimId });
    }
  }
  void preGold;
}
```
> Tasks 6 et 7 inséreront leurs `push` **avant** le bloc Capitaine pour respecter l'ordre Gardien → Maître → Capitaine.

- [ ] **Step 3 : Brancher dans `damage` (`abilities.ts`)**

```ts
import { enqueueAbilityLossOffers } from './passives.js';

function damage(s: GameState, attackerId: string, target: PlayerState, amount: number, events: GameEvent[]): void {
  const preGold = target.gold;
  changeGold(s, target, -amount, events, 'LOSS');
  const realized = preGold - target.gold;
  if (s.islandMods?.retaliateOnLoss) {
    const attacker = s.players.find((p) => p.id === attackerId);
    if (attacker && attacker.alive && attacker.id !== target.id) changeGold(s, attacker, -1, events, 'LOSS');
  }
  enqueueAbilityLossOffers(s, attackerId, target.id, preGold, realized);
}
```

- [ ] **Step 4 : `offerValid`** — cas `CAPITAINE`

```ts
    case 'CAPITAINE': {
      const cap = s.players.find((p) => p.id === offer.playerId);
      const killer = s.players.find((p) => p.id === offer.killerId);
      const victim = s.players.find((p) => p.id === offer.victimId);
      // Tient si le Capitaine vit, le tueur vit (pour lui prendre 1) et la victime est bien morte.
      return !!cap && cap.alive && !!killer && killer.alive && killer.gold > 0 && !!victim && !victim.alive;
    }
```

- [ ] **Step 5 : `enumeratePassiveActions`** — option `CAPITAINE`

```ts
  if (offer.kind === 'CAPITAINE') {
    actions.push({ type: 'CAPITAINE_TAKE', playerId: me, killerId: offer.killerId });
  }
```

- [ ] **Step 6 : `applyPassive`** — cas `CAPITAINE_TAKE`

```ts
    case 'CAPITAINE_TAKE': {
      const cap = s.players.find((p) => p.id === offer.playerId)!;
      const killer = s.players.find((p) => p.id === action.killerId);
      if (!killer || !killer.alive || killer.gold <= 0) throw new Error('Tueur invalide (Capitaine)');
      changeGold(s, killer, -1, events, 'NEUTRAL');
      changeGold(s, cap, +1, events, 'NEUTRAL');
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'capitaine', playerId: cap.id });
      return events;
    }
```
> Transfert **NEUTRAL** (non modifié par l'Île) : c'est un vol, pas un gain de production. Cohérent avec la Voleuse.

- [ ] **Step 7 : test + typecheck + commit**
```bash
npm run -w @oye/engine test capitaine && npm run -w @oye/engine typecheck
git add packages/engine/src/abilities.ts packages/engine/src/passives.ts packages/engine/src/capitaine.test.ts
git commit -m "feat(engine): passif Capitaine (prend 1 or au tueur) + empilage pertes par capacite"
```

---

## Task 6 : Maître de la Poudre (amplifie une perte par capacité, jusqu'à +3)

**Files:**
- Modify: `packages/engine/src/passives.ts` (`enqueueAbilityLossOffers`, `offerValid`, `applyPassive`, `enumeratePassiveActions`)
- Test: `packages/engine/src/maitre_poudre.test.ts`

**Contexte :** « Quand un joueur perd de l'or, peut dépenser de l'or pour lui en faire perdre autant de plus (jusqu'à 3). » Restreint aux **pertes par capacité** (décision). Le Maître dépense `k` (1..3, et `k ≤ son or − 1` pour ne pas se suicider ? — non : dépenser de l'or peut le tuer ? Le livret ne l'interdit pas, mais « dépenser » suppose qu'il a l'or. Défaut : `1 ≤ k ≤ min(3, maitre.gold)` ; dépenser tout son or est permis et peut le tuer → cohérent avec « peut y laisser sa vie » des autres passifs). La victime perd `k` de plus (`changeGold` LOSS → peut la tuer → cascade). Offre faite **uniquement si la victime est encore vivante** après le coup initial (amplifier une perte sur un mort n'a pas de sens).

- [ ] **Step 1 : Test (TDD)** — `maitre_poudre.test.ts`

1. Gouverneur draine (−2) une cible à 6 or (→ 4) ; un Maître de la Poudre vivant a 3 or → offre `MAITRE_POUDRE { victimId }`.
2. `enumerateLegalActions` propose `PASSIVE_SKIP` + `MAITRE_POUDRE_SPEND amount=1..3` (bornés par l'or du Maître).
3. `MAITRE_POUDRE_SPEND amount=2` → Maître −2, victime −2 supplémentaires (events).
4. Perte mortelle (victime morte) → **pas** d'offre Maître (mais offre Capitaine via Task 5).
5. Maître à 0 or → pas d'offre.

- [ ] **Step 2 : `enqueueAbilityLossOffers`** — insérer le bloc Maître **avant** le bloc Capitaine

```ts
  // Maitre de la Poudre : amplifier, seulement si la victime a survecu au coup initial.
  if (victim && victim.alive) {
    for (const mp of s.players.filter((p) => p.alive && p.character === 'maitre_poudre' && p.id !== victimId && p.gold > 0)) {
      s.pendingInterrupts.push({ kind: 'MAITRE_POUDRE', playerId: mp.id, victimId });
    }
  }
```

- [ ] **Step 3 : `offerValid`** — cas `MAITRE_POUDRE`

```ts
    case 'MAITRE_POUDRE': {
      const mp = s.players.find((p) => p.id === offer.playerId);
      const victim = s.players.find((p) => p.id === offer.victimId);
      return !!mp && mp.alive && mp.gold > 0 && !!victim && victim.alive;
    }
```

- [ ] **Step 4 : `enumeratePassiveActions`** — options `MAITRE_POUDRE`

```ts
  if (offer.kind === 'MAITRE_POUDRE') {
    const mp = s.players.find((p) => p.id === me);
    const maxK = Math.min(3, mp?.gold ?? 0);
    for (let k = 1; k <= maxK; k++) {
      actions.push({ type: 'MAITRE_POUDRE_SPEND', playerId: me, victimId: offer.victimId, amount: k });
    }
  }
```

- [ ] **Step 5 : `applyPassive`** — cas `MAITRE_POUDRE_SPEND`

```ts
    case 'MAITRE_POUDRE_SPEND': {
      const mp = s.players.find((p) => p.id === offer.playerId)!;
      const victim = s.players.find((p) => p.id === action.victimId);
      const k = action.amount;
      if (!Number.isInteger(k) || k < 1 || k > 3) throw new Error('Montant invalide (Maitre de la Poudre)');
      if (mp.gold < k) throw new Error('Or insuffisant (Maitre de la Poudre)');
      if (!victim || !victim.alive) throw new Error('Cible invalide (Maitre de la Poudre)');
      changeGold(s, mp, -k, events, 'NEUTRAL');     // depense (non aggravee par l'Ile)
      changeGold(s, victim, -k, events, 'LOSS');    // perte infligee (peut tuer)
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'maitre_poudre', playerId: mp.id });
      return events;
    }
```

- [ ] **Step 6 : test + typecheck + commit**
```bash
npm run -w @oye/engine test maitre_poudre && npm run -w @oye/engine typecheck
git add packages/engine/src/passives.ts packages/engine/src/maitre_poudre.test.ts
git commit -m "feat(engine): passif Maitre de la Poudre (amplifie une perte par capacite, +1..3)"
```

---

## Task 7 : Gardien de l'Ancre (encaisse une perte par capacité à la place)

**Files:**
- Modify: `packages/engine/src/passives.ts` (`enqueueAbilityLossOffers`, `offerValid`, `applyPassive`, `enumeratePassiveActions`)
- Test: `packages/engine/src/gardien_ancre.test.ts`

**Contexte :** « À tout moment, encaisse une perte d'or à la place d'un autre joueur. » Implémenté comme **redirection rétroactive** d'une perte par capacité (décision) : la victime est **restaurée à son or d'avant le coup** (`preGold`, ressuscitée si le coup l'avait tuée), et le Gardien **subit le montant** `amount` (`changeGold` LOSS → peut le tuer → cascade). Offre empilée **en premier** (avant Maître de la Poudre et Capitaine) pour qu'il puisse annuler une perte avant son amplification/exploitation. La revalidation gère les conflits : si le Gardien absorbe et **ressuscite** la victime, les offres Maître/Capitaine en aval deviennent invalides (victime de nouveau vivante) et sont jetées.

- [ ] **Step 1 : Test (TDD)** — `gardien_ancre.test.ts`

1. Flibustier tire (−3) sur une cible à 5 or (→ 2) ; un Gardien de l'Ancre vivant à 6 or → offre `GARDIEN_ANCRE { victimId, amount:3, preGold:5, lethal:false }` (présentée **avant** d'éventuelles autres offres).
2. `GARDIEN_ANCRE_ABSORB` → victime restaurée à 5, Gardien passe de 6 à 3.
3. Coup mortel : cible à 2 or subit −3 (meurt) → offre `GARDIEN_ANCRE { lethal:true }` ; `ABSORB` → victime **ressuscitée** à `preGold=2` (`alive=true`, event `PLAYER_REVIVED`), Gardien −3 ; l'offre Capitaine en aval devient invalide (victime vivante) → jetée.
4. `PASSIVE_SKIP` → la perte demeure.
5. Gardien = la victime → pas d'offre.

- [ ] **Step 2 : `enqueueAbilityLossOffers`** — insérer le bloc Gardien **tout en premier** (avant Maître, avant Capitaine)

```ts
  // Gardien de l'Ancre : redirige toute la perte (en premier).
  for (const ga of s.players.filter((p) => p.character === 'gardien_ancre' && p.id !== victimId && (p.alive || p.id === victimId))) {
    // un Gardien vivant uniquement :
    if (!ga.alive) continue;
    s.pendingInterrupts.push({ kind: 'GARDIEN_ANCRE', playerId: ga.id, victimId, amount: realized, preGold, lethal: !!victim && !victim.alive });
  }
```
> Simplifier : `s.players.filter((p) => p.alive && p.character === 'gardien_ancre' && p.id !== victimId)`.

- [ ] **Step 3 : `offerValid`** — cas `GARDIEN_ANCRE`

```ts
    case 'GARDIEN_ANCRE': {
      const ga = s.players.find((p) => p.id === offer.playerId);
      // Tient tant que le Gardien est vivant (il peut choisir d'absorber meme une perte non mortelle).
      return !!ga && ga.alive;
    }
```

- [ ] **Step 4 : `enumeratePassiveActions`** — option `GARDIEN_ANCRE`

```ts
  if (offer.kind === 'GARDIEN_ANCRE') {
    actions.push({ type: 'GARDIEN_ANCRE_ABSORB', playerId: me, victimId: offer.victimId });
  }
```

- [ ] **Step 5 : `applyPassive`** — cas `GARDIEN_ANCRE_ABSORB`

```ts
    case 'GARDIEN_ANCRE_ABSORB': {
      const ga = s.players.find((p) => p.id === offer.playerId)!;
      const o = offer as Extract<PassiveOffer, { kind: 'GARDIEN_ANCRE' }>;
      const victim = s.players.find((p) => p.id === o.victimId)!;
      // Restaurer la victime a son or d'avant le coup (ressusciter si besoin).
      if (!victim.alive) {
        victim.alive = true;
        victim.gold = o.preGold;
        events.push({ type: 'PLAYER_REVIVED', playerId: victim.id, byPlayerId: ga.id, gold: o.preGold });
      } else {
        const restore = o.preGold - victim.gold;
        if (restore > 0) { victim.gold = o.preGold; events.push({ type: 'GOLD_CHANGED', playerId: victim.id, delta: restore, gold: victim.gold }); }
      }
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'gardien_ancre', playerId: ga.id });
      changeGold(s, ga, -o.amount, events, 'LOSS'); // le Gardien encaisse (peut le tuer)
      return events;
    }
```
> Le `PassiveOffer` est porté par `req.offer` (= `offer` dans le scope) — `action` (GARDIEN_ANCRE_ABSORB) ne porte que `victimId`. On lit `preGold`/`amount` depuis `offer`. Le narrowing via `Extract<…>` est sûr car on est dans le `case` correspondant.

- [ ] **Step 6 : test + typecheck + commit**
```bash
npm run -w @oye/engine test gardien_ancre && npm run -w @oye/engine typecheck
git add packages/engine/src/passives.ts packages/engine/src/gardien_ancre.test.ts
git commit -m "feat(engine): passif Gardien de l'Ancre (redirige une perte par capacite)"
```

---

## Task 8 : Banquier (un voisin gagne hors Île → +1 mais ne vote pas)

**Files:**
- Modify: `packages/engine/src/island-effects.ts` (drapeau `_applyingIsland`) ou `phases.ts` (autour de `applyIslandEffect`)
- Modify: `packages/engine/src/types.ts` (`_applyingIsland?: boolean` sur `GameState`)
- Modify: `packages/engine/src/passives.ts` (`enqueueNeighborGainOffer`, `offerValid`, `applyPassive`, `enumeratePassiveActions`)
- Test: `packages/engine/src/banquier.test.ts`

**Contexte :** « Si un voisin (gauche/droite) gagne de l'or (hors Carte Île), peut gagner +1 or aussi, mais alors ne vote pas ce tour. » Le hook est déjà posé Task 1 (`changeGold` GAIN → `enqueueNeighborGainOffer`). Il faut : (a) **exclure les gains issus d'un effet d'Île** via un drapeau `_applyingIsland` posé autour de `applyIslandEffect` ; (b) empiler l'offre pour chaque Banquier vivant **voisin immédiat** du gagnant (≠ le gagnant) **et qui n'a pas déjà opté ce tour** (sinon double gain). Opter : Banquier **+1** (`changeGold` GAIN — qui pourrait re-déclencher un voisin Banquier : borné par le drapeau « a déjà opté » = `cannotVote`) et pose `cannotVote = true`.

- [ ] **Step 1 : Drapeau `_applyingIsland`**

Dans `types.ts`, sur `GameState` :
```ts
  /** Vrai pendant l'application d'un effet de Carte Ile (gele le hook Banquier). */
  _applyingIsland?: boolean;
```
Dans `island-effects.ts`, `applyIslandEffect` :
```ts
export function applyIslandEffect(s: GameState, islandId: string, events: GameEvent[]): void {
  const effect = ISLAND_EFFECTS[islandId];
  if (effect) {
    s._applyingIsland = true;
    try { effect(s, events); } finally { s._applyingIsland = false; }
    events.push({ type: 'ISLAND_EFFECT_APPLIED', islandId });
  }
}
```

- [ ] **Step 2 : Test (TDD)** — `banquier.test.ts`

1. Un Médecin soigne (+3) son voisin direct ; un Banquier est l'autre voisin du soigné → offre `BANQUIER { neighborId }`.
2. `BANQUIER_GAIN` → Banquier +1 et `cannotVote = true`.
3. Le même Banquier ne reçoit **pas** de 2ᵉ offre s'il a déjà opté (cannotVote) le même tour.
4. Un gain via **effet d'Île** (`coffre_tresor` +1 à tous) ne déclenche **aucune** offre Banquier.
5. `PASSIVE_SKIP` → Banquier vote normalement (pas de `cannotVote`).
6. Le gagnant n'est pas voisin du Banquier → pas d'offre.

- [ ] **Step 3 : `enqueueNeighborGainOffer`** (`passives.ts`)

```ts
import { neighbors } from './board.js';
// ...
export function enqueueNeighborGainOffer(s: GameState, gainerId: string): void {
  if (s._applyingIsland) return; // gains d'Ile exclus
  const [left, right] = neighbors(s, gainerId);
  s.pendingInterrupts ??= [];
  for (const b of s.players.filter((p) => p.alive && p.character === 'banquier' && p.id !== gainerId && !p.cannotVote)) {
    if (b.id !== left && b.id !== right) continue;
    // eviter les doublons d'offre deja en file pour ce Banquier
    if (s.pendingInterrupts.some((o) => o.kind === 'BANQUIER' && o.playerId === b.id)) continue;
    s.pendingInterrupts.push({ kind: 'BANQUIER', playerId: b.id, neighborId: gainerId });
  }
}
```
> `neighbors(s, id)` renvoie `[gaucheId, droiteId]` (voir `board.ts`). Vérifier la signature exacte côté `board.ts` et l'adapter.

- [ ] **Step 4 : `offerValid`** — cas `BANQUIER`

```ts
    case 'BANQUIER': {
      const b = s.players.find((p) => p.id === offer.playerId);
      return !!b && b.alive && !b.cannotVote;
    }
```

- [ ] **Step 5 : `enumeratePassiveActions`** — option `BANQUIER`

```ts
  if (offer.kind === 'BANQUIER') {
    actions.push({ type: 'BANQUIER_GAIN', playerId: me });
  }
```

- [ ] **Step 6 : `applyPassive`** — cas `BANQUIER_GAIN`

```ts
    case 'BANQUIER_GAIN': {
      const b = s.players.find((p) => p.id === offer.playerId)!;
      b.cannotVote = true;                 // poser AVANT le gain (evite l'auto-re-declenchement)
      changeGold(s, b, +1, events, 'GAIN');
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'banquier', playerId: b.id });
      return events;
    }
```

- [ ] **Step 7 : test + typecheck + commit**
```bash
npm run -w @oye/engine test banquier && npm run -w @oye/engine typecheck
git add packages/engine/src/types.ts packages/engine/src/island-effects.ts packages/engine/src/passives.ts packages/engine/src/banquier.test.ts
git commit -m "feat(engine): passif Banquier (+1 sur gain d'un voisin hors Ile, ne vote pas)"
```

---

## Task 9 : Golden d'intégration + revue finale

**Files:**
- Create: `packages/engine/src/game-passifs.golden.test.ts`
- Modify: `packages/engine/src/index.ts` (exporter `PassiveOffer`, `DeathCause` si utile au serveur/IA)

**Contexte :** Vérifier que sur plusieurs graines, une partie complète (avec passifs réactifs présents dans la distribution, c.-à-d. ≥13 joueurs) **converge** : se termine ou progresse sans boucle infinie, les interruptions se drainent toutes (`pendingInterrupts` vide aux points d'arrêt hors `awaiting=PASSIVE`), aucun invariant violé (or ∈ [0,max], Gouverneur jamais mort par Planche, morts cohérentes). Les bots n'existent pas encore (Plan 4) : le golden pilote en choisissant **la première action légale** à chaque `awaiting` (y compris les offres passives), via une boucle déterministe.

- [ ] **Step 1 : Helper de jeu auto (dans le test)**

Écrire une boucle : tant que `!state.winner` et `state.awaiting` et `étapes < N`, prendre `enumerateLegalActions(state, state.awaiting.playerId)[0]` et l'appliquer ; borne anti-boucle (ex. 2000 étapes). Pour forcer des passifs réactifs, créer une partie à **14 joueurs** (`charactersFor(14)` inclut `pirate_vengeur`, `ange_gardien`, et 2-3 autres passifs réactifs selon `PASSIVE_PRIORITY`).

- [ ] **Step 2 : Test (TDD)** — invariants sur 5 graines

```ts
import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from './index.js'; // ajuster les imports

describe('golden passifs reactifs', () => {
  for (const seed of [1, 7, 42, 99, 2024]) {
    it(`partie 14 joueurs converge et respecte les invariants (seed ${seed})`, () => {
      let state = advance(createGame({ players: makePlayers(14), seed }));
      for (let i = 0; i < 2000 && !state.winner && state.awaiting; i++) {
        const pid = state.awaiting.playerId;
        const legal = enumerateLegalActions(state, pid);
        expect(legal.length).toBeGreaterThan(0);
        state = applyAction(state, legal[0]!).state;
      }
      // Invariants
      for (const p of state.players) {
        expect(p.gold).toBeGreaterThanOrEqual(0);
        expect(p.gold).toBeLessThanOrEqual(p.maxGold);
      }
      // Pas d'interruption non drainee hors point d'attente PASSIVE
      if (state.awaiting?.type !== 'PASSIVE') {
        expect(state.pendingInterrupts?.length ?? 0).toBe(0);
      }
      // Gouverneur jamais mort par Planche
      const gov = state.players.find((p) => p.character === 'gouverneur');
      const diedByPlanche = state.log.some((e) => e.type === 'PLAYER_DIED' && e.cause === 'PLANCHE' && e.playerId === gov?.id);
      expect(diedByPlanche).toBe(false);
    });
  }
});
```
> Adapter `makePlayers(14)` au style des golden existants (`game-islands.golden.test.ts`).

- [ ] **Step 3 : Exports publics** — dans `index.ts`, ajouter au `export type { … }` : `PassiveOffer`, `DeathCause`.

- [ ] **Step 4 : Suite complète + typecheck**
```bash
npm run -w @oye/engine test && npm run -w @oye/engine typecheck && npm run -w @oye/content test
```
Attendu : tous verts (existants + ~7 nouveaux fichiers de passifs + golden).

- [ ] **Step 5 : Commit**
```bash
git add packages/engine/src/game-passifs.golden.test.ts packages/engine/src/index.ts
git commit -m "test(engine): golden passifs reactifs (14 joueurs, 5 graines) + exports"
```

- [ ] **Step 6 : Revue finale** — dispatcher un dernier sous-agent de revue de code sur l'ensemble de la branche (`git diff feat/plan-3a-cartes-ile..HEAD`), focalisé sur : cohérence du drainage (pas de boucle infinie possible), exactitude des `offerValid` (revalidation correcte dans les cascades), respect des décisions de design 10–15, et absence de régression sur les 150 tests antérieurs.

---

## Self-Review (auteur du plan)

- **Couverture spec §3.3 :** Croque-Mort ✅ (T2), Pirate Vengeur ✅ (T3), Ange Gardien ✅ (T4), Capitaine ✅ (T5), Maître de la Poudre ✅ (T6), Gardien de l'Ancre ✅ (T7), Banquier ✅ (T8). Les 7 autres passifs (Cartographe, Demoiselle, Amiral, Moine, Marchand, Mendiante, Navigateur) sont **explicitement reportés au Plan 3c** (phase/permanents).
- **Cohérence des types :** `PassiveOffer` (kinds) ↔ `Action` (types) ↔ `applyPassive`/`enumeratePassiveActions` alignés ; `offerValid` couvre chaque kind. `applyGoldDelta(s, …)` propagé à tous les appelants (gold/voting). `onDeath` appelé aux deux sites de mort (`applyGoldDelta` ZERO_GOLD, `eliminate` PLANCHE).
- **Pas de placeholder de code** : chaque effet a son code. Les `baseState()`/`makePlayers()` de test sont laissés à l'implémenteur **avec consigne explicite de calquer le style des tests voisins** (les fichiers de tests existants en montrent le patron) — ce n'est pas un TODO de logique métier mais une adaptation d'échafaudage de test.
- **Ordre des tâches** : framework (T1) d'abord ; T5 crée `enqueueAbilityLossOffers` avec Capitaine seul, T6/T7 insèrent leurs blocs en respectant l'ordre Gardien→Maître→Capitaine. Le golden (T9) vient en dernier.
