# Oye, oye, oye ! — Plan 2 : Capacités actives (machinerie + 9 capacités)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) ou superpowers:executing-plans pour implémenter ce plan tâche par tâche. Les étapes utilisent la syntaxe checkbox (`- [ ]`).

**Goal:** Faire en sorte que les phases Navigation (Jour) et Silence des Flots (Nuit) **appellent chaque personnage actif vivant dans l'ordre fixe**, et implémenter 9 des 12 capacités actives : Charmeur, Gouverneur, Flibustier, Médecin, Canonnière, Cuistot (jour) ; Voleuse, Oracle, Singe (nuit). Le Gouverneur devient ainsi tuable → les victoires Pirates/Écume deviennent atteignables.

**Architecture:** On étend le moteur `@oye/engine` (déjà : setup, phases, vote vanilla, victoire — 45 tests). Nouveau module `abilities.ts` regroupant les capacités. La machine `advance` parcourt l'ordre d'appel et pose une requête `ABILITY` pour chaque actif vivant non endormi ; le joueur répond par l'action de sa capacité ou un `ABILITY_SKIP` (les capacités sont **toujours facultatives**). Effets immédiats, déterministes (RNG à graine pour le dé du Cuistot). Les flags d'effet par tour (`asleep`) sont réinitialisés à chaque tour.

**Tech Stack:** TypeScript strict, Vitest. Imports ESM `.js`.

**Périmètre exclu (→ Plan 2-suite) :** Sorcière Vaudou, Sirène, Cache-Sang (couplage avec le vote). Réservé aussi : passifs, effets des Cartes Île, Équipage Maudit (→ Plan 3).

**Décisions de règles applicables (validées) :** capacités actives **toujours facultatives** ; le Gouverneur reste **immunisé à la Planche** ; or max 7 / Gouverneur 10.

---

## Conventions de capacités (référence)

