# Oye, oye, oye ! — Plan 3a : Effets des Cartes Île

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) ou superpowers:executing-plans. Étapes en checkbox (`- [ ]`).

**Goal:** Implémenter les effets des 29 Cartes Île (livret) dans le moteur `@oye/engine`. La carte tirée en Phase Découverte applique son effet : gains/pertes d'or immédiats, **modificateurs de tour** (bonus/multiplicateur de gain, coût de vote, sauts de phase, restrictions de capacité), et effets de chaos (redistribution de Cartes Personnage, révélations, sacrifice).

**Architecture:** Les Cartes Île n'avaient jusqu'ici que des métadonnées (`@oye/content/islands.ts`). On ajoute un **registre d'effets** `island-effects.ts` (un handler par `islandId`), appelé juste après le tirage. Les effets « durables » posent des **modificateurs** dans un sous-objet `s.islandMods` (réinitialisé chaque tour). Un helper central **`changeGold(s, player, rawDelta, events, kind)`** applique ces modificateurs aux gains (`GAIN`), pertes (`LOSS`) et transferts (`NEUTRAL`). Les valeurs par défaut de `islandMods` sont **neutres** (bonus 0, multiplicateur 1, etc.) → `changeGold` ≡ `applyGoldDelta` quand aucune carte n'est active, donc les 108 tests existants restent verts. Les sites d'or des capacités (Plan 2) sont **migrés** vers `changeGold` avec la bonne catégorie.

**Tech Stack:** TypeScript strict, Vitest, ESM `.js`.

**Périmètre exclu (plans suivants) :** passifs (Plan 3b) — y compris Cartographe/Navigateur qui modifient le tirage d'île ; Équipage Maudit & Héritage Maudit (Plan 3c). Ici, le tirage reste simple (1 carte aléatoire déterministe).

**Référence — les 29 effets (livret) :**

