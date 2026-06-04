# Plan 3d — Équipage Maudit & Héritage Maudit

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Implémenter les deux mécaniques liées à la mort : **Héritage Maudit** (§2.6 — un personnage offensif mort lègue sa Carte Personnage à un vivant, qui cumule les capacités ; le MJ continue d'appeler le perso défunt) et **Équipage Maudit / Le Cap des Âmes Perdues** (§2.5 — après chaque Phase Planche, les morts jouent une action mineure : Offrande +1, Marque −1, Échange Obscur, Murmure des Profondeurs).

**Architecture :**
- **Héritage Maudit** = changement de modèle (`PlayerState.inheritedCharacters: CharacterId[]`) + lecture du porteur dans `scanCallOrder` (un personnage est porté par le vivant dont le perso **primaire OU hérité** correspond) + **legs au moment de la mort** réutilisant la file d'interruptions du Plan 3b (offre `HERITAGE` empilée par `onDeath` pour un mort offensif, après l'Ange Gardien ; le mort choisit le receveur).
- **Équipage Maudit** = étape **après la résolution de la Planche** (avant `startNextRound`) : si des morts existent, on pose une requête `EQUIPAGE_MAUDIT_ACTION` au **dernier mort** (qui choisit l'action ET la cible — simplification du « vote collectif », cf. décision #26). Suivi de l'ordre des morts via `GameState.deathOrder`.

**Tech Stack :** TypeScript 5 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Vitest, ESM (`.js`), monorepo. Paquet : `packages/engine`. Base : branche `feat/plan-3d-equipage-heritage` (sur `feat/plan-3c-passifs-phase`). **266 tests verts** au départ (21 content + 245 engine).

**Décisions de design (défauts annotés — à valider, ajoutées en mémoire `oye-decisions-regles` points 26–31) :**
- **#26 Équipage Maudit — décideur** : le « vote collectif des morts » est simplifié → c'est le **dernier mort** (dernier joueur encore mort dans l'ordre des morts) qui **choisit l'action ET la cible**. Le vote collectif complet pourra être ajouté plus tard. Déclenché **après chaque Planche** (donc pas au tour 1 ; après la 2e Planche si Kraken — une fois par tour via `_equipageDone`).
- **#27 Héritage Maudit — receveur** : le **mort** (offensif) choisit le receveur parmi les **vivants** (n'importe lequel ; le livret dit « de préférence passif » → recommandation non contraignante). Il peut **passer** (legs perdu). Le receveur **cumule** : il est appelé pour son perso primaire ET pour chaque perso hérité.
- **#28 Héritage — re-legs en cascade** : si un receveur portant un perso offensif hérité meurt, ce perso est **re-légué** (un offre `HERITAGE` par perso offensif détenu, primaire ou hérité). Borné (joueurs finis). Les `inheritedCharacters` **ne sont pas** affectés par les échanges de Carte Personnage (Singe/Marchand/Perroquet/Triangle) — c'est une accumulation séparée.
- **#29 Offrande des Abysses** : +1 or à un vivant, **jamais deux fois de suite au même** (suivi `_equipageLastOffrande`, persistant entre tours). Transfert **NEUTRAL** (non modifié par l'Île — action mineure).
- **#30 Marque de la Mort** : −1 or à un vivant, **ne peut pas le tuer** → cible doit avoir **≥2 or** (finit à ≥1). NEUTRAL.
- **#31 Échange Obscur / Murmure** : Échange = permuter les Cartes Personnage de **2 vivants distincts hors Gouverneur** (comme le Singe). Murmure = un **viewer vivant** consulte la **faction** d'un `aboutId` (≠ lui) — event privé `FACTION_PEEKED` (filtrage serveur Plan 5). Une action `EQUIPAGE_PASS` existe comme repli (toujours ≥1 action légale).

---

## File Structure

- `packages/engine/src/types.ts` — **Modify** : `PlayerState.inheritedCharacters?`; `GameState.deathOrder?`, `_equipageDone?`, `_equipageLastOffrande?`; `PassiveOffer` += `HERITAGE`; `ActionRequest` += `EQUIPAGE_MAUDIT_ACTION`; `Action` += legs + 4 actions Équipage + PASS ; `GameEvent` += `HERITAGE_BEQUEATHED`, `EQUIPAGE_ACTION`, `FACTION_PEEKED`.
- `packages/engine/src/passives.ts` — **Modify** : `onDeath` empile l'offre `HERITAGE` (après Ange Gardien) ; `offerValid`/`enumeratePassiveActions`/`applyPassive` gèrent `HERITAGE`/`HERITAGE_BEQUEST`/`HERITAGE_SKIP` ; `deathOrder` poussé dans `onDeath`.
- `packages/engine/src/phases.ts` — **Modify** : `scanCallOrder` porteur = primaire OU hérité ; `eliminate`-side death order (via `onDeath`) ; étape Équipage Maudit après la Planche ; resets dans `startNextRound`.
- `packages/engine/src/equipage.ts` — **Create** : `dernierMort`, `enumerateEquipageActions`, `applyEquipage` (les 4 actions + PASS).
- `packages/engine/src/voting.ts` — **Modify** : `eliminate` continue d'appeler `onDeath` (déjà fait) — vérifier que `deathOrder` est poussé.
- `packages/engine/src/actions.ts` — **Modify** : routage des nouvelles actions + `enumerateLegalActions`.
- `packages/content/src/characters.ts` — **Read** : `OFFENSIVE_IDS` (flibustier/canonniere/voleuse) déjà exporté.
- Tests : `heritage.test.ts`, `equipage.test.ts` (+ Échange/Murmure), golden mis à jour.

**Patron de test :** calquer les fichiers voisins (`passives.test.ts`, `voting.test.ts`, `capitaine.test.ts`, `phases.test.ts`). États construits à la main avec un helper `P(...)`, `defaultIslandMods()` pour isoler, pilotage via `applyAction`/`advance`/`enumerateLegalActions`.

---

## Task 1 : Héritage Maudit (modèle + appel + legs à la mort)

**Files:**
- Modify: `packages/engine/src/types.ts`
- Modify: `packages/engine/src/passives.ts`
- Modify: `packages/engine/src/phases.ts` (`scanCallOrder`)
- Modify: `packages/engine/src/actions.ts`
- Test: `packages/engine/src/heritage.test.ts`

**Contexte :** À la mort d'un personnage **offensif** (flibustier, canonniere, voleuse — `OFFENSIVE_IDS` dans `@oye/content`), sa Carte Personnage est **léguée** à un joueur vivant choisi par le mort ; le receveur **cumule** les capacités (appelé pour son perso ET pour le perso hérité). Réutilise la file d'interruptions du Plan 3b : `onDeath` empile une offre `HERITAGE` (après l'Ange Gardien, pour que la résurrection — qui annule le besoin de legs — soit résolue d'abord).

- [ ] **Step 1 : types** — `types.ts`

`PlayerState` : ajouter
```ts
  /** Personnages offensifs herites (Heritage Maudit) : le porteur est appele pour
   *  chacun en plus de son perso primaire. NON reinitialise chaque tour ; non
   *  affecte par les echanges de Carte Personnage. */
  inheritedCharacters?: CharacterId[];
```
`PassiveOffer` : ajouter `| { kind: 'HERITAGE'; playerId: string; character: CharacterId }` (`playerId` = le mort qui lègue ; `character` = le perso offensif à léguer).
`Action` : ajouter
```ts
  | { type: 'HERITAGE_BEQUEST'; playerId: string; character: CharacterId; receiverId: string }
  | { type: 'HERITAGE_SKIP'; playerId: string; character: CharacterId }
```
`GameEvent` : ajouter `| { type: 'HERITAGE_BEQUEATHED'; fromId: string; toId: string; character: CharacterId }`.
`GameState` : ajouter `/** Ordre chronologique des morts (ids), pour le « dernier mort ». */ deathOrder?: string[];`.

- [ ] **Step 2 : Test (TDD)** — `heritage.test.ts`

Cases : (1) un Flibustier meurt (0 or) → après `advance`, une offre `HERITAGE {character:'flibustier'}` est présentée au **mort** ; (2) `enumerate` propose `HERITAGE_SKIP` + un `HERITAGE_BEQUEST` par joueur vivant ≠ le mort ; (3) `HERITAGE_BEQUEST {receiverId}` → le receveur a `inheritedCharacters` contenant `flibustier` (event `HERITAGE_BEQUEATHED`) ; (4) ensuite, en Phase Navigation, `scanCallOrder` pose une requête `ABILITY {playerId: receiverId, character:'flibustier'}` (le receveur agit comme Flibustier) et le receveur peut tirer ; (5) `HERITAGE_SKIP` → personne n'hérite, la capacité est perdue ; (6) un personnage **non offensif** (ex. medecin) qui meurt → **pas** d'offre HERITAGE ; (7) si l'Ange Gardien ressuscite le Flibustier mort, l'offre HERITAGE est **invalidée** (le mort est de nouveau vivant) → jetée. Construire les états en mort réelle (`changeGold(... 'LOSS')` jusqu'à 0) puis `advance`.

- [ ] **Step 3 : `onDeath` empile l'offre + deathOrder** — `passives.ts`

En **tête** de `onDeath`, pousser l'ordre des morts :
```ts
s.deathOrder ??= [];
s.deathOrder.push(deadId);
```
Après le bloc Ange Gardien, ajouter le legs (importer `OFFENSIVE_IDS` de `@oye/content`) :
```ts
import { OFFENSIVE_IDS } from '@oye/content';
// ...
// Heritage Maudit : un perso offensif mort lègue sa Carte (apres l'Ange Gardien,
// pour qu'une resurrection annule le besoin de legs). On lègue le perso primaire
// s'il est offensif, ET chaque perso offensif herite detenu.
if (dead) {
  const offensiveHeld = [dead.character, ...(dead.inheritedCharacters ?? [])].filter((c) => OFFENSIVE_IDS.has(c));
  for (const offChar of offensiveHeld) {
    s.pendingInterrupts.push({ kind: 'HERITAGE', playerId: dead.id, character: offChar });
  }
}
```

- [ ] **Step 4 : `offerValid` HERITAGE** — `passives.ts`
```ts
case 'HERITAGE': {
  const dead = s.players.find((p) => p.id === offer.playerId);
  // Tient si le mort est toujours mort (non ressuscite) et qu'il existe un receveur vivant.
  return !!dead && !dead.alive && s.players.some((p) => p.alive && p.id !== offer.playerId);
}
```

- [ ] **Step 5 : `enumeratePassiveActions` HERITAGE** — `passives.ts`
```ts
if (offer.kind === 'HERITAGE') {
  actions.push({ type: 'HERITAGE_SKIP', playerId: me, character: offer.character });
  for (const r of s.players.filter((p) => p.alive && p.id !== me)) {
    actions.push({ type: 'HERITAGE_BEQUEST', playerId: me, character: offer.character, receiverId: r.id });
  }
}
```

- [ ] **Step 6 : `applyPassive` HERITAGE_BEQUEST / HERITAGE_SKIP** — `passives.ts`
```ts
case 'HERITAGE_SKIP':
  // Capacite perdue : rien (l'offre est depilee par le socle applyPassive).
  return events;
case 'HERITAGE_BEQUEST': {
  const receiver = s.players.find((p) => p.id === action.receiverId);
  if (!receiver || !receiver.alive) throw new Error('Receveur invalide (Heritage)');
  if (receiver.id === offer.playerId) throw new Error('Le mort ne se lègue pas a lui-meme');
  receiver.inheritedCharacters ??= [];
  if (!receiver.inheritedCharacters.includes(action.character)) receiver.inheritedCharacters.push(action.character);
  events.push({ type: 'HERITAGE_BEQUEATHED', fromId: offer.playerId, toId: receiver.id, character: action.character });
  return events;
}
```
> ⚠️ Le socle `applyPassive` (Plan 3b) dépile l'offre en tête et gère `PASSIVE_SKIP` — vérifier que `HERITAGE_SKIP` est routé correctement. `HERITAGE_SKIP`/`HERITAGE_BEQUEST` ne sont PAS des `PASSIVE_SKIP` ; ajouter leurs `case` dans le `switch` de `applyPassive`. Ajouter aussi `passiveCharacter('HERITAGE') → ` (un CharacterId, ex. le perso légué `offer.character`) pour les events `PASSIVE_*` — vérifier la fonction `passiveCharacter` et étendre son switch avec `case 'HERITAGE': return offer.character;`. Ajouter `HERITAGE_BEQUEST`/`HERITAGE_SKIP` à l'ensemble `PASSIVE_ACTION_TYPES` (`isPassiveAction`).

- [ ] **Step 7 : `scanCallOrder` — porteur primaire OU hérité** — `phases.ts`

Remplacer la recherche du porteur :
```ts
const holder = s.players.find((p) => p.alive && (p.character === charId || (p.inheritedCharacters?.includes(charId) ?? false)));
```
> Ainsi le perso défunt offensif est appelé via son receveur vivant. Le receveur est appelé une fois pour son perso primaire et une fois (à son slot d'ordre) pour le perso hérité — c'est le « cumul ». La règle « pas 2× de suite » (`lastTargets` par characterId) reste correcte.

- [ ] **Step 8 : routage** — `actions.ts` : `HERITAGE_BEQUEST`/`HERITAGE_SKIP` passent par `isPassiveAction` → `applyPassive` (déjà routé si ajoutés à `PASSIVE_ACTION_TYPES`). Rien d'autre (l'énumération `PASSIVE` couvre HERITAGE via `enumeratePassiveActions`).

- [ ] **Step 9 : test + typecheck + suite complète + commit**
```bash
npm run -w @oye/engine test heritage && npm run -w @oye/engine typecheck && npm run -w @oye/engine test
git add packages/engine/src/types.ts packages/engine/src/passives.ts packages/engine/src/phases.ts packages/engine/src/actions.ts packages/engine/src/heritage.test.ts
git commit -m "feat(engine): Heritage Maudit (legs d'un perso offensif mort, cumul de capacites)"
```

---

## Task 2 : Équipage Maudit — socle + Offrande + Marque

**Files:**
- Modify: `packages/engine/src/types.ts`
- Create: `packages/engine/src/equipage.ts`
- Modify: `packages/engine/src/phases.ts` (étape post-Planche)
- Modify: `packages/engine/src/actions.ts`
- Test: `packages/engine/src/equipage.test.ts`

**Contexte :** Après chaque Planche, si des morts existent, le **dernier mort** joue une action de l'Équipage Maudit. Cette tâche pose le socle (requête `EQUIPAGE_MAUDIT_ACTION`, `dernierMort`, déclenchement post-Planche, `EQUIPAGE_PASS`) + les 2 actions d'or (**Offrande** +1, **Marque** −1).

- [ ] **Step 1 : types** — `types.ts`

`ActionRequest` : `| { type: 'EQUIPAGE_MAUDIT_ACTION'; playerId: string }`.
`Action` :
```ts
  | { type: 'EQUIPAGE_OFFRANDE'; playerId: string; targetId: string }
  | { type: 'EQUIPAGE_MARQUE'; playerId: string; targetId: string }
  | { type: 'EQUIPAGE_PASS'; playerId: string }
  // Echange/Murmure ajoutes en Task 3
```
`GameState` : `_equipageDone?: boolean;` (reset chaque tour) et `_equipageLastOffrande?: string;` (cible de la dernière Offrande, persistant entre tours).
`GameEvent` : `| { type: 'EQUIPAGE_ACTION'; action: string; playerId: string }`.

- [ ] **Step 2 : Test (TDD)** — `equipage.test.ts`

Cases : (1) après une Planche qui tue quelqu'un, `advance` pose `EQUIPAGE_MAUDIT_ACTION` au **dernier mort** (pas `startNextRound` immédiat) ; (2) `enumerate` propose `EQUIPAGE_PASS` + des `EQUIPAGE_OFFRANDE` (par vivant ≠ dernière cible d'Offrande) + des `EQUIPAGE_MARQUE` (par vivant ≥2 or) ; (3) `EQUIPAGE_OFFRANDE {target}` → cible +1 (NEUTRAL), `_equipageLastOffrande=target`, puis nouveau tour ; (4) Offrande ne peut pas re-cibler `_equipageLastOffrande` (exclue de l'énumération) ; (5) `EQUIPAGE_MARQUE {target}` → cible −1 (cible avait ≥2, finit ≥1, jamais 0) ; (6) Marque interdite sur une cible à 1 or (ne peut pas tuer) ; (7) `EQUIPAGE_PASS` → rien, nouveau tour ; (8) **aucun mort** → pas d'étape Équipage (startNextRound direct) ; (9) tour 1 (pas de Planche) → pas d'Équipage. Piloter via `advance` depuis une Planche résolue avec ≥1 mort.

- [ ] **Step 3 : `equipage.ts`** — créer
```ts
// packages/engine/src/equipage.ts
import type { Action, GameState, GameEvent } from './types.js';
import { applyGoldDelta } from './gold.js';

/** Y a-t-il au moins un joueur mort ? */
export function hasDead(s: GameState): boolean {
  return s.players.some((p) => !p.alive);
}

/** Le dernier mort encore mort (dans l'ordre des morts), ou undefined. */
export function dernierMort(s: GameState): string | undefined {
  const order = s.deathOrder ?? [];
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i]!;
    const p = s.players.find((q) => q.id === id);
    if (p && !p.alive) return id;
  }
  return undefined;
}

export function enumerateEquipageActions(s: GameState): Action[] {
  const req = s.awaiting;
  if (!req || req.type !== 'EQUIPAGE_MAUDIT_ACTION') return [];
  const me = req.playerId;
  const acts: Action[] = [{ type: 'EQUIPAGE_PASS', playerId: me }];
  const living = s.players.filter((p) => p.alive);
  // Offrande : +1 a un vivant, jamais 2x de suite au meme.
  for (const t of living) {
    if (t.id === s._equipageLastOffrande) continue;
    acts.push({ type: 'EQUIPAGE_OFFRANDE', playerId: me, targetId: t.id });
  }
  // Marque : -1 a un vivant ayant >=2 or (ne peut pas tuer).
  for (const t of living) {
    if (t.gold >= 2) acts.push({ type: 'EQUIPAGE_MARQUE', playerId: me, targetId: t.id });
  }
  // Echange / Murmure : ajoutes en Task 3.
  return acts;
}

export function applyEquipage(s: GameState, action: Action): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'EQUIPAGE_MAUDIT_ACTION' || req.playerId !== action.playerId) {
    throw new Error('Action Equipage Maudit inattendue');
  }
  const events: GameEvent[] = [];
  switch (action.type) {
    case 'EQUIPAGE_PASS':
      events.push({ type: 'EQUIPAGE_ACTION', action: 'PASS', playerId: action.playerId });
      break;
    case 'EQUIPAGE_OFFRANDE': {
      const t = s.players.find((p) => p.id === action.targetId);
      if (!t || !t.alive) throw new Error('Cible Offrande invalide');
      if (t.id === s._equipageLastOffrande) throw new Error('Offrande : pas deux fois de suite la meme cible');
      applyGoldDelta(s, t, +1, events);
      s._equipageLastOffrande = t.id;
      events.push({ type: 'EQUIPAGE_ACTION', action: 'OFFRANDE', playerId: action.playerId });
      break;
    }
    case 'EQUIPAGE_MARQUE': {
      const t = s.players.find((p) => p.id === action.targetId);
      if (!t || !t.alive) throw new Error('Cible Marque invalide');
      if (t.gold < 2) throw new Error('Marque : ne peut pas tuer (cible <2 or)');
      applyGoldDelta(s, t, -1, events);
      events.push({ type: 'EQUIPAGE_ACTION', action: 'MARQUE', playerId: action.playerId });
      break;
    }
    default:
      throw new Error(`Action Equipage non geree: ${action.type}`);
  }
  s._equipageDone = true;
  s.awaiting = null;
  return events;
}
```
> `applyGoldDelta` est utilisé (transfert/perte neutres, non modifiés par l'Île). La Marque sur ≥2 garantit finir ≥1 (jamais 0/mort). L'Offrande +1 respecte le plafond via `applyGoldDelta`.

- [ ] **Step 4 : déclenchement post-Planche** — `phases.ts`, `case 'PLANCHE'`

Dans la branche `resolveVoteIfReady(s)` vraie, **après** la gestion Kraken et **avant** `startNextRound`, insérer :
```ts
import { hasDead, dernierMort } from './equipage.js';
// ...
if (resolveVoteIfReady(s)) {
  s._plancheCount = (s._plancheCount ?? 0) + 1;
  if (s.islandMods?.doublePlanche && s._plancheCount < 2) { /* ... reopen ... */ return s; }
  // Equipage Maudit : apres la Planche, le dernier mort joue une action mineure.
  if (!s._equipageDone && hasDead(s)) {
    const last = dernierMort(s);
    if (last) { s.awaiting = { type: 'EQUIPAGE_MAUDIT_ACTION', playerId: last }; return s; }
  }
  startNextRound(s);
  return s;
}
```
> Après `applyEquipage` (qui pose `_equipageDone=true`, `awaiting=null`), `advance` re-entre dans PLANCHE : `resolveVoteIfReady` reste vrai (`_planche_done`), Kraken non, `_equipageDone` vrai → on saute l'Équipage → `startNextRound`. Réinitialiser `s._equipageDone = false;` dans `startNextRound`.

- [ ] **Step 5 : routage** — `actions.ts`
```ts
import { applyEquipage, enumerateEquipageActions } from './equipage.js';
// isEquipageAction : true pour EQUIPAGE_PASS/OFFRANDE/MARQUE (+ ECHANGE/MURMURE Task 3)
```
Router ces actions vers `applyEquipage` ; `enumerateLegalActions` : `if (a.type === 'EQUIPAGE_MAUDIT_ACTION') return enumerateEquipageActions(state);`.

- [ ] **Step 6 : test + typecheck + suite + commit**
```bash
npm run -w @oye/engine test equipage && npm run -w @oye/engine typecheck && npm run -w @oye/engine test
git add packages/engine/src/types.ts packages/engine/src/equipage.ts packages/engine/src/phases.ts packages/engine/src/actions.ts packages/engine/src/equipage.test.ts
git commit -m "feat(engine): Equipage Maudit — socle + Offrande + Marque (action des morts post-Planche)"
```

---

## Task 3 : Équipage Maudit — Échange Obscur + Murmure des Profondeurs

**Files:**
- Modify: `packages/engine/src/types.ts` (2 actions + event)
- Modify: `packages/engine/src/equipage.ts`
- Modify: `packages/engine/src/actions.ts` (routage)
- Test: `packages/engine/src/equipage-echange-murmure.test.ts`

**Contexte :** Compléter les 4 actions de l'Équipage Maudit : **Échange Obscur** (permute 2 Cartes Personnage de vivants hors Gouverneur) et **Murmure des Profondeurs** (un vivant consulte secrètement la faction d'un autre).

- [ ] **Step 1 : types** — `types.ts`
```ts
// Action
  | { type: 'EQUIPAGE_ECHANGE'; playerId: string; aId: string; bId: string }
  | { type: 'EQUIPAGE_MURMURE'; playerId: string; viewerId: string; aboutId: string }
// GameEvent — Murmure : revelation privee (filtrage serveur Plan 5)
  | { type: 'FACTION_PEEKED'; playerId: string; aboutId: string; faction: Faction }
```
> `PERSONA_SWAPPED {playerA, playerB}` existe déjà (Singe) — réutilisé par l'Échange.

- [ ] **Step 2 : Test (TDD)** — `equipage-echange-murmure.test.ts`

Cases : (1) `enumerate` (avec ≥2 vivants hors Gouverneur) propose des `EQUIPAGE_ECHANGE {aId,bId}` (paires distinctes hors Gouverneur) ; (2) `EQUIPAGE_ECHANGE` → les Cartes Personnage de a et b permutées (event `PERSONA_SWAPPED`), nouveau tour ; (3) Échange ne propose jamais le Gouverneur ; (4) `enumerate` propose des `EQUIPAGE_MURMURE {viewerId, aboutId}` (viewer vivant, about ≠ viewer) ; (5) `EQUIPAGE_MURMURE` → event privé `FACTION_PEEKED {playerId: viewer, aboutId, faction}` ; (6) Échange impossible (<2 vivants hors Gouverneur) → non proposé, mais d'autres actions/PASS restent. Piloter via une Planche résolue + dernier mort.

- [ ] **Step 3 : énumération** — `equipage.ts`, dans `enumerateEquipageActions`, avant le `return acts;` :
```ts
// Echange Obscur : permuter 2 Cartes Personnage de vivants distincts hors Gouverneur.
const swappable = living.filter((p) => p.character !== 'gouverneur');
for (let i = 0; i < swappable.length; i++) {
  for (let j = i + 1; j < swappable.length; j++) {
    acts.push({ type: 'EQUIPAGE_ECHANGE', playerId: me, aId: swappable[i]!.id, bId: swappable[j]!.id });
  }
}
// Murmure des Profondeurs : un vivant consulte la faction d'un autre.
for (const viewer of living) {
  for (const about of s.players.filter((p) => p.id !== viewer.id)) {
    acts.push({ type: 'EQUIPAGE_MURMURE', playerId: me, viewerId: viewer.id, aboutId: about.id });
  }
}
```
> Note : l'énumération des paires/duos peut être volumineuse (O(n²)) ; acceptable pour l'IA/tests (bornée par l'effectif). Le « about » d'un Murmure peut être mort ou vivant (consulter la faction d'un mort est inutile mais inoffensif — on peut restreindre à vivants : `s.players.filter alive && ≠viewer`). **Décision : about parmi les vivants ≠ viewer** (plus utile).

Corriger le Murmure pour `about` vivant :
```ts
for (const about of living.filter((p) => p.id !== viewer.id)) {
```

- [ ] **Step 4 : application** — `equipage.ts`, ajouter les `case` dans `applyEquipage` :
```ts
case 'EQUIPAGE_ECHANGE': {
  const a = s.players.find((p) => p.id === action.aId);
  const b = s.players.find((p) => p.id === action.bId);
  if (!a || !b || !a.alive || !b.alive || a.id === b.id) throw new Error('Echange Obscur : cibles invalides');
  if (a.character === 'gouverneur' || b.character === 'gouverneur') throw new Error('Echange Obscur : Gouverneur exclu');
  const tmp = a.character; a.character = b.character; b.character = tmp;
  events.push({ type: 'PERSONA_SWAPPED', playerA: a.id, playerB: b.id });
  events.push({ type: 'EQUIPAGE_ACTION', action: 'ECHANGE', playerId: action.playerId });
  break;
}
case 'EQUIPAGE_MURMURE': {
  const viewer = s.players.find((p) => p.id === action.viewerId);
  const about = s.players.find((p) => p.id === action.aboutId);
  if (!viewer || !viewer.alive) throw new Error('Murmure : viewer invalide');
  if (!about || about.id === viewer.id) throw new Error('Murmure : cible invalide');
  events.push({ type: 'FACTION_PEEKED', playerId: viewer.id, aboutId: about.id, faction: about.faction });
  events.push({ type: 'EQUIPAGE_ACTION', action: 'MURMURE', playerId: action.playerId });
  break;
}
```
> Placer ces `case` avant le `default`. Étendre `isEquipageAction` (actions.ts) avec `EQUIPAGE_ECHANGE`/`EQUIPAGE_MURMURE`.

- [ ] **Step 5 : routage** — `actions.ts` : ajouter les 2 types à `isEquipageAction`.

- [ ] **Step 6 : test + typecheck + suite + commit**
```bash
npm run -w @oye/engine test equipage-echange-murmure && npm run -w @oye/engine typecheck && npm run -w @oye/engine test
git add packages/engine/src/types.ts packages/engine/src/equipage.ts packages/engine/src/actions.ts packages/engine/src/equipage-echange-murmure.test.ts
git commit -m "feat(engine): Equipage Maudit — Echange Obscur + Murmure des Profondeurs"
```

---

## Task 4 : Golden d'intégration + revue finale

**Files:**
- Modify: `packages/engine/src/game-passifs.golden.test.ts` (ou créer `game-equipage-heritage.golden.test.ts`)
- Modify: `packages/engine/src/index.ts` (exports si utile)

**Contexte :** Vérifier qu'une partie complète à effectif élevé (avec offensifs qui meurent → Héritage, et morts → Équipage) **converge sans blocage** et respecte les invariants, et que les requêtes `HERITAGE`/`EQUIPAGE_MAUDIT_ACTION` sont **réellement rencontrées**.

- [ ] **Step 1 : étendre le golden** — le bot `autoPlay` (`enumerateLegalActions[0]`) gère déjà les nouvelles requêtes. AJOUTER : le compteur `encounteredTypes` doit inclure `EQUIPAGE_MAUDIT_ACTION` (et idéalement une offre `HERITAGE` via `awaiting.type==='PASSIVE' && awaiting.offer.kind==='HERITAGE'`). Pour forcer des morts par capacité (donc Héritage), le bot 100 % SKIP ne tue personne par capacité — MAIS les morts surviennent par Îles néfastes (volcan, etc.) et par Planche. L'Équipage se déclenche dès qu'il y a un mort. Pour Héritage, il faut qu'un **offensif** meure : possible via Îles (volcan −2 répété) ou Planche. Empiriquement, vérifier qu'à n=26 sur quelques graines un `EQUIPAGE_MAUDIT_ACTION` apparaît (très probable : les Îles néfastes tuent). Asserter `EQUIPAGE_MAUDIT_ACTION` rencontré sur au moins une graine ; pour HERITAGE, asserter l'union sur les graines OU documenter s'il n'apparaît pas de façon robuste (le legs dépend d'un offensif mourant — peut nécessiter un test dédié plutôt que le golden). Ne PAS rendre l'assertion fragile : si HERITAGE n'apparaît pas de façon robuste dans le golden, s'appuyer sur `heritage.test.ts` (unitaire) et asserter seulement `EQUIPAGE_MAUDIT_ACTION` dans le golden.
- [ ] **Step 2 : invariants** — conserver tous les invariants existants (or ∈ [0,max], file bornée, pas de 0-action-légale, Gouverneur jamais mort par Planche). Ajouter : `inheritedCharacters` cohérent (si présent, le porteur est vivant). MAX_STEPS inchangé.
- [ ] **Step 3 : exports** — `index.ts` : exporter les types utiles si nécessaire (probablement rien — `ActionRequest`/`GameEvent` couvrent les nouvelles variantes).
- [ ] **Step 4 : suite + typecheck + content**
```bash
npm run -w @oye/engine test && npm run -w @oye/engine typecheck && npm run -w @oye/content test
```
- [ ] **Step 5 : commit**
```bash
git add packages/engine/src/game-passifs.golden.test.ts packages/engine/src/index.ts
git commit -m "test(engine): golden Equipage + Heritage Maudit"
```
- [ ] **Step 6 : revue finale** — sous-agent de revue sur `git diff feat/plan-3c-passifs-phase..HEAD`, focalisé sur : exactitude du legs (cumul de capacités, appel du perso défunt via le receveur, re-legs en cascade borné), revalidation de l'offre HERITAGE (résurrection annule le legs), déclenchement Équipage exactement une fois par tour (Kraken inclus), `dernierMort` correct après résurrections, Marque qui ne tue jamais, Offrande pas 2× de suite, et non-régression des 266 tests.

---

## Self-Review (auteur du plan)

- **Couverture spec §2.5 + §2.6 :** Héritage Maudit ✅ (T1) ; Équipage Maudit — Offrande/Marque ✅ (T2), Échange/Murmure ✅ (T3) ; déclenchement post-Planche + dernier mort ✅ (T2). Avec ça, **toutes les mécaniques du livret sont implémentées** (clôt le « cœur du jeu », §10 du spec).
- **Cohérence des types :** `inheritedCharacters` lu par `scanCallOrder` ; `HERITAGE` offer ↔ actions ↔ `offerValid`/`enumerate`/`applyPassive` ; `EQUIPAGE_MAUDIT_ACTION` ↔ 5 actions ↔ `enumerateEquipageActions`/`applyEquipage` ; `deathOrder`/`_equipageDone`/`_equipageLastOffrande` resets corrects.
- **Réutilisation :** Héritage réutilise la file `pendingInterrupts` + le socle `applyPassive` du Plan 3b (offre empilée par `onDeath`, revalidée au pop). Échange réutilise `PERSONA_SWAPPED`.
- **Points de design (#26–31) annotés** ; le **stalemate #17** et la **Demoiselle #25** restent ouverts (hors périmètre 3d).
- **Pas de placeholder de code** ; helpers de test délégués à l'implémenteur avec consigne de calquer les voisins.