| Personnage | Phase | Effet (résumé livret) |
|---|---|---|
| Charmeur des Typhons | Jour | Endort un Personnage : il ne peut pas utiliser sa capacité ce tour (mais vote). Pas 2× de suite la même cible. |
| Gouverneur | Jour | Soit −2 or à un Personnage, soit +1 or à lui-même. |
| Flibustier | Jour | −3 or à un Personnage (n'importe qui vivant, sauf lui-même). |
| Médecin de Bord | Jour | +3 or à un Personnage (lui inclus). Excédent au-delà du max perdu. |
| Canonnière | Jour | −1 or à 3 Personnages **côte à côte** (sièges contigus), pas elle-même. |
| Cuistot | Jour | Lance 1d6 ; répartit librement de 1 à `dé` or entre les Personnages (lui inclus). |
| Voleuse de Reliques | Nuit | Vole 2 or à un joueur (ou moins s'il en a moins), redistribue librement (elle incluse). |
| Oracle des Mers | Nuit | Consulte secrètement la Carte Faction d'un joueur (info privée). |
| Singe | Nuit | Échange sa Carte Personnage avec un autre joueur (hors Gouverneur), en secret. Pas 2 nuits de suite le même joueur. |

---

## Structure des fichiers

```
packages/engine/src/
├── types.ts          # MODIF : flags d'effet, ActionRequest/Action/GameEvent, champs GameState
├── phases.ts         # MODIF : advance() parcourt l'ordre d'appel (Navigation/Nuit)
├── abilities.ts      # NOUVEAU : application de chaque capacité + enumeration
├── actions.ts        # MODIF : dispatch des actions ABILITY + enumerateLegalActions
├── setup.ts          # (inchangé)
├── gold.ts           # (réutilisé : applyGoldDelta)
└── *.test.ts         # tests par capacité + machinerie + golden
```

---

## Task 1 : Étendre le modèle de types

**Files:**
- Modify: `packages/engine/src/types.ts`

> Pas de test dédié (déclarations de types ; validées par `tsc` et les tâches suivantes).

- [ ] **Step 1: Ajouter le flag `asleep` à `PlayerState`**

Dans `PlayerState`, après `alive: boolean;`, ajouter :

```typescript
  /** Endormi ce tour par le Charmeur : ne peut pas utiliser sa capacite (mais vote). Reset chaque tour. */
  asleep?: boolean;
```

- [ ] **Step 2: Ajouter les champs de tour à `GameState`**

Dans `GameState`, après `_declined?: string[];`, ajouter :

```typescript
  /** Index courant dans l'ordre d'appel de la phase active (Navigation/Nuit). */
  _callIndex?: number;
  /** Derniere cible par personnage actif, pour la regle "pas 2x de suite" (characterId -> playerId). */
  lastTargets?: Record<string, string>;
  /** Resultat du de du Cuistot pour le tour courant (cap de repartition), ou undefined. */
  cuistotRoll?: number | undefined;
```

- [ ] **Step 3: Étendre `ActionRequest` avec la requête générique de capacité**

Remplacer le type `ActionRequest` par :

```typescript
export type ActionRequest =
  | { type: 'ABILITY'; playerId: string; character: CharacterId }  // le MJ appelle `character`, tenu par playerId
  | { type: 'VOTE_DECLARE'; playerId: string }
  | { type: 'VOTE_TARGET'; playerId: string }
  | { type: 'GOUVERNEUR_TIEBREAK'; playerId: string };
```

(Il faut donc importer `CharacterId` — déjà importé en tête du fichier.)

- [ ] **Step 4: Étendre `Action` avec les actions de capacité de ce plan**

Remplacer le type `Action` par :

```typescript
export type Action =
  // Capacites (Plan 2)
  | { type: 'ABILITY_SKIP'; playerId: string; character: CharacterId }
  | { type: 'CHARMEUR_SLEEP'; playerId: string; character: CharacterId; targetId: string }
  | { type: 'GOUVERNEUR_ACTION'; playerId: string; character: CharacterId; mode: 'DRAIN' | 'GAIN'; targetId?: string }
  | { type: 'FLIBUSTIER_SHOOT'; playerId: string; character: CharacterId; targetId: string }
  | { type: 'MEDECIN_HEAL'; playerId: string; character: CharacterId; targetId: string }
  | { type: 'CANONNIERE_FIRE'; playerId: string; character: CharacterId; targetIds: string[] }
  | { type: 'CUISTOT_DISTRIBUTE'; playerId: string; character: CharacterId; allocations: Record<string, number> }
  | { type: 'VOLEUSE_STEAL'; playerId: string; character: CharacterId; fromId: string; allocations: Record<string, number> }
  | { type: 'ORACLE_INSPECT'; playerId: string; character: CharacterId; targetId: string }
  | { type: 'SINGE_SWAP'; playerId: string; character: CharacterId; targetId: string }
  // Vote (Plan 1)
  | { type: 'VOTE_DECLARE'; playerId: string; willVote: boolean }
  | { type: 'VOTE_TARGET'; playerId: string; targetId: string }
  | { type: 'GOUVERNEUR_TIEBREAK'; playerId: string; targetId: string };
```

- [ ] **Step 5: Étendre `GameEvent`**

Remplacer le type `GameEvent` par :

```typescript
export type GameEvent =
  | { type: 'GAME_CREATED'; round: number }
  | { type: 'PHASE_ENTERED'; phase: Phase; round: number }
  | { type: 'ISLAND_DRAWN'; islandId: string }
  | { type: 'GOLD_CHANGED'; playerId: string; delta: number; gold: number }
  | { type: 'PLAYER_DIED'; playerId: string; cause: 'PLANCHE' | 'ZERO_GOLD' }
  | { type: 'GAME_OVER'; winner: Faction }
  // Capacites (Plan 2)
  | { type: 'ABILITY_SKIPPED'; playerId: string; character: CharacterId }
  | { type: 'CHARACTER_SLEPT'; targetId: string; byPlayerId: string }
  | { type: 'CUISTOT_ROLLED'; playerId: string; roll: number }
  | { type: 'PERSONA_SWAPPED'; playerA: string; playerB: string }
  /** Resultat prive de l'Oracle : seul `playerId` doit le voir (filtrage cote serveur, Plan 5). */
  | { type: 'ORACLE_RESULT'; playerId: string; aboutId: string; faction: Faction };
```

- [ ] **Step 6: Vérifier la compilation**

Run: `npm run typecheck -w @oye/engine`
Expected: il y aura des erreurs TS dans `actions.ts` (switch non exhaustif) — c'est attendu, corrigé en Task 4. À ce stade, vérifier seulement que `types.ts` lui-même n'a pas d'erreur de syntaxe (les erreurs doivent pointer vers `actions.ts`, pas `types.ts`).

- [ ] **Step 7: Commit**

```bash
git add packages/engine/src/types.ts
git commit -m "feat(engine): types des capacites actives (ActionRequest ABILITY, actions, events, flags)"
```

---

## Task 2 : Helpers d'état — voisins de table, reset de tour, last-target

**Files:**
- Create: `packages/engine/src/board.ts`
- Test: `packages/engine/src/board.test.ts`

> `board.ts` regroupe les utilitaires de placement (voisins, trios contigus pour la Canonnière) et la gestion des cibles « pas 2× de suite ». La table est **circulaire** : l'ordre de `state.players` = placement physique.

- [ ] **Step 1: Écrire le test qui échoue**

```typescript
// packages/engine/src/board.test.ts
import { describe, it, expect } from 'vitest';
import { neighbors, contiguousTriosExcluding, lastTargetOf, setLastTarget } from './board.js';
import type { GameState, PlayerState } from './types.js';

function players(ids: string[]): PlayerState[] {
  return ids.map((id) => ({ id, name: id, isBot: false, faction: 'PIRATE', character: 'flibustier', gold: 5, maxGold: 7, alive: true }));
}
function gs(over: Partial<GameState> = {}): GameState {
  return { players: players(['a', 'b', 'c', 'd', 'e']), phase: 'NAVIGATION', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], ...over };
}

describe('board', () => {
  it('neighbors renvoie les voisins gauche/droite circulaires', () => {
    const s = gs();
    expect(neighbors(s, 'a')).toEqual(['e', 'b']); // gauche = precedent (circulaire), droite = suivant
    expect(neighbors(s, 'c')).toEqual(['b', 'd']);
    expect(neighbors(s, 'e')).toEqual(['d', 'a']);
  });

  it('contiguousTriosExcluding liste les trios de 3 sieges contigus n incluant pas l exclu', () => {
    const s = gs();
    const trios = contiguousTriosExcluding(s, 'a'); // a exclu
    // trios circulaires de 3 ne contenant pas 'a' : [b,c,d], [c,d,e]
    expect(trios).toContainEqual(['b', 'c', 'd']);
    expect(trios).toContainEqual(['c', 'd', 'e']);
    expect(trios.every((t) => !t.includes('a'))).toBe(true);
  });

  it('contiguousTriosExcluding ne propose que des sieges de joueurs vivants', () => {
    const s = gs();
    s.players.find((p) => p.id === 'c')!.alive = false;
    const trios = contiguousTriosExcluding(s, 'a');
    expect(trios.every((t) => !t.includes('c'))).toBe(true);
  });

  it('last-target : set puis lecture', () => {
    const s = gs();
    expect(lastTargetOf(s, 'charmeur')).toBeUndefined();
    setLastTarget(s, 'charmeur', 'b');
    expect(lastTargetOf(s, 'charmeur')).toBe('b');
  });
});
```

- [ ] **Step 2: Lancer le test (échec)**

Run: `npm test -w @oye/engine`
Expected: FAIL (`board.js` introuvable).

- [ ] **Step 3: Implémenter `board.ts`**

```typescript
// packages/engine/src/board.ts
import type { CharacterId } from '@oye/content';
import type { GameState } from './types.js';

/** Voisins immediats [gauche, droite] dans l'ordre de table circulaire (tous joueurs, vivants ou non). */
export function neighbors(s: GameState, playerId: string): [string, string] {
  const n = s.players.length;
  const i = s.players.findIndex((p) => p.id === playerId);
  if (i < 0) throw new Error(`Joueur inconnu: ${playerId}`);
  const left = s.players[(i - 1 + n) % n]!;
  const right = s.players[(i + 1) % n]!;
  return [left.id, right.id];
}

/**
 * Tous les trios de 3 sieges contigus (circulaires) composes de joueurs VIVANTS
 * et n'incluant pas `excludeId`. Utilise par la Canonniere.
 */
export function contiguousTriosExcluding(s: GameState, excludeId: string): string[][] {
  const n = s.players.length;
  const trios: string[][] = [];
  for (let start = 0; start < n; start++) {
    const trio = [s.players[start]!, s.players[(start + 1) % n]!, s.players[(start + 2) % n]!];
    if (trio.some((p) => p.id === excludeId)) continue;
    if (trio.some((p) => !p.alive)) continue;
    if (new Set(trio.map((p) => p.id)).size !== 3) continue; // tables < 3 vivants
    trios.push(trio.map((p) => p.id));
  }
  // Dedupliquer (petites tables)
  const seen = new Set<string>();
  return trios.filter((t) => {
    const key = t.join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function lastTargetOf(s: GameState, character: CharacterId): string | undefined {
  return s.lastTargets?.[character];
}

export function setLastTarget(s: GameState, character: CharacterId, targetId: string): void {
  s.lastTargets ??= {};
  s.lastTargets[character] = targetId;
}
```

- [ ] **Step 4: Lancer le test (succès)**

Run: `npm test -w @oye/engine`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/engine/src/board.ts packages/engine/src/board.test.ts
git commit -m "feat(engine): helpers de placement (voisins, trios contigus) + last-target"
```

---

## Task 3 : Machine d'appel — `advance` parcourt l'ordre Navigation/Nuit

**Files:**
- Modify: `packages/engine/src/phases.ts`
- Test: `packages/engine/src/phases.test.ts` (ajouts)

> La machine pose une requête `ABILITY` pour chaque personnage de l'ordre d'appel dont le porteur est **vivant et non endormi**. Les personnages absents (non distribués), morts, ou endormis sont sautés. Après l'action (ou le skip), `_callIndex` est incrémenté par les handlers d'action (Task 4) ; ici on gère le **scan** et les transitions de phase. Réinitialisation de `asleep`, `_callIndex`, `cuistotRoll`, `lastTargets`-NON (persistant) à chaque tour.

- [ ] **Step 1: Écrire les tests qui échouent (ajouter à `phases.test.ts`)**

Ajouter ces tests (sans supprimer les existants) :

```typescript
import { CHARACTERS } from '@oye/content';

describe('advance — appel des capacites', () => {
  function gameAt(n = 7, seed = 1) {
    return createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  }

  it('en Navigation, s arrete sur une requete ABILITY pour un actif de jour vivant', () => {
    const s = advance(gameAt());
    // round 2, DECOUVERTE faite ; un 2e advance entre en NAVIGATION
    const s2 = advance(s);
    // s2 doit etre soit ABILITY (un actif de jour present) soit avoir traverse jusqu'au vote si aucun actif de jour
    // Pour 7 joueurs, le set inclut charmeur+gouverneur+flibustier+medecin -> il y a des actifs de jour.
    expect(s2.awaiting?.type).toBe('ABILITY');
    const reqChar = (s2.awaiting as { character: string }).character;
    // Le personnage appele appartient a l'ordre de jour
    expect(['charmeur', 'gouverneur', 'flibustier', 'medecin', 'canonniere', 'cuistot']).toContain(reqChar);
  });

  it('saute les personnages absents / morts (ne pose ABILITY que pour des porteurs vivants)', () => {
    let s = advance(gameAt());
    s = advance(s);
    if (s.awaiting?.type === 'ABILITY') {
      const holder = s.players.find((p) => p.character === (s.awaiting as { character: string }).character)!;
      expect(holder.alive).toBe(true);
      expect(holder.asleep ?? false).toBe(false);
    }
  });
});
```

- [ ] **Step 2: Lancer (échec)**

Run: `npm test -w @oye/engine`
Expected: FAIL (les nouveaux tests : `advance` traverse encore Navigation sans poser d'ABILITY).

- [ ] **Step 3: Modifier `phases.ts`**

a) Ajouter les imports en tête :

```typescript
import { DAY_CALL_ORDER, NIGHT_CALL_ORDER } from '@oye/content';
```

b) Remplacer le `case 'NAVIGATION':` et le `case 'NUIT':` par :

```typescript
      case 'NAVIGATION': {
        const next = scanCallOrder(s, DAY_CALL_ORDER);
        if (next) { s.awaiting = next; return s; }
        s._callIndex = 0;
        enter(s, 'NUIT');
        break;
      }
      case 'NUIT': {
        const next = scanCallOrder(s, NIGHT_CALL_ORDER);
        if (next) { s.awaiting = next; return s; }
        s._callIndex = undefined;
        if (s.round === 1) {
          startNextRound(s);
          return s;
        } else {
          enter(s, 'PLANCHE');
        }
        break;
      }
```

c) Ajouter la fonction de scan (après `enter`) :

```typescript
/**
 * Parcourt l'ordre d'appel a partir de `s._callIndex` et renvoie la requete ABILITY
 * pour le premier personnage dont le porteur est vivant et non endormi.
 * Saute les personnages absents, morts ou endormis (en avancant _callIndex).
 * Renvoie null quand l'ordre est epuise.
 */
function scanCallOrder(s: GameState, order: readonly CharacterId[]): ActionRequest | null {
  s._callIndex ??= 0;
  while (s._callIndex < order.length) {
    const charId = order[s._callIndex]!;
    const holder = s.players.find((p) => p.alive && p.character === charId);
    if (!holder || holder.asleep) { s._callIndex++; continue; }
    return { type: 'ABILITY', playerId: holder.id, character: charId };
  }
  return null;
}
```

d) Importer les types nécessaires en tête : ajouter `ActionRequest` et `CharacterId` :

```typescript
import type { GameState, GameEvent, ActionRequest } from './types.js';
import type { CharacterId } from '@oye/content';
```

e) Dans `startNextRound`, réinitialiser les flags de tour. Remplacer le corps par :

```typescript
function startNextRound(s: GameState): void {
  s.round += 1;
  s.currentIsland = null;
  s.vote = null;
  s._declined = [];
  s._planche_done = false;
  s._planche_tie = undefined;
  s._callIndex = 0;
  s.cuistotRoll = undefined;
  for (const p of s.players) p.asleep = false; // l'endormissement ne dure qu'un tour
  enter(s, 'DECOUVERTE');
  drawIsland(s);
}
```

> Note : `lastTargets` n'est **pas** réinitialisé (la règle « pas 2× de suite » est inter-tours).

- [ ] **Step 4: Lancer (succès)**

Run: `npm test -w @oye/engine`
Expected: PASS (les tests de phases existants + nouveaux). Note : les anciens tests « tour 1 saute la Planche » doivent toujours passer car au tour 1 sans capacité implémentée encore, les ABILITY seront posées puis traitées en Task 4 — mais à ce stade, `advance` posera une requête ABILITY que les anciens tests ne consomment pas. **Si un ancien test régresse** parce qu'il suppose une traversée immédiate de Navigation, adapte-le pour consommer les requêtes ABILITY via `ABILITY_SKIP` (voir Task 4) — ou, plus simple, garde ces anciens tests verts en notant qu'ils seront mis à jour en Task 4. Documente tout test temporairement ajusté.

> ⚠️ Dépendance : les requêtes `ABILITY` ne peuvent être consommées qu'une fois `ABILITY_SKIP`/les actions implémentées (Task 4). Il est donc attendu qu'à la fin de la Task 3, certains tests de bout en bout (golden) ne tournent pas encore. Implémente la Task 4 immédiatement après, puis relance toute la suite.

- [ ] **Step 5: Commit**

```bash
git add packages/engine/src/phases.ts packages/engine/src/phases.test.ts
git commit -m "feat(engine): advance parcourt l'ordre d'appel Navigation/Nuit (requetes ABILITY)"
```

---

## Task 4 : Cadre des actions de capacité — `ABILITY_SKIP`, dispatch, énumération

**Files:**
- Create: `packages/engine/src/abilities.ts`
- Modify: `packages/engine/src/actions.ts`
- Test: `packages/engine/src/abilities.test.ts`

> Cette tâche pose le **cadre** : valider une action de capacité contre la requête `ABILITY` courante, appliquer (pour l'instant uniquement `ABILITY_SKIP`), avancer `_callIndex`, et brancher `enumerateLegalActions`. Les capacités concrètes sont ajoutées aux tâches 5+. Toute action de capacité, après application, **incrémente `_callIndex`** et **efface `awaiting`** pour que `advance` reprenne le scan.

- [ ] **Step 1: Écrire le test qui échoue**

```typescript
// packages/engine/src/abilities.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { GameState } from './types.js';

/** Avance jusqu'a la premiere requete ABILITY (round 2, Navigation). */
function gameAtFirstAbility(n = 7, seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); // -> round 2 DECOUVERTE
  s = advance(s); // -> NAVIGATION, premiere requete ABILITY
  return s;
}

describe('cadre des capacites (ABILITY_SKIP)', () => {
  it('la premiere chose attendue en Navigation est une requete ABILITY', () => {
    const s = gameAtFirstAbility();
    expect(s.awaiting?.type).toBe('ABILITY');
  });

  it('ABILITY_SKIP passe au personnage suivant et journalise', () => {
    let s = gameAtFirstAbility();
    const a = s.awaiting as { playerId: string; character: string };
    const r = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character as never });
    s = r.state;
    expect(r.events.some((e) => e.type === 'ABILITY_SKIPPED')).toBe(true);
    // soit une autre requete ABILITY, soit on a progresse (callIndex avance)
    expect(s.awaiting === null || s.awaiting.type === 'ABILITY' || s.awaiting.type === 'VOTE_DECLARE').toBe(true);
  });

  it('skipper toutes les capacites mene jusqu au vote (round >= 2) puis au tour suivant', () => {
    let s = gameAtFirstAbility(7, 1);
    let guard = 0;
    while (s.awaiting?.type === 'ABILITY' && guard++ < 50) {
      const a = s.awaiting;
      s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
    }
    // apres avoir tout skippe en Navigation ET Nuit, on atteint la Phase Planche (round 2)
    expect(['VOTE_DECLARE']).toContain(s.awaiting?.type);
    expect(s.phase).toBe('PLANCHE');
  });

  it('rejette une action de capacite d un joueur non appele', () => {
    const s = gameAtFirstAbility();
    const a = s.awaiting as { playerId: string };
    const other = s.players.find((p) => p.id !== a.playerId)!;
    expect(() => applyAction(s, { type: 'ABILITY_SKIP', playerId: other.id, character: 'charmeur' })).toThrow();
  });

  it('enumerateLegalActions propose au moins ABILITY_SKIP au joueur appele', () => {
    const s = gameAtFirstAbility();
    const a = s.awaiting as { playerId: string; character: string };
    const legal = enumerateLegalActions(s, a.playerId);
    expect(legal.some((x) => x.type === 'ABILITY_SKIP')).toBe(true);
  });
});
```

- [ ] **Step 2: Lancer (échec)**

Run: `npm test -w @oye/engine`
Expected: FAIL (`abilities.js` introuvable, dispatch ABILITY absent).

- [ ] **Step 3: Créer `abilities.ts` (cadre + dispatch)**

```typescript
// packages/engine/src/abilities.ts
import type { Action, GameState, GameEvent } from './types.js';