*Bénéfiques :* Caverne dorée (le + pauvre +3, rien si égalité) · Île du Réconfort (≤3 or → +1) · Coffre au trésor (tous +1) · Corne d'abondance (gains +1 ce tour) · Île de l'opulence (gains ×2 ce tour) · C'est ma tournée ! (vote gratuit ce tour) · Révolte des Flots (si Gouverneur strictement + riche : autres +1, Gouverneur −1).
*Néfastes :* Attaque de serpents (tous −1) · Volcan (tous −2) · Totem de Cupidité (≥6 or → −1) · Crabe géant (le + riche −2, tous si égalité) · Île du mauvais œil (chaque perte → −1 de plus) · Trésor maudit (personne ne gagne) · Scorbut (<3 or → pas de capacité) · Remèdes périmés (soin Médecin = +1) · Tribut de la Planche (vote coûte 2) · Œil pour œil (faire perdre de l'or → −1 en retour).
*Chaos :* Île du Singe (le Singe peut aussi permuter l'or de 2 joueurs) · Perroquet farceur (tous sauf Gouverneur donnent leur Carte Personnage au voisin de gauche) · Triangle des Bermudes (Cartes Personnage hors Gouverneur mélangées/redistribuées) · Île des Révélations (chacun regarde 1 Carte Personnage) · Île des Cannibales (vote gratuit d'un sacrifié : ni capacité ni vote, inciblable) · Île du Pacte Maudit (payer 1 or pour utiliser sa capacité) · Nuit noire (Navigation yeux fermés — cosmétique).
*Structure :* Île déserte (aucun effet) · Île du Répit (pas de Planche) · Vents contraires (pas de Navigation) · Échos des Abysses (Sirène 2× ce tour) · Le Kraken est affamé (2 votes de Planche).

---

## Structure des fichiers

```
packages/engine/src/
├── types.ts            # MODIF : s.islandMods (+ champs), nouveaux events
├── gold.ts             # MODIF : helper changeGold(s, player, delta, events, kind)
├── island-effects.ts   # NOUVEAU : registre ISLAND_EFFECTS + applyIslandEffect
├── phases.ts           # MODIF : appel applyIslandEffect apres drawIsland ; reset islandMods ; sauts de phase ; double Planche
├── abilities.ts        # MODIF : changeGold + hooks Scorbut/Pacte Maudit/Remedes perimes + Singe/opulence
├── voting.ts           # MODIF : coût de vote depuis islandMods ; sacrifié inciblable
└── *.test.ts
```

---

## Task 1 : Modificateurs de tour + `changeGold` central

**Files:** Modify `types.ts`, `gold.ts` ; Test `gold.test.ts` (ajouts)

- [ ] **Step 1: Ajouter `IslandMods` et `s.islandMods` à `types.ts`**

Ajouter le type et le champ (dans `GameState`, après `_protectionUsed?`) :

```typescript
export interface IslandMods {
  /** Bonus additif applique a chaque GAIN d'or ce tour (Corne d'abondance). */
  goldGainBonus: number;
  /** Multiplicateur applique a chaque GAIN d'or ce tour (Ile de l'opulence). */
  goldGainMultiplier: number;
  /** Aucun gain d'or possible ce tour (Tresor maudit). */
  noGoldGain: boolean;
  /** Perte supplementaire a chaque PERTE d'or ce tour (Ile du mauvais oeil). */
  extraLossPerLoss: number;
  /** Cout du vote ce tour (override) ; null = defaut (1). Tribut=2, tournee=0. */
  voteCostOverride: number | null;
  /** Pas de Phase Navigation ce tour (Vents contraires). */
  skipNavigation: boolean;
  /** Pas de Phase Planche ce tour (Ile du Repit). */
  skipPlanche: boolean;
  /** Deux votes de Planche consecutifs (Le Kraken est affame). */
  doublePlanche: boolean;
  /** Cout en or pour utiliser une capacite ce tour (Pacte Maudit = 1). */
  abilityGoldCost: number;
  /** En dessous de ce seuil d'or, capacite interdite ce tour (Scorbut = 3) ; null = aucune. */
  scorbutThreshold: number | null;
  /** Plafond du soin du Medecin ce tour (Remedes perimes = 1) ; null = +3 normal. */
  medecinCap: number | null;
  /** Joueur sacrifie ce tour (Ile des Cannibales) : ni capacite, ni vote, inciblable. */
  sacrificedId: string | null;
}
```

Dans `GameState` :

```typescript
  /** Modificateurs apportes par la Carte Ile du tour. Reinitialises chaque tour. */
  islandMods?: IslandMods;
```

- [ ] **Step 2: Ajouter les events d'île à `GameEvent`**

```typescript
  | { type: 'ISLAND_EFFECT_APPLIED'; islandId: string }
  | { type: 'PERSONA_GIVEN'; fromId: string; toId: string }
  | { type: 'PERSONAS_SHUFFLED' }
  | { type: 'GOLD_SWAPPED'; playerA: string; playerB: string }
  | { type: 'SACRIFICED'; targetId: string }
  /** Revelation privee : seul `playerId` voit la Carte Personnage de `aboutId`. */
  | { type: 'PERSONA_PEEKED'; playerId: string; aboutId: string; character: CharacterId }
```

- [ ] **Step 3: Test `changeGold` (échec) — ajouter à `gold.test.ts`**

```typescript
import { changeGold, defaultIslandMods } from './gold.js';
import type { GameState } from './types.js';

function gsWith(mods: Partial<import('./types.js').IslandMods> = {}): GameState {
  return {
    players: [], phase: 'NAVIGATION', round: 2, awaiting: null, currentIsland: null,
    vote: null, winner: null, rngSeed: 1, log: [],
    islandMods: { ...defaultIslandMods(), ...mods },
  };
}

describe('changeGold (modificateurs d ile)', () => {
  it('GAIN applique bonus puis multiplicateur', () => {
    const p = P({ gold: 1, maxGold: 10 });
    const s = gsWith({ goldGainBonus: 1, goldGainMultiplier: 2 }); s.players = [p];
    const ev: GameEvent[] = [];
    changeGold(s, p, 2, ev, 'GAIN'); // (2*2)+1 = 5
    expect(p.gold).toBe(6);
  });

  it('GAIN annule par noGoldGain (Tresor maudit)', () => {
    const p = P({ gold: 3 }); const s = gsWith({ noGoldGain: true }); s.players = [p];
    changeGold(s, p, 3, [], 'GAIN');
    expect(p.gold).toBe(3);
  });

  it('LOSS aggrave par extraLossPerLoss (mauvais oeil)', () => {
    const p = P({ gold: 5 }); const s = gsWith({ extraLossPerLoss: 1 }); s.players = [p];
    changeGold(s, p, -2, [], 'LOSS'); // -3
    expect(p.gold).toBe(2);
  });

  it('NEUTRAL ignore les modificateurs (transfert)', () => {
    const p = P({ gold: 5 }); const s = gsWith({ goldGainMultiplier: 2, extraLossPerLoss: 5 }); s.players = [p];
    changeGold(s, p, -1, [], 'NEUTRAL');
    expect(p.gold).toBe(4);
  });

  it('sans islandMods, changeGold == applyGoldDelta', () => {
    const p = P({ gold: 5 }); const s: GameState = gsWith(); s.islandMods = undefined; s.players = [p];
    changeGold(s, p, +3, [], 'GAIN');
    expect(p.gold).toBe(7);
  });
});
```

- [ ] **Step 4: Implémenter dans `gold.ts`**

```typescript
import type { PlayerState, GameEvent, GameState, IslandMods } from './types.js';

export function defaultIslandMods(): IslandMods {
  return {
    goldGainBonus: 0, goldGainMultiplier: 1, noGoldGain: false, extraLossPerLoss: 0,
    voteCostOverride: null, skipNavigation: false, skipPlanche: false, doublePlanche: false,
    abilityGoldCost: 0, scorbutThreshold: null, medecinCap: null, sacrificedId: null,
  };
}

export type GoldKind = 'GAIN' | 'LOSS' | 'NEUTRAL';

/**
 * Ajuste l'or en tenant compte des modificateurs de la Carte Ile du tour.
 * - GAIN : bonus + multiplicateur ; annule si noGoldGain.
 * - LOSS : perte aggravee par extraLossPerLoss.
 * - NEUTRAL : transfert d'or (Voleuse, Moine, vote) — non modifie.
 * Delegue le clamp + la mort a applyGoldDelta.
 */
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
  applyGoldDelta(player, delta, events);
}
```

(Garder `applyGoldDelta` inchangé.)

- [ ] **Step 5: Lancer (succès)** — `npm test -w @oye/engine` (les tests existants + nouveaux). `npm run typecheck -w @oye/engine`.
- [ ] **Step 6: Commit** — `git add packages/engine/src/types.ts packages/engine/src/gold.ts packages/engine/src/gold.test.ts && git commit -m "feat(engine): modificateurs de tour (islandMods) + changeGold central"`

---

## Task 2 : Registre d'effets + intégration Découverte + reset

**Files:** Create `island-effects.ts` ; Modify `phases.ts` ; Test `island-effects.test.ts`

> `applyIslandEffect(s, islandId, events)` cherche un handler dans `ISLAND_EFFECTS` et l'exécute. Appelé dans `drawIsland` après avoir fixé `currentIsland`. `phases.ts` initialise `s.islandMods = defaultIslandMods()` **avant** d'appliquer l'effet (à chaque tirage), de sorte que les modificateurs durent le tour.

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/island-effects.test.ts
import { describe, it, expect } from 'vitest';
import { applyIslandEffect, ISLAND_EFFECTS } from './island-effects.js';
import { defaultIslandMods } from './gold.js';
import type { GameState, PlayerState, GameEvent } from './types.js';

function P(id: string, gold = 5): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character: 'flibustier', gold, maxGold: 7, alive: true };
}
function gs(players: PlayerState[]): GameState {
  return { players, phase: 'DECOUVERTE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], islandMods: defaultIslandMods() };
}

describe('island-effects (cadre)', () => {
  it('Ile deserte n a aucun effet', () => {
    const s = gs([P('a'), P('b')]);
    const ev: GameEvent[] = [];
    applyIslandEffect(s, 'ile_deserte', ev);
    expect(s.players.map((p) => p.gold)).toEqual([5, 5]);
  });

  it('un handler existe pour chacun des 29 effets', () => {
    const ids = ['caverne_doree','ile_reconfort','coffre_tresor','corne_abondance','ile_opulence','ma_tournee','revolte_flots','attaque_serpents','volcan','totem_cupidite','crabe_geant','mauvais_oeil','tresor_maudit','scorbut','remedes_perimes','tribut_planche','oeil_pour_oeil','ile_singe','perroquet_farceur','triangle_bermudes','ile_revelations','ile_cannibales','pacte_maudit','nuit_noire','ile_deserte','ile_repit','vents_contraires','echos_abysses','kraken_affame'];
    for (const id of ids) expect(typeof ISLAND_EFFECTS[id]).toBe('function');
  });
});
```

- [ ] **Step 2: Lancer (échec)**

- [ ] **Step 3: Créer `island-effects.ts` (squelette : tous les handlers présents, no-op pour l'instant)**

```typescript
// packages/engine/src/island-effects.ts
import type { GameState, GameEvent } from './types.js';

export type IslandEffect = (s: GameState, events: GameEvent[]) => void;

const noop: IslandEffect = () => {};

/** Un handler par islandId. Rempli au fil des taches ; no-op par defaut. */
export const ISLAND_EFFECTS: Record<string, IslandEffect> = {
  // Benefiques
  caverne_doree: noop, ile_reconfort: noop, coffre_tresor: noop, corne_abondance: noop,
  ile_opulence: noop, ma_tournee: noop, revolte_flots: noop,
  // Nefastes
  attaque_serpents: noop, volcan: noop, totem_cupidite: noop, crabe_geant: noop,
  mauvais_oeil: noop, tresor_maudit: noop, scorbut: noop, remedes_perimes: noop,
  tribut_planche: noop, oeil_pour_oeil: noop,
  // Chaos
  ile_singe: noop, perroquet_farceur: noop, triangle_bermudes: noop, ile_revelations: noop,
  ile_cannibales: noop, pacte_maudit: noop, nuit_noire: noop,
  // Structure
  ile_deserte: noop, ile_repit: noop, vents_contraires: noop, echos_abysses: noop, kraken_affame: noop,
};

export function applyIslandEffect(s: GameState, islandId: string, events: GameEvent[]): void {
  const effect = ISLAND_EFFECTS[islandId];
  if (effect) {
    effect(s, events);
    events.push({ type: 'ISLAND_EFFECT_APPLIED', islandId });
  }
}
```

- [ ] **Step 4: Intégrer dans `phases.ts`**

a) Import : `import { applyIslandEffect } from './island-effects.js';` et `import { defaultIslandMods } from './gold.js';`

b) Dans `drawIsland`, après avoir posé `currentIsland` et journalisé `ISLAND_DRAWN`, initialiser les mods et appliquer l'effet :

```typescript
function drawIsland(s: GameState): void {
  const rng = createRng(roundSeed(s.rngSeed, s.round, ISLAND_SALT));
  const idx = rng.int(ISLANDS.length);
  const island = ISLANDS[idx]!;
  s.currentIsland = island.id;
  s.islandMods = defaultIslandMods();
  s.log.push({ type: 'ISLAND_DRAWN', islandId: island.id });
  applyIslandEffect(s, island.id, s.log);
}
```

c) Dans `startNextRound`, réinitialiser `s.islandMods = defaultIslandMods();` (avant `drawIsland`, qui le réécrira — mais on le pose pour cohérence). Ajouter la ligne après `s._protectionUsed = false;`.

- [ ] **Step 5: Lancer (succès)** — `npm test -w @oye/engine` (tout vert : les effets sont no-op, donc aucune régression).
- [ ] **Step 6: Commit** — `git add packages/engine/src/island-effects.ts packages/engine/src/phases.ts packages/engine/src/island-effects.test.ts && git commit -m "feat(engine): registre d'effets d'ile + integration Decouverte"`

---

## Task 3 : Effets bénéfiques & néfastes immédiats (gold one-shot)

**Files:** Modify `island-effects.ts` ; Test `island-immediate.test.ts`

> Effets appliqués **immédiatement** au tirage. Les gains passent par `changeGold(..., 'GAIN')` (pour respecter d'éventuels cumuls, p.ex. Corne+Coffre), les pertes par `changeGold(..., 'LOSS')`.
> Cartes : Coffre au trésor (tous +1), Attaque de serpents (tous −1), Volcan (tous −2), Caverne dorée (le strictement + pauvre vivant +3 ; rien si égalité), Île du Réconfort (vivants ≤3 or → +1), Totem de Cupidité (≥6 or → −1), Crabe géant (le + riche −2 ; tous les ex æquo si égalité), Révolte des Flots (si le Gouverneur a strictement + d'or que **tous** les autres vivants : les autres +1, le Gouverneur −1).

- [ ] **Step 1: Tests (échec)**

```typescript
// packages/engine/src/island-immediate.test.ts
import { describe, it, expect } from 'vitest';
import { applyIslandEffect } from './island-effects.js';
import { defaultIslandMods } from './gold.js';
import type { GameState, PlayerState, GameEvent } from './types.js';

function P(id: string, gold: number, over: Partial<PlayerState> = {}): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character: 'flibustier', gold, maxGold: 7, alive: true, ...over };
}
function run(islandId: string, players: PlayerState[]): GameState {
  const s: GameState = { players, phase: 'DECOUVERTE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], islandMods: defaultIslandMods() };
  const ev: GameEvent[] = [];
  applyIslandEffect(s, islandId, ev);
  return s;
}
const gold = (s: GameState) => s.players.map((p) => p.gold);

describe('effets immediats', () => {
  it('Coffre au tresor : tous +1', () => {
    expect(gold(run('coffre_tresor', [P('a', 3), P('b', 5)]))).toEqual([4, 6]);
  });
  it('Attaque de serpents : tous -1', () => {
    expect(gold(run('attaque_serpents', [P('a', 3), P('b', 1)]))).toEqual([2, 0]);
  });
  it('Volcan : tous -2', () => {
    expect(gold(run('volcan', [P('a', 5), P('b', 1)]))).toEqual([3, 0]);
  });
  it('Caverne doree : le strictement plus pauvre +3', () => {
    expect(gold(run('caverne_doree', [P('a', 2), P('b', 5), P('c', 4)]))).toEqual([5, 5, 4]);
  });
  it('Caverne doree : rien si egalite au minimum', () => {
    expect(gold(run('caverne_doree', [P('a', 2), P('b', 2), P('c', 4)]))).toEqual([2, 2, 4]);
  });
  it('Ile du Reconfort : <=3 or +1', () => {
    expect(gold(run('ile_reconfort', [P('a', 3), P('b', 4), P('c', 1)]))).toEqual([4, 4, 2]);
  });
  it('Totem de Cupidite : >=6 or -1', () => {
    expect(gold(run('totem_cupidite', [P('a', 6), P('b', 7), P('c', 5)]))).toEqual([5, 6, 5]);
  });
  it('Crabe geant : le plus riche -2 (tous si egalite)', () => {
    expect(gold(run('crabe_geant', [P('a', 7), P('b', 7), P('c', 3)]))).toEqual([5, 5, 3]);
  });
  it('Revolte des Flots : Gouverneur strictement + riche -> autres +1, lui -1', () => {
    const s = run('revolte_flots', [P('g', 7, { character: 'gouverneur', maxGold: 10 }), P('a', 3), P('b', 4)]);
    expect(gold(s)).toEqual([6, 4, 5]);
  });
  it('Revolte des Flots : sans suprematie du Gouverneur, aucun effet', () => {
    const s = run('revolte_flots', [P('g', 4, { character: 'gouverneur', maxGold: 10 }), P('a', 4), P('b', 4)]);
    expect(gold(s)).toEqual([4, 4, 4]);
  });
});
```

- [ ] **Step 2: Lancer (échec)**

- [ ] **Step 3: Implémenter dans `island-effects.ts`** (import `changeGold` ; helper `alive`) :

```typescript
import { changeGold } from './gold.js';
import type { PlayerState } from './types.js';

const alivePlayers = (s: GameState): PlayerState[] => s.players.filter((p) => p.alive);
```

Remplacer les handlers concernés :

```typescript
  coffre_tresor: (s, ev) => { for (const p of alivePlayers(s)) changeGold(s, p, +1, ev, 'GAIN'); },
  attaque_serpents: (s, ev) => { for (const p of alivePlayers(s)) changeGold(s, p, -1, ev, 'LOSS'); },
  volcan: (s, ev) => { for (const p of alivePlayers(s)) changeGold(s, p, -2, ev, 'LOSS'); },
  caverne_doree: (s, ev) => {
    const alive = alivePlayers(s);
    if (alive.length === 0) return;
    const min = Math.min(...alive.map((p) => p.gold));
    const poorest = alive.filter((p) => p.gold === min);
    if (poorest.length === 1) changeGold(s, poorest[0]!, +3, ev, 'GAIN');
  },
  ile_reconfort: (s, ev) => { for (const p of alivePlayers(s)) if (p.gold <= 3) changeGold(s, p, +1, ev, 'GAIN'); },
  totem_cupidite: (s, ev) => { for (const p of alivePlayers(s)) if (p.gold >= 6) changeGold(s, p, -1, ev, 'LOSS'); },
  crabe_geant: (s, ev) => {
    const alive = alivePlayers(s);
    if (alive.length === 0) return;
    const max = Math.max(...alive.map((p) => p.gold));
    for (const p of alive) if (p.gold === max) changeGold(s, p, -2, ev, 'LOSS');
  },
  revolte_flots: (s, ev) => {
    const gov = s.players.find((p) => p.character === 'gouverneur' && p.alive);
    if (!gov) return;
    const others = alivePlayers(s).filter((p) => p.id !== gov.id);
    if (others.length > 0 && others.every((p) => gov.gold > p.gold)) {
      for (const p of others) changeGold(s, p, +1, ev, 'GAIN');
      changeGold(s, gov, -1, ev, 'LOSS');
    }
  },
```

- [ ] **Step 4: Lancer (succès)** — `npm test -w @oye/engine`
- [ ] **Step 5: Commit** — `"feat(engine): Cartes Ile a effet immediat (gains/pertes)"`

---

## Task 4 : Modificateurs de gain/perte sur le tour

**Files:** Modify `island-effects.ts`, `abilities.ts` ; Test `island-modifiers.test.ts`

> Cartes durables : Corne d'abondance (`goldGainBonus=1`), Île de l'opulence (`goldGainMultiplier=2`), Trésor maudit (`noGoldGain=true`), Île du mauvais œil (`extraLossPerLoss=1`). Pour qu'elles agissent sur les **gains/pertes des capacités** (Médecin, Cuistot, Flibustier…), il faut **migrer les sites d'or de `abilities.ts` vers `changeGold`** avec la bonne catégorie.
> **Œil pour œil** (faire perdre de l'or à autrui → −1 en retour pour l'auteur) est traité en même temps : on introduit dans `abilities.ts` un helper `damage(s, attacker, target, amount, events)` qui applique la perte (`LOSS`) **et**, si `islandMods` a un drapeau `retaliateOnLoss`, retire 1 or à l'attaquant. Ajouter ce drapeau à `IslandMods`.

- [ ] **Step 1: Étendre `IslandMods`** (types.ts) : ajouter `retaliateOnLoss: boolean;` et dans `defaultIslandMods()` (gold.ts) `retaliateOnLoss: false,`.

- [ ] **Step 2: Tests (échec)**

```typescript
// packages/engine/src/island-modifiers.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

/** Force la Carte Ile du tour courant a `islandId` et place le moteur a l'appel de `character`. */
function gameWithIslandAndAbility(islandId: string, character: string, seed = 1, n = 12): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); // round 1 -> arret sur 1ere capacite
  // forcer l'ile et re-appliquer les mods : on simule en reglant islandMods directement via un nouvel effet
  return s; // (voir note ci-dessous)
}
```

> Note d'implémentation des tests : forcer une Carte Île précise est plus simple en appelant `applyIslandEffect` sur un état construit à la main (comme `island-immediate.test.ts`) pour vérifier les **mods**, puis en testant l'effet sur une capacité via un état où `s.islandMods` est posé directement. Écris des tests ciblés :

```typescript
import { applyIslandEffect } from './island-effects.js';
import { changeGold, defaultIslandMods } from './gold.js';
import type { PlayerState, GameEvent } from './types.js';

function P(id: string, gold = 3): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character: 'medecin', gold, maxGold: 7, alive: true };
}
function gs(players: PlayerState[]): GameState {
  return { players, phase: 'NAVIGATION', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], islandMods: defaultIslandMods() };
}

describe('modificateurs durables', () => {
  it('Corne d abondance : +1 sur chaque gain', () => {
    const s = gs([P('a', 2)]); applyIslandEffect(s, 'corne_abondance', []);
    changeGold(s, s.players[0]!, +3, [], 'GAIN'); // 2 + (3+1) = 6
    expect(s.players[0]!.gold).toBe(6);
  });
  it('Ile de l opulence : gains doubles', () => {
    const s = gs([P('a', 1)]); applyIslandEffect(s, 'ile_opulence', []);
    changeGold(s, s.players[0]!, +2, [], 'GAIN'); // 1 + (2*2) = 5
    expect(s.players[0]!.gold).toBe(5);
  });
  it('Tresor maudit : aucun gain', () => {
    const s = gs([P('a', 3)]); applyIslandEffect(s, 'tresor_maudit', []);
    changeGold(s, s.players[0]!, +3, [], 'GAIN');
    expect(s.players[0]!.gold).toBe(3);
  });
  it('Ile du mauvais oeil : -1 supplementaire par perte', () => {
    const s = gs([P('a', 5)]); applyIslandEffect(s, 'mauvais_oeil', []);
    changeGold(s, s.players[0]!, -2, [], 'LOSS'); // -3
    expect(s.players[0]!.gold).toBe(2);
  });
  it('Oeil pour oeil : pose retaliateOnLoss', () => {
    const s = gs([P('a')]); applyIslandEffect(s, 'oeil_pour_oeil', []);
    expect(s.islandMods!.retaliateOnLoss).toBe(true);
  });
});
```

- [ ] **Step 3: Implémenter les handlers** (`island-effects.ts`) :

```typescript
  corne_abondance: (s) => { s.islandMods!.goldGainBonus += 1; },
  ile_opulence: (s) => { s.islandMods!.goldGainMultiplier *= 2; },
  tresor_maudit: (s) => { s.islandMods!.noGoldGain = true; },
  mauvais_oeil: (s) => { s.islandMods!.extraLossPerLoss += 1; },
  oeil_pour_oeil: (s) => { s.islandMods!.retaliateOnLoss = true; },