/**
 * Applique une action de capacite. Valide qu'une requete ABILITY est en cours
 * pour ce joueur et ce personnage, applique l'effet (delegue par type), puis
 * cloture le tour d'appel de ce personnage (avance _callIndex, efface awaiting).
 * Les implementations concretes sont ajoutees aux taches 5+.
 */
export function applyAbility(s: GameState, action: Action): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'ABILITY') throw new Error('Aucune capacite attendue');
  if (!('character' in action)) throw new Error('Action de capacite invalide');
  if (action.playerId !== req.playerId || action.character !== req.character) {
    throw new Error(`Capacite inattendue de ${action.playerId} (${('character' in action) ? action.character : '?'})`);
  }

  const events: GameEvent[] = [];
  switch (action.type) {
    case 'ABILITY_SKIP':
      events.push({ type: 'ABILITY_SKIPPED', playerId: action.playerId, character: action.character });
      break;
    // Les capacites concretes seront ajoutees ici (taches 5+).
    default:
      throw new Error(`Capacite non implementee: ${action.type}`);
  }

  finishAbilityCall(s);
  return events;
}

/** Cloture le tour d'appel du personnage courant : avance le scan et libere l'attente. */
export function finishAbilityCall(s: GameState): void {
  s._callIndex = (s._callIndex ?? 0) + 1;
  s.awaiting = null;
}