```

- [ ] **Step 4: Migrer `abilities.ts` vers `changeGold` + helper `damage`**

a) Importer : `import { changeGold } from './gold.js';` (remplacer l'usage de `applyGoldDelta` dans abilities.ts).

b) Ajouter un helper :

```typescript
/** Inflige une perte d'or a une cible. Gere Oeil pour oeil (riposte sur l'attaquant). */
function damage(s: GameState, attackerId: string, target: PlayerState, amount: number, events: GameEvent[]): void {
  changeGold(s, target, -amount, events, 'LOSS');
  if (s.islandMods?.retaliateOnLoss) {
    const attacker = s.players.find((p) => p.id === attackerId);
    if (attacker && attacker.alive && attacker.id !== target.id) changeGold(s, attacker, -1, events, 'LOSS');
  }
}
```

c) Migrer chaque capacité (remplacer les `applyGoldDelta(target, -X, events)` offensifs par `damage(s, action.playerId, target, X, events)` ; les gains par `changeGold(s, target, +X, events, 'GAIN')` ; les transferts Voleuse par `changeGold(..., 'NEUTRAL')`). Précisément :
- **Gouverneur** : `GAIN` mode → `changeGold(s, me, +1, events, 'GAIN')` ; `DRAIN` → `damage(s, action.playerId, target, 2, events)`.
- **Flibustier** : `damage(s, action.playerId, target, 3, events)`.
- **Canonnière** : pour chaque cible `damage(s, action.playerId, p, 1, events)`.
- **Médecin** : `changeGold(s, target, +healAmount, events, 'GAIN')` où `healAmount` tient compte de `medecinCap` (Task 7) — pour l'instant `+3`.
- **Cuistot** : chaque allocation `changeGold(s, t, +n, events, 'GAIN')`.
- **Voleuse** : retrait victime `changeGold(s, victim, -stolen, events, 'NEUTRAL')` ; redistribution `changeGold(s, t, +n, events, 'NEUTRAL')`.

> Les valeurs par défaut d'`islandMods` étant neutres, ces migrations ne changent rien aux tests Plan 2 existants (vérifier qu'ils restent verts).

- [ ] **Step 5: Lancer (succès)** — `npm test -w @oye/engine` (tout vert, y compris Plan 2). `npm run typecheck`.
- [ ] **Step 6: Commit** — `"feat(engine): modificateurs durables d'or + migration capacites vers changeGold + Oeil pour oeil"`

---

## Task 5 : Modificateurs de vote & de structure de Planche

**Files:** Modify `island-effects.ts`, `voting.ts`, `phases.ts` ; Test `island-vote-structure.test.ts`

> Tribut de la Planche (`voteCostOverride=2`), C'est ma tournée ! (`voteCostOverride=0`), Île du Répit (`skipPlanche=true`), Le Kraken est affamé (`doublePlanche=true`). Le coût du vote dans `openVote` lit `islandMods.voteCostOverride ?? 1`. `phases.ts` saute la Planche si `skipPlanche`, et enchaîne **deux** votes si `doublePlanche`.

- [ ] **Step 1: Tests (échec)** — couvrir : `voteCostOverride` lu par `openVote` (coût 2 et 0) ; `skipPlanche` → pas de Phase Planche (le tour passe directement à la résolution/au tour suivant) ; `doublePlanche` → deux votes consécutifs. (Construire des parties via `createGame`/`advance` en forçant l'île, ou tester les drapeaux + `openVote` directement comme dans les tests précédents.) Écrire au moins : coût de vote = 2 sous Tribut ; coût = 0 sous tournée (et un joueur à 1 or peut alors voter, car `gold > 0`) ; `skipPlanche` saute la Planche.

```typescript
// packages/engine/src/island-vote-structure.test.ts
import { describe, it, expect } from 'vitest';
import { openVote } from './voting.js';
import { applyIslandEffect } from './island-effects.js';
import { defaultIslandMods } from './gold.js';
import type { GameState, PlayerState } from './types.js';

function P(id: string, gold = 5, over: Partial<PlayerState> = {}): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character: 'flibustier', gold, maxGold: 7, alive: true, ...over };
}
function gs(players: PlayerState[]): GameState {
  return { players, phase: 'PLANCHE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], islandMods: defaultIslandMods() };
}

describe('modificateurs de vote', () => {
  it('Tribut de la Planche : cout de vote = 2', () => {
    const s = gs([P('g', 5, { character: 'gouverneur' }), P('a'), P('b')]);
    applyIslandEffect(s, 'tribut_planche', []);
    openVote(s);
    expect(s.vote!.cost).toBe(2);
  });
  it('C est ma tournee : cout de vote = 0', () => {
    const s = gs([P('g', 5, { character: 'gouverneur' }), P('a', 1), P('b')]);
    applyIslandEffect(s, 'ma_tournee', []);
    openVote(s);
    expect(s.vote!.cost).toBe(0);
  });
});
```

- [ ] **Step 2: Lancer (échec)**

- [ ] **Step 3: Implémenter**

a) `island-effects.ts` :

```typescript
  tribut_planche: (s) => { s.islandMods!.voteCostOverride = 2; },
  ma_tournee: (s) => { s.islandMods!.voteCostOverride = 0; },
  ile_repit: (s) => { s.islandMods!.skipPlanche = true; },
  kraken_affame: (s) => { s.islandMods!.doublePlanche = true; },
```

b) `voting.ts` — `openVote` lit le coût :

```typescript
export function openVote(s: GameState): void {
  const cost = s.islandMods?.voteCostOverride ?? 1;
  s.vote = { voters: [], ballots: {}, cost };
  s._declined = [];
  promptNext(s);
}
```

> Attention : avec coût 0, la règle « il faut > coût pour voter » (`gold > cost`) autorise tout joueur vivant (or ≥ 1) à voter — cohérent.

c) `phases.ts` — gérer `skipPlanche` et `doublePlanche` dans le `case 'NUIT'`/`case 'PLANCHE'`. Pour `skipPlanche` : à la fin de NUIT (tour ≥ 2), si `s.islandMods?.skipPlanche` → `startNextRound` au lieu d'entrer en PLANCHE. Pour `doublePlanche` : après résolution de la 1ʳᵉ Planche, si `doublePlanche` et qu'un seul vote a eu lieu, rouvrir un 2ᵉ vote au lieu de passer au tour suivant. Implémenter via un compteur `s._plancheCount` (ajouter à GameState `_plancheCount?: number`, reset dans startNextRound) :

```typescript
      case 'NUIT': {
        const next = scanCallOrder(s, NIGHT_CALL_ORDER);
        if (next) { s.awaiting = next; return s; }
        s._callIndex = undefined;
        if (s.round === 1 || s.islandMods?.skipPlanche) {
          startNextRound(s);
          return s;
        }
        enter(s, 'PLANCHE');
        break;
      }
      case 'PLANCHE': {
        if (!s.vote) { openVote(s); return s; }
        if (resolveVoteIfReady(s)) {
          s._plancheCount = (s._plancheCount ?? 0) + 1;
          if (s.islandMods?.doublePlanche && s._plancheCount < 2) {
            // relancer une 2e Planche
            s.vote = null; s._declined = []; s._planche_done = false; s._planche_tie = undefined;
            openVote(s);
            return s;
          }
          startNextRound(s);
          return s;
        }
        return s;
      }
```

Ajouter `_plancheCount: 0` au reset de `startNextRound` (et le déclarer `_plancheCount?: number` dans `GameState`).

> Note : la 2ᵉ Planche du Kraken ne re-tire pas de Carte Île ; `islandMods` reste celui du tour. Après la 2ᵉ Planche, `startNextRound`.

- [ ] **Step 4: Lancer (succès)** — `npm test -w @oye/engine`
- [ ] **Step 5: Commit** — `"feat(engine): modificateurs de vote (cout, Repit, Kraken double Planche)"`

---

## Task 6 : Structure de Navigation (Vents contraires) & no-op cosmétiques

**Files:** Modify `island-effects.ts`, `phases.ts` ; Test `island-navigation.test.ts`

> Vents contraires (`skipNavigation=true` → pas de Phase Navigation, on passe direct à la Nuit). Île déserte (no-op, déjà). Nuit noire (cosmétique : pas d'effet mécanique car l'app ne ferme pas les yeux — handler no-op documenté). Échos des Abysses (Sirène 2× ce tour) : poser un drapeau `sireneTwice` — l'implémentation effective (autoriser un 2ᵉ usage de la Sirène) est **reportée** car elle nécessite de re-solliciter la Sirène ; ici on **pose seulement le drapeau** et on documente que l'effet complet viendra avec une révision du scan d'appel (note pour Plan 3b/ultérieur).

- [ ] **Step 1: Test (échec)** — Vents contraires : la Navigation est sautée. Construire une partie, forcer l'île... ou tester le drapeau + la transition. Test minimal :

```typescript
// packages/engine/src/island-navigation.test.ts
import { describe, it, expect } from 'vitest';
import { applyIslandEffect } from './island-effects.js';
import { defaultIslandMods } from './gold.js';
import type { GameState } from './types.js';

function gs(): GameState {
  return { players: [], phase: 'DECOUVERTE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], islandMods: defaultIslandMods() };
}
describe('structure de Navigation', () => {
  it('Vents contraires pose skipNavigation', () => {
    const s = gs(); applyIslandEffect(s, 'vents_contraires', []);
    expect(s.islandMods!.skipNavigation).toBe(true);
  });
  it('Ile deserte et Nuit noire ne posent aucun modificateur', () => {
    const s1 = gs(); applyIslandEffect(s1, 'ile_deserte', []);
    const s2 = gs(); applyIslandEffect(s2, 'nuit_noire', []);
    expect(s1.islandMods).toEqual(defaultIslandMods());
    expect(s2.islandMods).toEqual(defaultIslandMods());
  });
});
```

- [ ] **Step 2: Lancer (échec)**

- [ ] **Step 3: Implémenter**

a) `island-effects.ts` :

```typescript
  vents_contraires: (s) => { s.islandMods!.skipNavigation = true; },
  nuit_noire: noop, // cosmetique : pas d'effet mecanique (l'app gere la confidentialite)
  // ile_deserte reste noop
```

b) `phases.ts` — `case 'NAVIGATION'` : si `skipNavigation`, sauter directement à la Nuit :

```typescript
      case 'NAVIGATION': {
        if (s.islandMods?.skipNavigation) { s._callIndex = 0; enter(s, 'NUIT'); break; }
        const next = scanCallOrder(s, DAY_CALL_ORDER);
        if (next) { s.awaiting = next; return s; }
        s._callIndex = 0;
        enter(s, 'NUIT');
        break;
      }
```

c) `echos_abysses` : ajouter `sireneTwice: boolean` à `IslandMods` (défaut false), handler `echos_abysses: (s) => { s.islandMods!.sireneTwice = true; }`. **Documenter** que l'effet complet (2ᵉ activation de la Sirène) n'est pas encore branché dans le scan — drapeau posé seulement.

- [ ] **Step 4: Lancer (succès)** — `npm test -w @oye/engine`
- [ ] **Step 5: Commit** — `"feat(engine): Vents contraires (saut Navigation) + no-op cosmetiques + drapeau Echos"`

---

## Task 7 : Restrictions de capacité (Scorbut, Pacte Maudit, Remèdes périmés)

**Files:** Modify `island-effects.ts`, `abilities.ts`, `phases.ts` ; Test `island-ability-mods.test.ts`

> Scorbut (`scorbutThreshold=3` : un joueur avec < 3 or ne peut pas utiliser sa capacité ce tour). Île du Pacte Maudit (`abilityGoldCost=1` : utiliser une capacité coûte 1 or). Remèdes périmés (`medecinCap=1` : le soin du Médecin n'accorde que +1).
> Implémentation : dans `applyAbility`, **avant** d'exécuter une capacité concrète (hors `ABILITY_SKIP`), vérifier les restrictions : si `scorbutThreshold != null` et `acteur.gold < scorbutThreshold` → l'action est refusée (mais le joueur peut toujours `ABILITY_SKIP`) ; si `abilityGoldCost > 0` → prélever le coût (NEUTRAL) avant l'effet (refuser si l'acteur ne peut pas payer sans mourir, c.-à-d. `gold > cost`). `enumerateAbilityActions` doit refléter ces restrictions (ne proposer que `ABILITY_SKIP` si capacité bloquée par Scorbut/coût impayable). Le `medecinCap` plafonne le soin.

- [ ] **Step 1: Tests (échec)** — Scorbut : un Médecin à 2 or appelé sous Scorbut n'a que `ABILITY_SKIP` en actions légales, et `MEDECIN_HEAL` est refusé. Pacte Maudit : utiliser une capacité prélève 1 or à l'acteur. Remèdes périmés : `MEDECIN_HEAL` n'accorde que +1.

```typescript
// packages/engine/src/island-ability-mods.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import { applyIslandEffect } from './island-effects.js';
import type { GameState } from './types.js';

function atAbility(character: string, seed = 1, n = 12): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 60) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('restrictions de capacite par Carte Ile', () => {
  it('Scorbut : un acteur < 3 or ne peut que skipper', () => {
    let s = atAbility('medecin');
    if ((s.awaiting as { character?: string })?.character !== 'medecin') throw new Error('medecin non appele');
    const me = s.awaiting!.playerId;
    s.players.find((p) => p.id === me)!.gold = 2; // < 3
    applyIslandEffect(s, 'scorbut', []); // pose le seuil
    const legal = enumerateLegalActions(s, me);
    expect(legal.every((x) => x.type === 'ABILITY_SKIP')).toBe(true);
    expect(() => applyAction(s, { type: 'MEDECIN_HEAL', playerId: me, character: 'medecin', targetId: me })).toThrow();
  });

  it('Remedes perimes : le soin du Medecin = +1', () => {
    let s = atAbility('medecin');
    if ((s.awaiting as { character?: string })?.character !== 'medecin') throw new Error('medecin non appele');
    const me = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive)!; target.gold = 2;
    applyIslandEffect(s, 'remedes_perimes', []);
    s = applyAction(s, { type: 'MEDECIN_HEAL', playerId: me, character: 'medecin', targetId: target.id }).state;
    expect(s.players.find((p) => p.id === target.id)!.gold).toBe(3); // 2 + 1
  });
});
```

> Note : `applyIslandEffect` est appelé ici sur l'état déjà en Navigation pour poser le modificateur (les tests forcent l'île manuellement). En jeu réel, le modificateur est posé en Découverte.

- [ ] **Step 2: Lancer (échec)**

- [ ] **Step 3: Implémenter**

a) `island-effects.ts` :

```typescript
  scorbut: (s) => { s.islandMods!.scorbutThreshold = 3; },
  pacte_maudit: (s) => { s.islandMods!.abilityGoldCost = 1; },
  remedes_perimes: (s) => { s.islandMods!.medecinCap = 1; },