/** Vrai si l'action est une action de capacite (par opposition aux actions de vote). */
export function isAbilityAction(action: Action): boolean {
  return 'character' in action;
}

/** Enumere les actions de capacite legales pour la requete ABILITY courante. */
export function enumerateAbilityActions(s: GameState): Action[] {
  const req = s.awaiting;
  if (!req || req.type !== 'ABILITY') return [];
  const actions: Action[] = [{ type: 'ABILITY_SKIP', playerId: req.playerId, character: req.character }];
  // Les options concretes par personnage seront ajoutees aux taches 5+.
  return actions;
}
```

- [ ] **Step 4: Brancher dans `actions.ts`**

a) Mettre à jour les imports en tête :

```typescript
import { declareVote, castVote, governorTiebreak, isVotableTarget } from './voting.js';
import { applyAbility, isAbilityAction, enumerateAbilityActions } from './abilities.js';
import { advance } from './phases.js';
import type { Action, ApplyResult, GameEvent, GameState } from './types.js';
```

b) Dans `applyAction`, gérer les actions de capacité. Remplacer le `switch (action.type)` par :

```typescript
  if (isAbilityAction(action)) {
    events.push(...applyAbility(s, action));
  } else {
    switch (action.type) {
      case 'VOTE_DECLARE':
        events.push(...declareVote(s, action.playerId, action.willVote));
        break;
      case 'VOTE_TARGET':
        events.push(...castVote(s, action.playerId, action.targetId));
        break;
      case 'GOUVERNEUR_TIEBREAK':
        events.push(...governorTiebreak(s, action.playerId, action.targetId));
        break;
    }
  }
```

c) Dans `enumerateLegalActions`, gérer la requête ABILITY. Ajouter, juste après `if (!a || a.playerId !== playerId) return [];` :

```typescript
  if (a.type === 'ABILITY') return enumerateAbilityActions(state);
```

- [ ] **Step 5: Lancer (succès)**

Run: `npm test -w @oye/engine`
Expected: PASS pour `abilities.test.ts` et la suite. Les tests golden de Plan 1 doivent de nouveau passer puisque les requêtes ABILITY peuvent être skippées (mais le golden de Plan 1 ne skip pas — voir note). **Si le golden de Plan 1 régresse** (il ne sait pas répondre aux requêtes ABILITY), mets-le à jour pour skipper toute requête ABILITY rencontrée (ajouter dans sa boucle : `if (a.type === 'ABILITY') s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;`). Documente cet ajustement.

- [ ] **Step 6: Vérifier typecheck**

Run: `npm run typecheck -w @oye/engine`
Expected: propre.

- [ ] **Step 7: Commit**

```bash
git add packages/engine/src/abilities.ts packages/engine/src/actions.ts packages/engine/src/abilities.test.ts packages/engine/src/game.golden.test.ts
git commit -m "feat(engine): cadre des capacites (ABILITY_SKIP, dispatch, enumeration)"
```

---

## Task 5 : Charmeur des Typhons — endort un Personnage

**Files:**
- Modify: `packages/engine/src/abilities.ts`
- Test: `packages/engine/src/charmeur.test.ts`

> Endort la cible : `target.asleep = true` (effet ce tour). La cible **ne peut pas être endormie 2× de suite** (last-target). Le Charmeur peut endormir n'importe quel Personnage vivant **sauf lui-même**. La cible endormie sautera son appel ce tour (déjà géré par `scanCallOrder`) mais votera normalement.

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/charmeur.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { GameState } from './types.js';

/** Construit un etat ou le Charmeur est appele. On force le charmeur en siege 0 pour le controle. */
function gameWithCharmeurToAct(): GameState {
  let s = createGame({ seed: 1, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  // Forcer p0 = charmeur, et le placer en tete de l'ordre de jour de facto.
  // Reaffectation deterministe pour le test :
  s.players.forEach((p) => { if (p.character === 'charmeur') { /* deja */ } });
  // Avancer jusqu'a la requete ABILITY du charmeur (skipper les autres).
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== 'charmeur' && guard++ < 20) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Charmeur des Typhons', () => {
  it('endort une cible : asleep=true + event CHARACTER_SLEPT', () => {
    let s = gameWithCharmeurToAct();
    if (s.awaiting?.type !== 'ABILITY' || (s.awaiting as { character: string }).character !== 'charmeur') return; // skip si pas present
    const charmeur = s.awaiting.playerId;
    const target = s.players.find((p) => p.alive && p.id !== charmeur)!;
    const r = applyAction(s, { type: 'CHARMEUR_SLEEP', playerId: charmeur, character: 'charmeur', targetId: target.id });
    s = r.state;
    expect(s.players.find((p) => p.id === target.id)!.asleep).toBe(true);
    expect(r.events.some((e) => e.type === 'CHARACTER_SLEPT' && e.targetId === target.id)).toBe(true);
  });

  it('enumerateLegalActions propose des cibles vivantes hors le charmeur lui-meme', () => {
    const s = gameWithCharmeurToAct();
    if (s.awaiting?.type !== 'ABILITY' || (s.awaiting as { character: string }).character !== 'charmeur') return;
    const charmeur = s.awaiting.playerId;
    const legal = enumerateLegalActions(s, charmeur).filter((x) => x.type === 'CHARMEUR_SLEEP');
    expect(legal.length).toBeGreaterValue?.(0) ?? expect(legal.length).toBeGreaterThan(0);
    expect(legal.every((x) => x.type === 'CHARMEUR_SLEEP' && x.targetId !== charmeur)).toBe(true);
  });
});
```

> Note : remplace `toBeGreaterValue?.(0) ?? ...` par simplement `expect(legal.length).toBeGreaterThan(0);` (l'expression ci-dessus est une coquille — utilise la forme simple).

- [ ] **Step 2: Lancer (échec)**

Run: `npm test -w @oye/engine`
Expected: FAIL.

- [ ] **Step 3: Implémenter dans `abilities.ts`**

a) Ajouter l'import :

```typescript
import { lastTargetOf, setLastTarget } from './board.js';
```

b) Dans le `switch (action.type)` de `applyAbility`, ajouter avant `default:` :

```typescript
    case 'CHARMEUR_SLEEP': {
      const target = requireAliveTarget(s, action.targetId);
      if (target.id === action.playerId) throw new Error('Le Charmeur ne peut pas s endormir lui-meme');
      if (lastTargetOf(s, 'charmeur') === target.id) throw new Error('Pas deux fois de suite la meme cible (Charmeur)');
      target.asleep = true;
      setLastTarget(s, 'charmeur', target.id);
      events.push({ type: 'CHARACTER_SLEPT', targetId: target.id, byPlayerId: action.playerId });
      break;
    }
```

c) Ajouter le helper `requireAliveTarget` en bas du fichier :

```typescript
import type { PlayerState } from './types.js';

function requireAliveTarget(s: GameState, targetId: string): PlayerState {
  const t = s.players.find((p) => p.id === targetId);
  if (!t || !t.alive) throw new Error(`Cible invalide ou morte: ${targetId}`);
  return t;
}
```

d) Dans `enumerateAbilityActions`, ajouter la génération pour le Charmeur. Remplacer le corps par :

```typescript
export function enumerateAbilityActions(s: GameState): Action[] {
  const req = s.awaiting;
  if (!req || req.type !== 'ABILITY') return [];
  const me = req.playerId;
  const actions: Action[] = [{ type: 'ABILITY_SKIP', playerId: me, character: req.character }];
  const aliveOthers = s.players.filter((p) => p.alive && p.id !== me);

  switch (req.character) {
    case 'charmeur':
      for (const t of aliveOthers) {
        if (lastTargetOf(s, 'charmeur') === t.id) continue;
        actions.push({ type: 'CHARMEUR_SLEEP', playerId: me, character: 'charmeur', targetId: t.id });
      }
      break;
  }
  return actions;
}
```

- [ ] **Step 4: Lancer (succès)** — `npm test -w @oye/engine`
- [ ] **Step 5: Commit**

```bash
git add packages/engine/src/abilities.ts packages/engine/src/charmeur.test.ts
git commit -m "feat(engine): capacite Charmeur des Typhons (endormir)"
```

---

## Task 6 : Gouverneur — drainer −2 ou gagner +1

**Files:**
- Modify: `packages/engine/src/abilities.ts`
- Test: `packages/engine/src/gouverneur.test.ts`

> À son tour, le Gouverneur choisit **soit** `DRAIN` (−2 or à un Personnage vivant, pas lui-même) **soit** `GAIN` (+1 or à lui-même). Utilise `applyGoldDelta` (mort possible si la cible tombe à 0).

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/gouverneur.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { GameState } from './types.js';

function gameWithGouverneurToAct(seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== 'gouverneur' && guard++ < 20) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Gouverneur', () => {
  it('DRAIN retire 2 or a une cible', () => {
    let s = gameWithGouverneurToAct();
    if ((s.awaiting as { character?: string })?.character !== 'gouverneur') return;
    const gov = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive && p.id !== gov)!;
    const before = target.gold;
    s = applyAction(s, { type: 'GOUVERNEUR_ACTION', playerId: gov, character: 'gouverneur', mode: 'DRAIN', targetId: target.id }).state;
    expect(s.players.find((p) => p.id === target.id)!.gold).toBe(Math.max(0, before - 2));
  });

  it('GAIN ajoute 1 or au Gouverneur (plafond 10)', () => {
    let s = gameWithGouverneurToAct(2);
    if ((s.awaiting as { character?: string })?.character !== 'gouverneur') return;
    const gov = s.awaiting!.playerId;
    const before = s.players.find((p) => p.id === gov)!.gold;
    s = applyAction(s, { type: 'GOUVERNEUR_ACTION', playerId: gov, character: 'gouverneur', mode: 'GAIN' }).state;
    expect(s.players.find((p) => p.id === gov)!.gold).toBe(Math.min(10, before + 1));
  });

  it('enumerateLegalActions propose GAIN + un DRAIN par cible vivante', () => {
    const s = gameWithGouverneurToAct();
    if ((s.awaiting as { character?: string })?.character !== 'gouverneur') return;
    const gov = s.awaiting!.playerId;
    const legal = enumerateLegalActions(s, gov);
    expect(legal.some((x) => x.type === 'GOUVERNEUR_ACTION' && x.mode === 'GAIN')).toBe(true);
    expect(legal.some((x) => x.type === 'GOUVERNEUR_ACTION' && x.mode === 'DRAIN')).toBe(true);
  });
});
```

- [ ] **Step 2: Lancer (échec)** — `npm test -w @oye/engine`

- [ ] **Step 3: Implémenter**

a) Import (si pas déjà) en tête de `abilities.ts` :

```typescript
import { applyGoldDelta } from './gold.js';
```

b) Dans le `switch` de `applyAbility`, ajouter :

```typescript
    case 'GOUVERNEUR_ACTION': {
      if (action.mode === 'GAIN') {
        const me = s.players.find((p) => p.id === action.playerId)!;
        applyGoldDelta(me, +1, events);
      } else {
        if (!action.targetId) throw new Error('DRAIN requiert une cible');
        const target = requireAliveTarget(s, action.targetId);
        if (target.id === action.playerId) throw new Error('Le Gouverneur ne se draine pas lui-meme');
        applyGoldDelta(target, -2, events);
      }
      break;
    }
```

c) Dans `enumerateAbilityActions`, ajouter le case :

```typescript
    case 'gouverneur':
      actions.push({ type: 'GOUVERNEUR_ACTION', playerId: me, character: 'gouverneur', mode: 'GAIN' });
      for (const t of aliveOthers) {
        actions.push({ type: 'GOUVERNEUR_ACTION', playerId: me, character: 'gouverneur', mode: 'DRAIN', targetId: t.id });
      }
      break;
```

- [ ] **Step 4: Lancer (succès)** — `npm test -w @oye/engine`
- [ ] **Step 5: Commit** — `git add packages/engine/src/abilities.ts packages/engine/src/gouverneur.test.ts && git commit -m "feat(engine): capacite Gouverneur (drain -2 / gain +1)"`

---

## Task 7 : Flibustier — retire 3 or

**Files:** Modify `abilities.ts` ; Test `flibustier.test.ts`

> −3 or à un Personnage vivant (n'importe qui sauf lui-même). Peut tuer (via `applyGoldDelta`).

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/flibustier.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 30) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Flibustier', () => {
  it('retire 3 or a la cible', () => {
    let s = gameWith('flibustier');
    if ((s.awaiting as { character?: string })?.character !== 'flibustier') return;
    const me = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive && p.id !== me)!;
    const before = target.gold;
    s = applyAction(s, { type: 'FLIBUSTIER_SHOOT', playerId: me, character: 'flibustier', targetId: target.id }).state;
    expect(s.players.find((p) => p.id === target.id)!.gold).toBe(Math.max(0, before - 3));
  });
});
```

- [ ] **Step 2: Lancer (échec)**
- [ ] **Step 3: Implémenter** — dans `applyAbility` switch :

```typescript
    case 'FLIBUSTIER_SHOOT': {
      const target = requireAliveTarget(s, action.targetId);
      if (target.id === action.playerId) throw new Error('Le Flibustier ne se tire pas dessus');
      applyGoldDelta(target, -3, events);
      break;
    }
```

dans `enumerateAbilityActions` switch :

```typescript
    case 'flibustier':
      for (const t of aliveOthers) actions.push({ type: 'FLIBUSTIER_SHOOT', playerId: me, character: 'flibustier', targetId: t.id });
      break;
```

- [ ] **Step 4: Lancer (succès)**
- [ ] **Step 5: Commit** — `"feat(engine): capacite Flibustier (-3 or)"`

---

## Task 8 : Médecin de Bord — soigne +3

**Files:** Modify `abilities.ts` ; Test `medecin.test.ts`

> +3 or à un Personnage vivant (y compris lui-même). L'excédent au-delà du max est perdu (géré par `applyGoldDelta`).

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/medecin.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 30) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Medecin de Bord', () => {
  it('soigne +3 (plafonne au max)', () => {
    let s = gameWith('medecin');
    if ((s.awaiting as { character?: string })?.character !== 'medecin') return;
    const me = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive)!;
    // abaisser artificiellement l'or de la cible pour voir le +3
    target.gold = 2;
    const r = applyAction(s, { type: 'MEDECIN_HEAL', playerId: me, character: 'medecin', targetId: target.id });
    const after = r.state.players.find((p) => p.id === target.id)!;
    expect(after.gold).toBe(Math.min(after.maxGold, 5));
  });
});
```

- [ ] **Step 2: Lancer (échec)**
- [ ] **Step 3: Implémenter** — `applyAbility` switch :

```typescript
    case 'MEDECIN_HEAL': {
      const target = requireAliveTarget(s, action.targetId);
      applyGoldDelta(target, +3, events);
      break;
    }