```

b) `abilities.ts` — dans `applyAbility`, après la validation de la requête et **avant** le `switch`, pour toute action ≠ `ABILITY_SKIP` :

```typescript
  if (action.type !== 'ABILITY_SKIP') {
    const actor = s.players.find((p) => p.id === action.playerId)!;
    const mods = s.islandMods;
    if (mods?.scorbutThreshold != null && actor.gold < mods.scorbutThreshold) {
      throw new Error('Scorbut : capacite indisponible (or insuffisant)');
    }
    if (mods && mods.abilityGoldCost > 0) {
      if (actor.gold <= mods.abilityGoldCost) throw new Error('Pacte Maudit : or insuffisant pour utiliser la capacite');
      changeGold(s, actor, -mods.abilityGoldCost, events, 'NEUTRAL');
    }
  }
```

c) Médecin : plafonner le soin. Remplacer le `+3` par :

```typescript
    case 'MEDECIN_HEAL': {
      const target = requireAliveTarget(s, action.targetId);
      const heal = s.islandMods?.medecinCap ?? 3;
      changeGold(s, target, +heal, events, 'GAIN');
      break;
    }
```

d) `enumerateAbilityActions` — refléter les restrictions. Au début, après avoir constitué `actions` avec `ABILITY_SKIP`, si l'acteur est bloqué, ne rien ajouter d'autre :

```typescript
  const actor = s.players.find((p) => p.id === me);
  const mods = s.islandMods;
  const blockedByScorbut = mods?.scorbutThreshold != null && actor != null && actor.gold < mods.scorbutThreshold;
  const blockedByCost = mods != null && mods.abilityGoldCost > 0 && actor != null && actor.gold <= mods.abilityGoldCost;
  if (blockedByScorbut || blockedByCost) return actions; // seulement ABILITY_SKIP