```

`enumerateAbilityActions` switch (le Médecin peut se cibler lui-même) :

```typescript
    case 'medecin':
      for (const t of s.players.filter((p) => p.alive)) {
        actions.push({ type: 'MEDECIN_HEAL', playerId: me, character: 'medecin', targetId: t.id });
      }
      break;
```

- [ ] **Step 4: Lancer (succès)**
- [ ] **Step 5: Commit** — `"feat(engine): capacite Medecin de Bord (+3 or)"`

---

## Task 9 : Canonnière — 3 personnages côte à côte −1

**Files:** Modify `abilities.ts` ; Test `canonniere.test.ts`

> −1 or à un **trio de sièges contigus** (vivants), n'incluant pas la Canonnière. Utilise `contiguousTriosExcluding`. Chaque cible peut mourir.

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/canonniere.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { contiguousTriosExcluding } from './board.js';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 30) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Canonniere', () => {
  it('retire 1 or a chacun des 3 sieges contigus cibles', () => {
    let s = gameWith('canonniere');
    if ((s.awaiting as { character?: string })?.character !== 'canonniere') return;
    const me = s.awaiting!.playerId;
    const trios = contiguousTriosExcluding(s, me);
    const trio = trios[0]!;
    const before = trio.map((id) => s.players.find((p) => p.id === id)!.gold);
    s = applyAction(s, { type: 'CANONNIERE_FIRE', playerId: me, character: 'canonniere', targetIds: trio }).state;
    trio.forEach((id, i) => {
      expect(s.players.find((p) => p.id === id)!.gold).toBe(Math.max(0, before[i]! - 1));
    });
  });

  it('refuse un trio incluant la Canonniere ou non contigu', () => {
    let s = gameWith('canonniere', 3);
    if ((s.awaiting as { character?: string })?.character !== 'canonniere') return;
    const me = s.awaiting!.playerId;
    expect(() => applyAction(s, { type: 'CANONNIERE_FIRE', playerId: me, character: 'canonniere', targetIds: [me, me, me] })).toThrow();
  });
});
```

- [ ] **Step 2: Lancer (échec)**
- [ ] **Step 3: Implémenter** — import en tête : `import { contiguousTriosExcluding } from './board.js';`

`applyAbility` switch :

```typescript
    case 'CANONNIERE_FIRE': {
      const valid = contiguousTriosExcluding(s, action.playerId).some(
        (trio) => trio.length === action.targetIds.length && trio.every((id, i) => id === action.targetIds[i]),
      );
      if (!valid) throw new Error('Trio invalide (doit etre 3 sieges contigus vivants, hors Canonniere)');
      for (const id of action.targetIds) {
        applyGoldDelta(s.players.find((p) => p.id === id)!, -1, events);
      }
      break;
    }
```

`enumerateAbilityActions` switch :

```typescript
    case 'canonniere':
      for (const trio of contiguousTriosExcluding(s, me)) {
        actions.push({ type: 'CANONNIERE_FIRE', playerId: me, character: 'canonniere', targetIds: trio });
      }
      break;
```

- [ ] **Step 4: Lancer (succès)**
- [ ] **Step 5: Commit** — `"feat(engine): capacite Canonniere (3 cotes a cote -1)"`

---

## Task 10 : Cuistot — dé à 6 faces puis répartition

**Files:** Modify `abilities.ts`, `phases.ts` ; Test `cuistot.test.ts`

> Quand le Cuistot est **appelé**, le moteur lance 1d6 (RNG à graine, déterministe) et stocke `cuistotRoll`. Le Cuistot répartit ensuite **librement de 0 à `roll`** or au total entre les Personnages vivants (lui inclus), via `allocations` (map playerId→montant ≥ 0). Contraintes : somme ≤ `roll`, cibles vivantes. Comme l'espace est combinatoire, `enumerateAbilityActions` propose **une option canonique** (tout sur soi) suffisante pour l'IA/tests ; `applyAbility` valide n'importe quelle répartition valide. Le `roll` est réinitialisé après usage et au changement de tour.

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/cuistot.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 30) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Cuistot', () => {
  it('le de est lance a l appel (1..6) et expose dans cuistotRoll + event', () => {
    const s = gameWith('cuistot');
    if ((s.awaiting as { character?: string })?.character !== 'cuistot') return;
    expect(s.cuistotRoll).toBeGreaterThanOrEqual(1);
    expect(s.cuistotRoll).toBeLessThanOrEqual(6);
    expect(s.log.some((e) => e.type === 'CUISTOT_ROLLED')).toBe(true);
  });

  it('repartit jusqu au resultat du de, refuse une somme superieure', () => {
    let s = gameWith('cuistot');
    if ((s.awaiting as { character?: string })?.character !== 'cuistot') return;
    const me = s.awaiting!.playerId;
    const roll = s.cuistotRoll!;
    // somme = roll sur soi : valide
    const meBefore = s.players.find((p) => p.id === me)!.gold;
    const ok = applyAction(s, { type: 'CUISTOT_DISTRIBUTE', playerId: me, character: 'cuistot', allocations: { [me]: roll } });
    const meAfter = ok.state.players.find((p) => p.id === me)!;
    expect(meAfter.gold).toBe(Math.min(meAfter.maxGold, meBefore + roll));
    // somme > roll : refus
    expect(() => applyAction(s, { type: 'CUISTOT_DISTRIBUTE', playerId: me, character: 'cuistot', allocations: { [me]: roll + 1 } })).toThrow();
  });

  it('est deterministe (meme seed -> meme de)', () => {
    const a = gameWith('cuistot', 5);
    const b = gameWith('cuistot', 5);
    expect(a.cuistotRoll).toBe(b.cuistotRoll);
  });
});
```

- [ ] **Step 2: Lancer (échec)**

- [ ] **Step 3: Lancer le dé à l'appel du Cuistot (dans `phases.ts`)**

Dans `scanCallOrder`, juste avant de renvoyer la requête, lancer le dé si c'est le Cuistot et qu'il n'a pas encore été lancé ce tour :

Remplacer le `return { type: 'ABILITY', ... }` de `scanCallOrder` par :

```typescript
    if (charId === 'cuistot' && s.cuistotRoll === undefined) {
      const rng = createRng(roundSeed(s.rngSeed, s.round, CUISTOT_SALT));
      s.cuistotRoll = rng.die(6);
      s.log.push({ type: 'CUISTOT_ROLLED', playerId: holder.id, roll: s.cuistotRoll });
    }
    return { type: 'ABILITY', playerId: holder.id, character: charId };
```

Ajouter `CUISTOT_SALT` aux imports de `rng` dans `phases.ts` :

```typescript
import { createRng, roundSeed, ISLAND_SALT, CUISTOT_SALT } from './rng.js';
```

Et définir `CUISTOT_SALT` dans `rng.ts` (à côté des autres sels) :

```typescript
export const CUISTOT_SALT = 3137;
```

- [ ] **Step 4: Implémenter la répartition (dans `abilities.ts`)**

`applyAbility` switch :

```typescript
    case 'CUISTOT_DISTRIBUTE': {
      const roll = s.cuistotRoll ?? 0;
      const entries = Object.entries(action.allocations);
      const total = entries.reduce((sum, [, n]) => sum + n, 0);
      if (entries.some(([, n]) => n < 0 || !Number.isInteger(n))) throw new Error('Repartition Cuistot invalide (entiers >= 0)');
      if (total > roll) throw new Error(`Repartition Cuistot > de (${total} > ${roll})`);
      for (const [pid, n] of entries) {
        if (n === 0) continue;
        const t = requireAliveTarget(s, pid);
        applyGoldDelta(t, +n, events);
      }
      s.cuistotRoll = undefined;
      break;
    }
```

`enumerateAbilityActions` switch (option canonique : tout sur soi) :

```typescript
    case 'cuistot': {
      const roll = s.cuistotRoll ?? 0;
      actions.push({ type: 'CUISTOT_DISTRIBUTE', playerId: me, character: 'cuistot', allocations: { [me]: roll } });
      break;
    }
```

> Note : si le Cuistot est skippé (`ABILITY_SKIP`), réinitialiser `cuistotRoll`. Ajouter dans `applyAbility`, dans le `case 'ABILITY_SKIP'`, avant `break;` :

```typescript
      if (action.character === 'cuistot') s.cuistotRoll = undefined;
```

- [ ] **Step 5: Lancer (succès)** — `npm test -w @oye/engine`
- [ ] **Step 6: Commit** — `git add packages/engine/src/abilities.ts packages/engine/src/phases.ts packages/engine/src/rng.ts packages/engine/src/cuistot.test.ts && git commit -m "feat(engine): capacite Cuistot (de + repartition)"`

---

## Task 11 : Voleuse de Reliques — vole 2 or et redistribue

**Files:** Modify `abilities.ts` ; Test `voleuse.test.ts`

> Vole jusqu'à **2 or** à un joueur vivant (`fromId`, pas elle-même) — ou moins s'il en a moins — puis **redistribue exactement le montant volé** entre des joueurs vivants (elle incluse) via `allocations`. Combinatoire → `enumerateAbilityActions` propose l'option canonique « tout pour soi ». `applyAbility` valide : `fromId` vivant ≠ elle ; montant volé = `min(2, gold(from))` ; somme des allocations = montant volé ; cibles vivantes.

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/voleuse.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 30) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Voleuse de Reliques', () => {
  it('vole 2 or a la victime et les redonne (ici a elle-meme)', () => {
    let s = gameWith('voleuse');
    if ((s.awaiting as { character?: string })?.character !== 'voleuse') return;
    const me = s.awaiting!.playerId;
    const victim = s.players.find((p) => p.alive && p.id !== me)!;
    const vBefore = victim.gold; const meBefore = s.players.find((p) => p.id === me)!.gold;
    s = applyAction(s, { type: 'VOLEUSE_STEAL', playerId: me, character: 'voleuse', fromId: victim.id, allocations: { [me]: 2 } }).state;
    expect(s.players.find((p) => p.id === victim.id)!.gold).toBe(vBefore - 2);
    expect(s.players.find((p) => p.id === me)!.gold).toBe(Math.min(7, meBefore + 2));
  });

  it('refuse une redistribution differente du montant vole', () => {
    let s = gameWith('voleuse', 4);
    if ((s.awaiting as { character?: string })?.character !== 'voleuse') return;
    const me = s.awaiting!.playerId;
    const victim = s.players.find((p) => p.alive && p.id !== me)!;
    expect(() => applyAction(s, { type: 'VOLEUSE_STEAL', playerId: me, character: 'voleuse', fromId: victim.id, allocations: { [me]: 1 } })).toThrow();
  });
});
```

- [ ] **Step 2: Lancer (échec)**
- [ ] **Step 3: Implémenter** — `applyAbility` switch :

```typescript
    case 'VOLEUSE_STEAL': {
      const victim = requireAliveTarget(s, action.fromId);
      if (victim.id === action.playerId) throw new Error('La Voleuse ne se vole pas elle-meme');
      const stolen = Math.min(2, victim.gold);
      const entries = Object.entries(action.allocations);
      const total = entries.reduce((sum, [, n]) => sum + n, 0);
      if (entries.some(([, n]) => n < 0 || !Number.isInteger(n))) throw new Error('Redistribution invalide');
      if (total !== stolen) throw new Error(`La redistribution (${total}) doit egaler le montant vole (${stolen})`);
      applyGoldDelta(victim, -stolen, events);
      for (const [pid, n] of entries) {
        if (n === 0) continue;
        applyGoldDelta(requireAliveTarget(s, pid), +n, events);
      }
      break;
    }
```

`enumerateAbilityActions` switch (canonique : voler le 1er autre vivant, tout pour soi) :

```typescript
    case 'voleuse': {
      const victim = aliveOthers[0];
      if (victim) {
        const stolen = Math.min(2, victim.gold);
        actions.push({ type: 'VOLEUSE_STEAL', playerId: me, character: 'voleuse', fromId: victim.id, allocations: stolen > 0 ? { [me]: stolen } : {} });
      }
      break;
    }
```

- [ ] **Step 4: Lancer (succès)**
- [ ] **Step 5: Commit** — `"feat(engine): capacite Voleuse de Reliques (vol + redistribution)"`

---

## Task 12 : Oracle des Mers — consulte une faction (info privée)

**Files:** Modify `abilities.ts` ; Test `oracle.test.ts`

> Consulte secrètement la faction d'un joueur vivant (pas elle-même). Produit un event **privé** `ORACLE_RESULT` (à filtrer côté serveur au Plan 5 ; ici il est journalisé tel quel). N'altère pas l'or.

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/oracle.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 30) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Oracle des Mers', () => {
  it('produit un ORACLE_RESULT avec la vraie faction de la cible', () => {
    let s = gameWith('oracle');
    if ((s.awaiting as { character?: string })?.character !== 'oracle') return;
    const me = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive && p.id !== me)!;
    const r = applyAction(s, { type: 'ORACLE_INSPECT', playerId: me, character: 'oracle', targetId: target.id });
    const ev = r.events.find((e) => e.type === 'ORACLE_RESULT') as { playerId: string; aboutId: string; faction: string } | undefined;
    expect(ev).toBeDefined();
    expect(ev!.playerId).toBe(me);
    expect(ev!.aboutId).toBe(target.id);
    expect(ev!.faction).toBe(target.faction);
  });
});
```

- [ ] **Step 2: Lancer (échec)**
- [ ] **Step 3: Implémenter** — `applyAbility` switch :

```typescript
    case 'ORACLE_INSPECT': {
      const target = requireAliveTarget(s, action.targetId);
      if (target.id === action.playerId) throw new Error('L Oracle ne se consulte pas elle-meme');
      events.push({ type: 'ORACLE_RESULT', playerId: action.playerId, aboutId: target.id, faction: target.faction });
      break;
    }
```

`enumerateAbilityActions` switch :

```typescript
    case 'oracle':
      for (const t of aliveOthers) actions.push({ type: 'ORACLE_INSPECT', playerId: me, character: 'oracle', targetId: t.id });
      break;
```

- [ ] **Step 4: Lancer (succès)**
- [ ] **Step 5: Commit** — `"feat(engine): capacite Oracle des Mers (consulter faction, event prive)"`

---

## Task 13 : Singe — échange de Carte Personnage

**Files:** Modify `abilities.ts` ; Test `singe.test.ts`

> Échange le `character` du Singe avec celui d'un autre joueur vivant (**hors Gouverneur**). Pas 2 nuits de suite le même joueur (last-target sur `singe`). Émet `PERSONA_SWAPPED`. Effet secret (le filtrage serveur viendra au Plan 5).

> ⚠️ Subtilité : après échange, le joueur qui « était » le Singe ne porte plus `singe`. Comme le Singe est appelé **en dernier** dans l'ordre de nuit, l'échange n'affecte pas les appels déjà faits ce tour. On applique l'échange tel quel.

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/singe.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1): GameState {
  let s = createGame({ seed, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 40) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Singe', () => {
  it('echange les cartes Personnage avec la cible (hors Gouverneur)', () => {
    let s = gameWith('singe');
    if ((s.awaiting as { character?: string })?.character !== 'singe') return;
    const me = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive && p.id !== me && p.character !== 'gouverneur')!;
    const myChar = s.players.find((p) => p.id === me)!.character;
    const targetChar = target.character;
    const r = applyAction(s, { type: 'SINGE_SWAP', playerId: me, character: 'singe', targetId: target.id });
    s = r.state;
    expect(s.players.find((p) => p.id === me)!.character).toBe(targetChar);
    expect(s.players.find((p) => p.id === target.id)!.character).toBe(myChar);
    expect(r.events.some((e) => e.type === 'PERSONA_SWAPPED')).toBe(true);
  });

  it('refuse d echanger avec le Gouverneur', () => {
    let s = gameWith('singe', 7);
    if ((s.awaiting as { character?: string })?.character !== 'singe') return;
    const me = s.awaiting!.playerId;
    const gov = s.players.find((p) => p.character === 'gouverneur' && p.alive);
    if (!gov) return;
    expect(() => applyAction(s, { type: 'SINGE_SWAP', playerId: me, character: 'singe', targetId: gov.id })).toThrow();
  });
});
```