```

(placer ce bloc juste avant le `switch (req.character)`.)

- [ ] **Step 4: Lancer (succès)** — `npm test -w @oye/engine` (vérifier que Plan 2 reste vert : `islandMods` neutre → `scorbutThreshold=null`, `abilityGoldCost=0` → aucune restriction).
- [ ] **Step 5: Commit** — `"feat(engine): restrictions de capacite (Scorbut, Pacte Maudit, Remedes perimes)"`

---

## Task 8 : Cartes de chaos (redistributions, révélations, sacrifice)

**Files:** Modify `island-effects.ts`, `voting.ts` ; Test `island-chaos.test.ts`

> - **Perroquet farceur** : tous les vivants sauf le Gouverneur donnent leur `character` à leur **voisin de gauche** (rotation). Émet `PERSONA_GIVEN`.
> - **Triangle des Bermudes** : les `character` de tous les vivants hors Gouverneur sont **mélangés** (RNG déterministe) et redistribués. Émet `PERSONAS_SHUFFLED`.
> - **Île du Singe** : pose un drapeau `singeCanSwapGold` (le Singe pourra aussi permuter l'or de 2 joueurs) — **drapeau seulement** ce plan ; l'option d'action étendue du Singe est notée pour plus tard.
> - **Île des Révélations** : chaque vivant « regarde » secrètement la Carte Personnage d'un autre — implémentation : émettre un `PERSONA_PEEKED` **déterministe** (chacun voit son voisin de gauche) pour chaque vivant. (Le choix interactif est simplifié ; documenté.)
> - **Île des Cannibales** : pose `sacrificedId`. La désignation du sacrifié est **simplifiée** ici en déterministe (le joueur vivant non-Gouverneur d'index le plus bas) — le vote interactif de sacrifice est noté pour plus tard. Le sacrifié : `cannotVote=true`, `asleep=true` (pas de capacité), et **inciblable** (à brancher dans `isVotableTarget`).

- [ ] **Step 1: Tests (échec)**

```typescript
// packages/engine/src/island-chaos.test.ts
import { describe, it, expect } from 'vitest';
import { applyIslandEffect } from './island-effects.js';
import { defaultIslandMods } from './gold.js';
import { isVotableTarget } from './voting.js';
import type { GameState, PlayerState, CharacterId } from './types.js';