- [ ] **Step 2: Lancer (échec)**
- [ ] **Step 3: Implémenter** — `applyAbility` switch :

```typescript
    case 'SINGE_SWAP': {
      const target = requireAliveTarget(s, action.targetId);
      if (target.id === action.playerId) throw new Error('Le Singe ne s echange pas avec lui-meme');
      if (target.character === 'gouverneur') throw new Error('Le Singe ne peut pas echanger avec le Gouverneur');
      if (lastTargetOf(s, 'singe') === target.id) throw new Error('Pas deux nuits de suite le meme joueur (Singe)');
      const me = s.players.find((p) => p.id === action.playerId)!;
      const tmp = me.character; me.character = target.character; target.character = tmp;
      setLastTarget(s, 'singe', target.id);
      events.push({ type: 'PERSONA_SWAPPED', playerA: me.id, playerB: target.id });
      break;
    }
```

`enumerateAbilityActions` switch :

```typescript
    case 'singe':
      for (const t of aliveOthers) {
        if (t.character === 'gouverneur') continue;
        if (lastTargetOf(s, 'singe') === t.id) continue;
        actions.push({ type: 'SINGE_SWAP', playerId: me, character: 'singe', targetId: t.id });
      }
      break;
```

- [ ] **Step 4: Lancer (succès)**
- [ ] **Step 5: Commit** — `"feat(engine): capacite Singe (echange de Carte Personnage)"`

---

## Task 14 : Partie golden avec capacités — victoire Pirates atteignable

**Files:** Test `packages/engine/src/game-abilities.golden.test.ts`

> Vérifie qu'avec les capacités offensives (Flibustier/Canonnière/Voleuse + Gouverneur drain), le Gouverneur peut mourir et une **victoire Pirates** devient possible. Le test pilote une stratégie déterministe : les actifs offensifs ciblent le Gouverneur ; sinon skip ; au vote, on élimine les ennemis. On assert que la partie termine (n'importe quel vainqueur) et qu'aucun invariant d'or n'est violé. (On n'exige pas une faction précise — selon la distribution, l'issue varie ; l'important est la **terminaison** et l'absence de blocage, désormais possible car le Gouverneur est tuable.)

- [ ] **Step 1: Écrire le test**

```typescript
// packages/engine/src/game-abilities.golden.test.ts
import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from './index.js';
import type { GameState, Action } from './index.js';

function governorId(s: GameState): string | undefined {
  return s.players.find((p) => p.character === 'gouverneur' && p.alive)?.id;
}

/** Choisit une action de capacite qui cible le Gouverneur si possible, sinon skip. */
function abilityChoice(s: GameState, playerId: string): Action {
  const legal = enumerateLegalActions(s, playerId);
  const gov = governorId(s);
  // privilegier une action offensive sur le Gouverneur
  const offensiveOnGov = legal.find(
    (a) =>
      (a.type === 'FLIBUSTIER_SHOOT' && a.targetId === gov) ||
      (a.type === 'GOUVERNEUR_ACTION' && a.mode === 'DRAIN' && a.targetId === gov) ||
      (a.type === 'CANONNIERE_FIRE' && gov !== undefined && a.targetIds.includes(gov)),
  );
  if (offensiveOnGov) return offensiveOnGov;
  return legal.find((a) => a.type === 'ABILITY_SKIP')!;
}

describe('golden avec capacites — le Gouverneur devient tuable', () => {
  it('une partie pilotee termine sans violer les invariants d or', () => {
    let s: GameState = createGame({ seed: 99, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
    s = advance(s);
    let guard = 0;
    while (s.phase !== 'TERMINE' && guard++ < 20000) {
      if (!s.awaiting) { s = advance(s); continue; }
      const a = s.awaiting;
      let choice: Action;
      if (a.type === 'ABILITY') choice = abilityChoice(s, a.playerId);
      else if (a.type === 'VOTE_DECLARE') {
        const enemy = s.players.find((p) => p.alive && (p.faction === 'PIRATE' || p.faction === 'ECUME'));
        choice = { type: 'VOTE_DECLARE', playerId: a.playerId, willVote: enemy !== undefined };
      } else {
        const legal = enumerateLegalActions(s, a.playerId);
        choice = legal[0]!;
      }
      s = applyAction(s, choice).state;
      for (const p of s.players) {
        expect(p.gold).toBeGreaterThanOrEqual(0);
        expect(p.gold).toBeLessThanOrEqual(p.maxGold);
      }
    }
    expect(s.phase).toBe('TERMINE');
    expect(['PIRATE', 'NOBLE', 'ECUME']).toContain(s.winner);
  });
});
```

- [ ] **Step 2: Lancer (succès)**

Run: `npm test -w @oye/engine`
Expected: PASS. Si la partie boucle (guard atteint), c'est un signal de blocage à déboguer (analyser pourquoi aucune mort/victoire ne survient).

- [ ] **Step 3: Commit** — `"test(engine): golden avec capacites (Gouverneur tuable)"`

---

## Task 15 : Vérification finale & doc

**Files:** Modify `packages/engine/README.md`

- [ ] **Step 1: Suite complète** — `npm test` (racine) : content + engine verts. `npm run typecheck` propre.
- [ ] **Step 2: Mettre à jour `packages/engine/README.md`**, section « Périmètre actuel », pour refléter : « Plan 2 : capacités actives de Navigation/Nuit (9/12) — Charmeur, Gouverneur, Flibustier, Médecin, Canonnière, Cuistot, Voleuse, Oracle, Singe. Restent (Plan 2-suite) : Sorcière, Sirène, Cache-Sang (couplées au vote). »
- [ ] **Step 3: Commit** — `"docs(engine): perimetre Plan 2 (capacites actives)"`

---

## Auto-revue (auteur du plan)

**Couverture (Plan 2) :** machinerie d'appel Navigation/Nuit (Task 3) ; cadre + skip (Task 4) ; Charmeur (5), Gouverneur (6), Flibustier (7), Médecin (8), Canonnière (9), Cuistot (10), Voleuse (11), Oracle (12), Singe (13) ; golden Gouverneur tuable (14). **Hors périmètre, planifié Plan 2-suite :** Sorcière, Sirène, Cache-Sang. **Plan 3 :** passifs, Cartes Île, Équipage Maudit.

**Placeholders :** aucun (code fourni ; coquille du test Charmeur corrigée en note Step 1).

**Cohérence des types :** toutes les actions de capacité portent `{ playerId, character }` ; `applyAbility` valide contre la requête `ABILITY` ; `finishAbilityCall` avance `_callIndex` ; `enumerateAbilityActions` reste synchronisé avec `applyAbility` (mêmes prédicats de cible). Le dé du Cuistot est lancé dans `phases.ts` au moment de l'appel et réinitialisé après usage/skip/tour.

**Points d'attention pour l'exécutant :**
- Tasks 3 et 4 sont **couplées** : à la fin de la Task 3, des requêtes ABILITY non consommables existent ; implémenter la Task 4 immédiatement, puis relancer toute la suite. Mettre à jour le golden de Plan 1 pour skipper les requêtes ABILITY (noté en Task 4 Step 5).
- Les capacités combinatoires (Cuistot, Voleuse) n'ont qu'une option canonique dans `enumerateAbilityActions` — c'est **volontaire** (suffisant pour bots/tests ; `applyAbility` accepte toute entrée valide). Le signaler, pas le « corriger ».
- `lastTargets` n'est jamais réinitialisé entre tours (règle « pas 2× de suite » inter-tours).
- Aucune capacité couplée au vote dans ce plan ; ne pas anticiper Sorcière/Sirène/Cache-Sang.