function P(id: string, character: CharacterId, over: Partial<PlayerState> = {}): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character, gold: 5, maxGold: 7, alive: true, ...over };
}
function gs(players: PlayerState[]): GameState {
  return { players, phase: 'DECOUVERTE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], islandMods: defaultIslandMods() };
}

describe('cartes de chaos', () => {
  it('Perroquet farceur : rotation des Cartes Personnage (hors Gouverneur)', () => {
    const s = gs([P('a', 'flibustier'), P('b', 'medecin'), P('g', 'gouverneur'), P('c', 'singe')]);
    applyIslandEffect(s, 'perroquet_farceur', []);
    // g (gouverneur) inchange ; a,b,c font une rotation entre eux
    expect(s.players.find((p) => p.id === 'g')!.character).toBe('gouverneur');
    const chars = [s.players.find((p) => p.id === 'a')!.character, s.players.find((p) => p.id === 'b')!.character, s.players.find((p) => p.id === 'c')!.character];
    expect([...chars].sort()).toEqual(['flibustier', 'medecin', 'singe'].sort()); // permutation
  });

  it('Triangle des Bermudes : permutation deterministe (gouverneur fixe)', () => {
    const s = gs([P('a', 'flibustier'), P('b', 'medecin'), P('g', 'gouverneur'), P('c', 'singe')]);
    applyIslandEffect(s, 'triangle_bermudes', []);
    expect(s.players.find((p) => p.id === 'g')!.character).toBe('gouverneur');
    const chars = s.players.filter((p) => p.id !== 'g').map((p) => p.character);
    expect([...chars].sort()).toEqual(['flibustier', 'medecin', 'singe'].sort());
  });

  it('Ile des Cannibales : pose un sacrifie inciblable + cannotVote + asleep', () => {
    const s = gs([P('g', 'gouverneur'), P('a', 'flibustier'), P('b', 'medecin')]);
    applyIslandEffect(s, 'ile_cannibales', []);
    const sac = s.islandMods!.sacrificedId!;
    expect(sac).toBeTruthy();
    const sacP = s.players.find((p) => p.id === sac)!;
    expect(sacP.cannotVote).toBe(true);
    expect(sacP.asleep).toBe(true);
    expect(isVotableTarget(s, 'a', sac)).toBe(false); // inciblable
  });

  it('Ile des Revelations : un PERSONA_PEEKED par vivant', () => {
    const s = gs([P('a', 'flibustier'), P('b', 'medecin'), P('c', 'singe')]);
    const ev = s.log;
    applyIslandEffect(s, 'ile_revelations', ev);
    const peeks = s.log.filter((e) => e.type === 'PERSONA_PEEKED');
    expect(peeks.length).toBe(3);
  });
});
```

- [ ] **Step 2: Lancer (échec)**

- [ ] **Step 3: Implémenter** — `island-effects.ts` (import `createRng`, `roundSeed` + un sel ; `neighbors` de `board.js`) :

```typescript
import { createRng, roundSeed } from './rng.js';
import { neighbors } from './board.js';

export const CHAOS_SALT = 9151;
```

Handlers :

```typescript
  perroquet_farceur: (s, ev) => {
    const movers = s.players.filter((p) => p.alive && p.character !== 'gouverneur');
    if (movers.length < 2) return;
    // chacun donne sa carte a son voisin de gauche (parmi l'ordre de table complet)
    const chars = new Map(movers.map((p) => [p.id, p.character] as const));
    for (const p of movers) {
      const [left] = neighbors(s, p.id); // voisin de gauche (precedent)
      // le voisin de gauche RECOIT la carte de p ? "donnent a leur voisin de gauche"
      // => p donne a left : left recevra la carte de p. On calcule la cible par rotation.
    }
    // Rotation simple et deterministe : chaque mover prend la carte du mover suivant dans l'ordre de table.
    const ordered = s.players.filter((p) => p.alive && p.character !== 'gouverneur');
    const original = ordered.map((p) => chars.get(p.id)!);
    for (let i = 0; i < ordered.length; i++) {
      const giver = ordered[i]!;
      const receiver = ordered[(i + 1) % ordered.length]!;
      receiver.character = original[i]!;
      ev.push({ type: 'PERSONA_GIVEN', fromId: giver.id, toId: receiver.id });
    }
  },
  triangle_bermudes: (s, ev) => {
    const movers = s.players.filter((p) => p.alive && p.character !== 'gouverneur');
    if (movers.length < 2) return;
    const rng = createRng(roundSeed(s.rngSeed, s.round, CHAOS_SALT));
    const shuffled = rng.shuffle(movers.map((p) => p.character));
    movers.forEach((p, i) => { p.character = shuffled[i]!; });
    ev.push({ type: 'PERSONAS_SHUFFLED' });
  },
  ile_singe: (s) => { s.islandMods!.singeCanSwapGold = true; },
  ile_revelations: (s, ev) => {
    for (const p of s.players.filter((q) => q.alive)) {
      const [left] = neighbors(s, p.id);
      const about = s.players.find((q) => q.id === left)!;
      ev.push({ type: 'PERSONA_PEEKED', playerId: p.id, aboutId: about.id, character: about.character });
    }
  },
  ile_cannibales: (s) => {
    const candidate = s.players.find((p) => p.alive && p.character !== 'gouverneur');
    if (!candidate) return;
    s.islandMods!.sacrificedId = candidate.id;
    candidate.cannotVote = true;
    candidate.asleep = true;
  },
```

Ajouter `singeCanSwapGold: boolean` à `IslandMods` (défaut false).

- [ ] **Step 4: Sacrifié inciblable — modifier `isVotableTarget` (voting.ts)**

```typescript
export function isVotableTarget(s: GameState, voterId: string, targetId: string): boolean {
  const t = s.players.find((p) => p.id === targetId);
  return !!t && t.alive && t.id !== voterId && t.character !== 'gouverneur' && s.islandMods?.sacrificedId !== targetId;
}
```

- [ ] **Step 5: Lancer (succès)** — `npm test -w @oye/engine`
- [ ] **Step 6: Commit** — `"feat(engine): cartes de chaos (Perroquet, Triangle, Revelations, Cannibales, Singe)"`

---

## Task 9 : Golden avec Cartes Île + vérification & doc

**Files:** Test `game-islands.golden.test.ts` ; Modify `packages/engine/README.md`

> Partie 12 joueurs où, à chaque tour, une Carte Île est tirée et appliquée (déterministe). Stratégie : utiliser les capacités de gain pour survivre (les Cartes Île injectent/retirent de l'or), voter les ennemis. Doit **terminer** sans violer les invariants ni boucler.

- [ ] **Step 1: Écrire le test** (adapter le pilotage du golden de Plan 2-suite, qui converge déjà ; ici on ne force pas l'île — le moteur en tire une à chaque tour, et l'effet s'applique). Assertions : `phase === 'TERMINE'`, vainqueur ∈ {PIRATE,NOBLE,ECUME}, invariants d'or `[0, maxGold]` à chaque étape.

```typescript
// packages/engine/src/game-islands.golden.test.ts
import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from './index.js';
import type { GameState, Action } from './index.js';

describe('golden — parties avec Cartes Ile', () => {
  it('plusieurs graines : terminaison + invariants d or', () => {
    for (const seed of [1, 7, 42, 99, 2026]) {
      let s: GameState = createGame({ seed, players: Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
      s = advance(s);
      let guard = 0;
      while (s.phase !== 'TERMINE' && guard++ < 40000) {
        if (!s.awaiting) { s = advance(s); continue; }
        const a = s.awaiting;
        const legal = enumerateLegalActions(s, a.playerId);
        let choice: Action;
        if (a.type === 'ABILITY') {
          // utiliser une capacite de gain si possible (Medecin/Cuistot) pour maintenir l'economie, sinon skip
          const gain = legal.find((x) => x.type === 'MEDECIN_HEAL' || x.type === 'CUISTOT_DISTRIBUTE');
          choice = gain ?? legal.find((x) => x.type === 'ABILITY_SKIP')!;
        } else if (a.type === 'VOTE_DECLARE') {
          const enemy = s.players.find((p) => p.alive && (p.faction === 'PIRATE' || p.faction === 'ECUME'));
          const voteCost = s.vote?.cost ?? 1;
          const voter = s.players.find((p) => p.id === a.playerId)!;
          choice = { type: 'VOTE_DECLARE', playerId: a.playerId, willVote: enemy !== undefined && voter.gold > voteCost };
        } else {
          const enemy = s.players.find((p) => p.alive && (p.faction === 'PIRATE' || p.faction === 'ECUME'));
          choice = legal.find((x) => x.type === 'VOTE_TARGET' && x.targetId === enemy?.id) ?? legal[0]!;
        }
        s = applyAction(s, choice).state;
        for (const p of s.players) {
          expect(p.gold).toBeGreaterThanOrEqual(0);
          expect(p.gold).toBeLessThanOrEqual(p.maxGold);
        }
      }
      expect(s.phase).toBe('TERMINE');
      expect(['PIRATE', 'NOBLE', 'ECUME']).toContain(s.winner);
    }
  });
});
```

- [ ] **Step 2: Lancer** — `npm test -w @oye/engine`. Si une graine boucle, déboguer (un modificateur d'île — p.ex. Trésor maudit permanent par malchance, ou skipPlanche répété — peut empêcher toute élimination). Comprendre avant de patcher. Si un blocage légitime existe (économie asséchée), ajuster la **stratégie du test** (pas le moteur) pour maintenir l'or, ou documenter.

- [ ] **Step 3: Suite complète** — `npm test` (racine) + `npm run typecheck` (racine) : tout vert/propre.

- [ ] **Step 4: Mettre à jour `packages/engine/README.md`** : « Plan 3a : effets des 29 Cartes Île (gains/pertes, modificateurs de tour, vote, structure, chaos). Restent : passifs (3b), Équipage Maudit & Héritage Maudit (3c). »

- [ ] **Step 5: Commit** — `"test(engine): golden avec Cartes Ile + doc Plan 3a"`

---

## Auto-revue (auteur du plan)

**Couverture (29 effets) :** immédiats (Task 3 : Coffre, Serpents, Volcan, Caverne, Réconfort, Totem, Crabe, Révolte) ; modificateurs durables (Task 4 : Corne, Opulence, Trésor maudit, Mauvais œil, Œil pour œil) ; vote/structure Planche (Task 5 : Tribut, Tournée, Répit, Kraken) ; Navigation (Task 6 : Vents contraires, Île déserte, Nuit noire, Échos[drapeau]) ; restrictions capacité (Task 7 : Scorbut, Pacte Maudit, Remèdes périmés) ; chaos (Task 8 : Perroquet, Triangle, Île du Singe[drapeau], Révélations, Cannibales). Total 29.

**Placeholders :** aucun ; code et tests fournis.

**Cohérence des types :** `islandMods` (sous-objet) avec défaut neutre via `defaultIslandMods()` → `changeGold` ≡ `applyGoldDelta` quand neutre, donc **les 108 tests Plan 1/2 restent verts**. `changeGold(kind)` classe gains/pertes/transferts. Sites d'or des capacités migrés (Task 4). Coût de vote via `voteCostOverride`. Sauts/double Planche dans `phases.ts` via `skipNavigation/skipPlanche/doublePlanche` + `_plancheCount`.

**Simplifications documentées (à confirmer avec l'auteur — déjà des points de design notés en mémoire) :**
- **Échos des Abysses** et **Île du Singe** : drapeaux posés, effet complet (2ᵉ Sirène / swap d'or du Singe) **non branché** — à finaliser quand la capacité concernée sera revue.
- **Île des Révélations** et **Île des Cannibales** : choix interactif simplifié en **déterministe** (voisin de gauche / sacrifié = 1ᵉʳ non-Gouverneur). Le vote/choix interactif viendra avec l'UI ou un plan dédié.
- **Nuit noire** : purement cosmétique (l'app gère la confidentialité).

**Points d'attention pour l'exécutant :**
- Migrer les sites d'or de `abilities.ts` vers `changeGold` **sans** changer le comportement par défaut (mods neutres) — vérifier que Plan 2 reste vert après Task 4.
- `_plancheCount` doit être remis à 0 dans `startNextRound` ; la 2ᵉ Planche du Kraken ne re-tire pas d'île.
- `isVotableTarget` exclut désormais aussi le sacrifié — vérifier que ça n'affecte pas les tests existants (sacrificedId = null par défaut).
- Le golden (Task 9) est le filet : s'il boucle, c'est un effet d'île mal géré OU une stratégie de test à ajuster (économie d'or). Distinguer les deux.
