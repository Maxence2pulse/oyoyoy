# Oye, oye, oye ! — Plan 1 : Fondations du moteur

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mettre en place le monorepo, le paquet de données `content` (figé d'après le livret) et les fondations du moteur `engine` : création de partie, distribution des Factions et Personnages, machine à états des 4 phases, vote « vanilla », et conditions de victoire — le tout testé en TDD.

**Architecture:** Monorepo en workspaces npm. `packages/content` = données statiques pures (factions, personnages, îles, tableaux de répartition). `packages/engine` = moteur déterministe pur (TypeScript, zéro dépendance runtime, RNG à graine injectée) exposant `createGame`, `applyAction`, `advance`, `enumerateLegalActions`, `deriveWinner`. Aucune capacité de personnage n'est implémentée dans ce plan (Plan 2) : les phases Navigation/Nuit se traversent sans action, seul le vote produit des morts.

**Tech Stack:** TypeScript 5, Node ≥ 20, npm workspaces, Vitest (tests).

**Décisions de design proposées dans ce plan (à valider par l'auteur, mais implémentées de façon déterministe) :**
- **Ordre de priorité des Personnages actifs** (pour 8–11 joueurs) : les 7 du livret puis `oracle, canonniere, sorciere, cuistot, cache_sang`.
- **Ordre d'ajout des passifs** (13→26 joueurs) : `cartographe, pirate_vengeur, ange_gardien, amiral, mendiante, croque_mort, banquier, gardien_ancre, demoiselle, marchand, moine, navigateur, maitre_poudre, capitaine`.
- Le porteur du Personnage **Gouverneur** reçoit **toujours** une Faction **Noble**.

---

## Structure des fichiers (Plan 1)

```
oye-oye-oye/
├── package.json                      # racine, workspaces + scripts
├── tsconfig.base.json                # config TS partagée
├── packages/
│   ├── content/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── factions.ts           # type Faction + tableau de répartition 7-26
│   │       ├── characters.ts         # catalogue des 26 personnages, ordres d'appel, priorités
│   │       ├── islands.ts            # catalogue des Cartes Île (métadonnées)
│   │       └── index.ts
│   └── engine/
│       ├── package.json
│       ├── tsconfig.json
│       ├── vitest.config.ts
│       └── src/
│           ├── rng.ts                # PRNG mulberry32 + shuffle + dé
│           ├── types.ts             # GameState, Player, Phase, Action, etc.
│           ├── setup.ts             # createGame : distribution factions + personnages
│           ├── phases.ts            # machine à états : advance()
│           ├── voting.ts            # vote vanilla (Phase Planche)
│           ├── victory.ts           # deriveWinner()
│           ├── actions.ts           # applyAction + enumerateLegalActions
│           └── index.ts             # API publique
└── (tests co-localisés en *.test.ts à côté des sources)
```

---

## Task 1 : Scaffolding du monorepo

**Files:**
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `.gitignore` (mettre à jour si présent)

- [ ] **Step 1: Créer le `package.json` racine**

```json
{
  "name": "oye-oye-oye",
  "version": "0.0.0",
  "private": true,
  "workspaces": [
    "packages/*"
  ],
  "scripts": {
    "test": "npm run test --workspaces --if-present",
    "build": "npm run build --workspaces --if-present",
    "typecheck": "tsc -b"
  },
  "devDependencies": {
    "typescript": "^5.6.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: Créer `tsconfig.base.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "declaration": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  }
}
```

- [ ] **Step 3: Vérifier/compléter `.gitignore`**

S'assurer que ces lignes existent (le fichier existe déjà à la racine — ajouter si absent) :

```
node_modules/
dist/
*.tsbuildinfo
coverage/
```

- [ ] **Step 4: Installer les dépendances**

Run: `npm install`
Expected: création de `node_modules/` et `package-lock.json`, sans erreur.

- [ ] **Step 5: Commit**

```bash
git add package.json tsconfig.base.json .gitignore package-lock.json
git commit -m "chore: scaffolding monorepo npm workspaces + TS + vitest"
```

---

## Task 2 : Paquet `content` — squelette

**Files:**
- Create: `packages/content/package.json`
- Create: `packages/content/tsconfig.json`
- Create: `packages/content/src/index.ts`

- [ ] **Step 1: Créer `packages/content/package.json`**

```json
{
  "name": "@oye/content",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "src/index.ts",
  "types": "src/index.ts",
  "scripts": {
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  }
}
```

- [ ] **Step 2: Créer `packages/content/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "rootDir": "src",
    "noEmit": true
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Créer `packages/content/src/index.ts` (réexports, rempli par les tâches suivantes)**

```typescript
export * from './factions.js';
export * from './characters.js';
export * from './islands.js';
```

- [ ] **Step 4: Commit**

```bash
git add packages/content
git commit -m "chore(content): squelette du paquet de donnees"
```

---

## Task 3 : `content` — Factions et tableau de répartition

**Files:**
- Create: `packages/content/src/factions.ts`
- Test: `packages/content/src/factions.test.ts`

- [ ] **Step 1: Écrire le test qui échoue**

```typescript
// packages/content/src/factions.test.ts
import { describe, it, expect } from 'vitest';
import { Faction, FACTION_DISTRIBUTION, factionCountsFor } from './factions.js';

describe('factions', () => {
  it('expose les trois factions', () => {
    expect(Faction.PIRATE).toBe('PIRATE');
    expect(Faction.NOBLE).toBe('NOBLE');
    expect(Faction.ECUME).toBe('ECUME');
  });

  it('le tableau couvre 7 a 26 joueurs', () => {
    expect(Object.keys(FACTION_DISTRIBUTION)).toHaveLength(20);
    expect(FACTION_DISTRIBUTION[7]).toEqual({ PIRATE: 3, NOBLE: 3, ECUME: 1 });
    expect(FACTION_DISTRIBUTION[26]).toEqual({ PIRATE: 9, NOBLE: 9, ECUME: 8 });
  });

  it('chaque ligne somme au nombre de joueurs', () => {
    for (let n = 7; n <= 26; n++) {
      const d = FACTION_DISTRIBUTION[n];
      expect(d.PIRATE + d.NOBLE + d.ECUME).toBe(n);
    }
  });

  it('factionCountsFor renvoie la ligne correspondante', () => {
    expect(factionCountsFor(12)).toEqual({ PIRATE: 4, NOBLE: 5, ECUME: 3 });
  });

  it('factionCountsFor rejette un effectif hors bornes', () => {
    expect(() => factionCountsFor(6)).toThrow();
    expect(() => factionCountsFor(27)).toThrow();
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `npm test -w @oye/content`
Expected: FAIL (`factions.js` introuvable).

- [ ] **Step 3: Implémenter `factions.ts`**

```typescript
// packages/content/src/factions.ts
export const Faction = {
  PIRATE: 'PIRATE',
  NOBLE: 'NOBLE',
  ECUME: 'ECUME',
} as const;

export type Faction = (typeof Faction)[keyof typeof Faction];

export interface FactionCounts {
  PIRATE: number;
  NOBLE: number;
  ECUME: number;
}

/** Repartition officielle des Cartes Faction (livret p.4), hors MJ. Gouverneur inclus dans NOBLE. */
export const FACTION_DISTRIBUTION: Record<number, FactionCounts> = {
  7: { PIRATE: 3, NOBLE: 3, ECUME: 1 },
  8: { PIRATE: 3, NOBLE: 3, ECUME: 2 },
  9: { PIRATE: 3, NOBLE: 4, ECUME: 2 },
  10: { PIRATE: 3, NOBLE: 4, ECUME: 3 },
  11: { PIRATE: 4, NOBLE: 4, ECUME: 3 },
  12: { PIRATE: 4, NOBLE: 5, ECUME: 3 },
  13: { PIRATE: 4, NOBLE: 5, ECUME: 4 },
  14: { PIRATE: 5, NOBLE: 5, ECUME: 4 },
  15: { PIRATE: 5, NOBLE: 6, ECUME: 4 },
  16: { PIRATE: 5, NOBLE: 6, ECUME: 5 },
  17: { PIRATE: 6, NOBLE: 6, ECUME: 5 },
  18: { PIRATE: 6, NOBLE: 7, ECUME: 5 },
  19: { PIRATE: 6, NOBLE: 7, ECUME: 6 },
  20: { PIRATE: 7, NOBLE: 7, ECUME: 6 },
  21: { PIRATE: 7, NOBLE: 8, ECUME: 6 },
  22: { PIRATE: 7, NOBLE: 8, ECUME: 7 },
  23: { PIRATE: 8, NOBLE: 8, ECUME: 7 },
  24: { PIRATE: 8, NOBLE: 9, ECUME: 7 },
  25: { PIRATE: 8, NOBLE: 9, ECUME: 8 },
  26: { PIRATE: 9, NOBLE: 9, ECUME: 8 },
};

export const MIN_PLAYERS = 7;
export const MAX_PLAYERS = 26;

export function factionCountsFor(playerCount: number): FactionCounts {
  const counts = FACTION_DISTRIBUTION[playerCount];
  if (!counts) {
    throw new Error(`Effectif non supporte: ${playerCount} (attendu ${MIN_PLAYERS}-${MAX_PLAYERS})`);
  }
  return counts;
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `npm test -w @oye/content`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/content/src/factions.ts packages/content/src/factions.test.ts
git commit -m "feat(content): factions et tableau de repartition 7-26"
```

---

## Task 4 : `content` — Catalogue des personnages

**Files:**
- Create: `packages/content/src/characters.ts`
- Test: `packages/content/src/characters.test.ts`

- [ ] **Step 1: Écrire le test qui échoue**

```typescript
// packages/content/src/characters.test.ts
import { describe, it, expect } from 'vitest';
import {
  CHARACTERS,
  DAY_CALL_ORDER,
  NIGHT_CALL_ORDER,
  OFFENSIVE_IDS,
  charactersFor,
} from './characters.js';

describe('characters', () => {
  it('contient 12 actifs et 14 passifs', () => {
    const active = CHARACTERS.filter((c) => c.kind === 'DAY' || c.kind === 'NIGHT');
    const passive = CHARACTERS.filter((c) => c.kind === 'PASSIVE');
    expect(active).toHaveLength(12);
    expect(passive).toHaveLength(14);
  });

  it('ordres d appel jour et nuit conformes au livret', () => {
    expect(DAY_CALL_ORDER).toEqual([
      'charmeur', 'gouverneur', 'flibustier', 'medecin', 'canonniere', 'cuistot',
    ]);
    expect(NIGHT_CALL_ORDER).toEqual([
      'voleuse', 'oracle', 'sorciere', 'sirene', 'cache_sang', 'singe',
    ]);
  });

  it('les trois offensifs sont identifies', () => {
    expect([...OFFENSIVE_IDS].sort()).toEqual(['canonniere', 'flibustier', 'voleuse']);
  });

  it('chaque id est unique', () => {
    const ids = CHARACTERS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('charactersFor(7) renvoie les 7 du livret, dont le gouverneur', () => {
    const got = charactersFor(7);
    expect(got).toEqual([
      'charmeur', 'gouverneur', 'flibustier', 'medecin', 'voleuse', 'sirene', 'singe',
    ]);
  });

  it('charactersFor(12) renvoie exactement les 12 actifs', () => {
    const got = charactersFor(12);
    expect(got).toHaveLength(12);
    expect(got).toContain('gouverneur');
    expect(got.every((id) => DAY_CALL_ORDER.includes(id as never) || NIGHT_CALL_ORDER.includes(id as never))).toBe(true);
  });

  it('charactersFor(N>12) ajoute des passifs en plus des 12 actifs', () => {
    const got = charactersFor(15);
    expect(got).toHaveLength(15);
    expect(got.slice(0, 12).sort()).toEqual([...DAY_CALL_ORDER, ...NIGHT_CALL_ORDER].sort());
    expect(got.slice(12)).toEqual(['cartographe', 'pirate_vengeur', 'ange_gardien']);
  });

  it('charactersFor(26) distribue les 26 personnages, gouverneur inclus', () => {
    const got = charactersFor(26);
    expect(got).toHaveLength(26);
    expect(new Set(got).size).toBe(26);
    expect(got).toContain('gouverneur');
  });

  it('charactersFor inclut toujours le gouverneur', () => {
    for (let n = 7; n <= 26; n++) {
      expect(charactersFor(n)).toContain('gouverneur');
    }
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `npm test -w @oye/content`
Expected: FAIL (`characters.js` introuvable).

- [ ] **Step 3: Implémenter `characters.ts`**

```typescript
// packages/content/src/characters.ts
export type CharacterKind = 'DAY' | 'NIGHT' | 'PASSIVE';

export type CharacterId =
  | 'charmeur' | 'gouverneur' | 'flibustier' | 'medecin' | 'canonniere' | 'cuistot'
  | 'voleuse' | 'oracle' | 'sorciere' | 'sirene' | 'cache_sang' | 'singe'
  | 'cartographe' | 'pirate_vengeur' | 'demoiselle' | 'amiral' | 'moine'
  | 'ange_gardien' | 'marchand' | 'mendiante' | 'gardien_ancre' | 'croque_mort'
  | 'banquier' | 'maitre_poudre' | 'navigateur' | 'capitaine';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  kind: CharacterKind;
  offensive: boolean;
}

/** Ordre d'appel fixe en Phase Navigation (Jour) — livret. */
export const DAY_CALL_ORDER: CharacterId[] = [
  'charmeur', 'gouverneur', 'flibustier', 'medecin', 'canonniere', 'cuistot',
];

/** Ordre d'appel fixe en Phase Silence des Flots (Nuit) — livret. */
export const NIGHT_CALL_ORDER: CharacterId[] = [
  'voleuse', 'oracle', 'sorciere', 'sirene', 'cache_sang', 'singe',
];

/** Personnages offensifs concernes par l'Heritage Maudit. */
export const OFFENSIVE_IDS: ReadonlySet<CharacterId> = new Set<CharacterId>([
  'flibustier', 'canonniere', 'voleuse',
]);

export const CHARACTERS: CharacterDef[] = [
  // Actifs Jour
  { id: 'charmeur', name: 'Le Charmeur des Typhons', kind: 'DAY', offensive: false },
  { id: 'gouverneur', name: 'Le Gouverneur', kind: 'DAY', offensive: false },
  { id: 'flibustier', name: 'Le Flibustier', kind: 'DAY', offensive: true },
  { id: 'medecin', name: 'Le Medecin de Bord', kind: 'DAY', offensive: false },
  { id: 'canonniere', name: 'La Canonniere', kind: 'DAY', offensive: true },
  { id: 'cuistot', name: 'Le Cuistot', kind: 'DAY', offensive: false },
  // Actifs Nuit
  { id: 'voleuse', name: 'La Voleuse de Reliques', kind: 'NIGHT', offensive: true },
  { id: 'oracle', name: "L'Oracle des Mers", kind: 'NIGHT', offensive: false },
  { id: 'sorciere', name: 'La Sorciere Vaudou', kind: 'NIGHT', offensive: false },
  { id: 'sirene', name: 'La Sirene', kind: 'NIGHT', offensive: false },
  { id: 'cache_sang', name: 'Le Cache-Sang', kind: 'NIGHT', offensive: false },
  { id: 'singe', name: 'Le Singe', kind: 'NIGHT', offensive: false },
  // Passifs
  { id: 'cartographe', name: 'Le Cartographe', kind: 'PASSIVE', offensive: false },
  { id: 'pirate_vengeur', name: 'Le Pirate Vengeur', kind: 'PASSIVE', offensive: false },
  { id: 'ange_gardien', name: "L'Ange Gardien", kind: 'PASSIVE', offensive: false },
  { id: 'amiral', name: "L'Amiral", kind: 'PASSIVE', offensive: false },
  { id: 'mendiante', name: 'La Mendiante', kind: 'PASSIVE', offensive: false },
  { id: 'croque_mort', name: 'Le Croque-Mort', kind: 'PASSIVE', offensive: false },
  { id: 'banquier', name: 'Le Banquier', kind: 'PASSIVE', offensive: false },
  { id: 'gardien_ancre', name: "Le Gardien de l'Ancre", kind: 'PASSIVE', offensive: false },
  { id: 'demoiselle', name: 'La Demoiselle', kind: 'PASSIVE', offensive: false },
  { id: 'marchand', name: 'Le Marchand', kind: 'PASSIVE', offensive: false },
  { id: 'moine', name: 'Le Moine des Recifs', kind: 'PASSIVE', offensive: false },
  { id: 'navigateur', name: 'Le Navigateur', kind: 'PASSIVE', offensive: false },
  { id: 'maitre_poudre', name: 'Le Maitre de la Poudre', kind: 'PASSIVE', offensive: false },
  { id: 'capitaine', name: 'Le Capitaine', kind: 'PASSIVE', offensive: false },
];

/**
 * Priorite de distribution des actifs pour les effectifs < 12.
 * Les 7 premiers = set minimal du livret ; les 5 suivants completent jusqu'a 12.
 * (Decision de design — a valider avec l'auteur.)
 */
const ACTIVE_PRIORITY: CharacterId[] = [
  'charmeur', 'gouverneur', 'flibustier', 'medecin', 'voleuse', 'sirene', 'singe',
  'oracle', 'canonniere', 'sorciere', 'cuistot', 'cache_sang',
];

/**
 * Ordre d'ajout des passifs pour les effectifs > 12.
 * (Decision de design — a valider avec l'auteur.)
 */
const PASSIVE_PRIORITY: CharacterId[] = [
  'cartographe', 'pirate_vengeur', 'ange_gardien', 'amiral', 'mendiante',
  'croque_mort', 'banquier', 'gardien_ancre', 'demoiselle', 'marchand',
  'moine', 'navigateur', 'maitre_poudre', 'capitaine',
];

/** Renvoie la liste des Personnages a distribuer pour un effectif donne (toujours longueur = playerCount). */
export function charactersFor(playerCount: number): CharacterId[] {
  if (playerCount < 7 || playerCount > 26) {
    throw new Error(`Effectif non supporte: ${playerCount}`);
  }
  if (playerCount <= 12) {
    return ACTIVE_PRIORITY.slice(0, playerCount);
  }
  return [...ACTIVE_PRIORITY, ...PASSIVE_PRIORITY.slice(0, playerCount - 12)];
}

export function getCharacter(id: CharacterId): CharacterDef {
  const def = CHARACTERS.find((c) => c.id === id);
  if (!def) throw new Error(`Personnage inconnu: ${id}`);
  return def;
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `npm test -w @oye/content`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/content/src/characters.ts packages/content/src/characters.test.ts
git commit -m "feat(content): catalogue des 26 personnages + ordres d appel + distribution"
```

---

## Task 5 : `content` — Catalogue des Cartes Île (métadonnées)

**Files:**
- Create: `packages/content/src/islands.ts`
- Test: `packages/content/src/islands.test.ts`

> Ce plan ne fournit que les **métadonnées** des Cartes Île (id, nom, catégorie). Les **effets** et la **composition exacte du deck** (29 effets vs 33 images, doublons) sont implémentés au Plan 3. On enregistre ici les 29 effets distincts du livret.

- [ ] **Step 1: Écrire le test qui échoue**

```typescript
// packages/content/src/islands.test.ts
import { describe, it, expect } from 'vitest';
import { ISLANDS, IslandCategory } from './islands.js';

describe('islands', () => {
  it('contient les 29 effets distincts du livret', () => {
    expect(ISLANDS).toHaveLength(29);
  });

  it('chaque id est unique', () => {
    const ids = ISLANDS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('repartit les cartes dans les 4 categories', () => {
    const byCat = (c: IslandCategory) => ISLANDS.filter((i) => i.category === c).length;
    expect(byCat('BENEFIQUE')).toBe(7);
    expect(byCat('NEFASTE')).toBe(10);
    expect(byCat('CHAOS')).toBe(7);
    expect(byCat('STRUCTURE')).toBe(5);
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `npm test -w @oye/content`
Expected: FAIL (`islands.js` introuvable).

- [ ] **Step 3: Implémenter `islands.ts`**

```typescript
// packages/content/src/islands.ts
export type IslandCategory = 'BENEFIQUE' | 'NEFASTE' | 'CHAOS' | 'STRUCTURE';

export interface IslandDef {
  id: string;
  name: string;
  category: IslandCategory;
}

/** Les 29 effets distincts du livret. Effets implementes au Plan 3. */
export const ISLANDS: IslandDef[] = [
  // Benefiques (7)
  { id: 'caverne_doree', name: 'Caverne doree', category: 'BENEFIQUE' },
  { id: 'ile_reconfort', name: 'Ile du Reconfort', category: 'BENEFIQUE' },
  { id: 'coffre_tresor', name: 'Coffre au tresor', category: 'BENEFIQUE' },
  { id: 'corne_abondance', name: "Corne d'abondance", category: 'BENEFIQUE' },
  { id: 'ile_opulence', name: "Ile de l'opulence", category: 'BENEFIQUE' },
  { id: 'ma_tournee', name: "C'est ma tournee !", category: 'BENEFIQUE' },
  { id: 'revolte_flots', name: 'Revolte des Flots', category: 'BENEFIQUE' },
  // Nefastes (10)
  { id: 'attaque_serpents', name: 'Attaque de serpents', category: 'NEFASTE' },
  { id: 'volcan', name: 'Volcan en eruption', category: 'NEFASTE' },
  { id: 'totem_cupidite', name: 'Totem de Cupidite', category: 'NEFASTE' },
  { id: 'crabe_geant', name: 'Crabe geant', category: 'NEFASTE' },
  { id: 'mauvais_oeil', name: 'Ile du mauvais oeil', category: 'NEFASTE' },
  { id: 'tresor_maudit', name: 'Tresor maudit', category: 'NEFASTE' },
  { id: 'scorbut', name: 'Scorbut', category: 'NEFASTE' },
  { id: 'remedes_perimes', name: 'Remedes perimes', category: 'NEFASTE' },
  { id: 'tribut_planche', name: 'Tribut de la Planche', category: 'NEFASTE' },
  { id: 'oeil_pour_oeil', name: 'Oeil pour oeil', category: 'NEFASTE' },
  // Chaos / perturbation (7)
  { id: 'ile_singe', name: 'Ile du Singe', category: 'CHAOS' },
  { id: 'perroquet_farceur', name: 'Perroquet farceur', category: 'CHAOS' },
  { id: 'triangle_bermudes', name: 'Triangle des Bermudes', category: 'CHAOS' },
  { id: 'ile_revelations', name: 'Ile des Revelations', category: 'CHAOS' },
  { id: 'ile_cannibales', name: 'Ile des Cannibales', category: 'CHAOS' },
  { id: 'pacte_maudit', name: 'Ile du Pacte Maudit', category: 'CHAOS' },
  { id: 'nuit_noire', name: 'Nuit noire', category: 'CHAOS' },
  // Structure (5)
  { id: 'ile_deserte', name: 'Ile deserte', category: 'STRUCTURE' },
  { id: 'ile_repit', name: 'Ile du Repit', category: 'STRUCTURE' },
  { id: 'vents_contraires', name: 'Vents contraires', category: 'STRUCTURE' },
  { id: 'echos_abysses', name: 'Echos des Abysses', category: 'STRUCTURE' },
  { id: 'kraken_affame', name: 'Le Kraken est affame', category: 'STRUCTURE' },
];
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `npm test -w @oye/content`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/content/src/islands.ts packages/content/src/islands.test.ts
git commit -m "feat(content): catalogue des 29 Cartes Ile (metadonnees)"
```

---

## Task 6 : Paquet `engine` — squelette + RNG déterministe

**Files:**
- Create: `packages/engine/package.json`
- Create: `packages/engine/tsconfig.json`
- Create: `packages/engine/vitest.config.ts`
- Create: `packages/engine/src/rng.ts`
- Test: `packages/engine/src/rng.test.ts`

- [ ] **Step 1: Créer `packages/engine/package.json`**

```json
{
  "name": "@oye/engine",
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
    "@oye/content": "*"
  }
}
```

- [ ] **Step 2: Créer `packages/engine/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "rootDir": "src",
    "noEmit": true
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Créer `packages/engine/vitest.config.ts`**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
});
```

- [ ] **Step 4: Écrire le test RNG qui échoue**

```typescript
// packages/engine/src/rng.test.ts
import { describe, it, expect } from 'vitest';
import { createRng } from './rng.js';

describe('rng', () => {
  it('est deterministe pour une meme graine', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = [a.next(), a.next(), a.next()];
    const seqB = [b.next(), b.next(), b.next()];
    expect(seqA).toEqual(seqB);
  });

  it('next() renvoie une valeur dans [0, 1)', () => {
    const r = createRng(1);
    for (let i = 0; i < 100; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('int(n) renvoie un entier dans [0, n)', () => {
    const r = createRng(7);
    for (let i = 0; i < 100; i++) {
      const v = r.int(6);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
    }
  });

  it('die(6) renvoie un entier dans [1, 6]', () => {
    const r = createRng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) seen.add(r.die(6));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('shuffle est une permutation deterministe', () => {
    const r1 = createRng(123);
    const r2 = createRng(123);
    const out1 = r1.shuffle([1, 2, 3, 4, 5]);
    const out2 = r2.shuffle([1, 2, 3, 4, 5]);
    expect(out1).toEqual(out2);
    expect([...out1].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('shuffle ne mute pas le tableau source', () => {
    const r = createRng(9);
    const src = [1, 2, 3];
    r.shuffle(src);
    expect(src).toEqual([1, 2, 3]);
  });
});
```

- [ ] **Step 5: Lancer le test pour vérifier l'échec**

Run: `npm test -w @oye/engine`
Expected: FAIL (`rng.js` introuvable).

- [ ] **Step 6: Implémenter `rng.ts` (mulberry32)**

```typescript
// packages/engine/src/rng.ts
export interface Rng {
  /** Flottant dans [0, 1). */
  next(): number;
  /** Entier dans [0, n). */
  int(n: number): number;
  /** Lance un de a `faces` faces : entier dans [1, faces]. */
  die(faces: number): number;
  /** Retourne une copie melangee (Fisher-Yates), sans muter la source. */
  shuffle<T>(arr: readonly T[]): T[];
}

/** PRNG mulberry32 : rapide, deterministe, suffisant pour un jeu (pas crypto). */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = (): number => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number): number => Math.floor(next() * n);
  const die = (faces: number): number => int(faces) + 1;
  const shuffle = <T>(arr: readonly T[]): T[] => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = int(i + 1);
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  return { next, int, die, shuffle };
}
```

- [ ] **Step 7: Lancer le test pour vérifier le succès**

Run: `npm test -w @oye/engine`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add packages/engine/package.json packages/engine/tsconfig.json packages/engine/vitest.config.ts packages/engine/src/rng.ts packages/engine/src/rng.test.ts package-lock.json
git commit -m "feat(engine): squelette + RNG deterministe mulberry32"
```

---

## Task 7 : `engine` — Types du jeu

**Files:**
- Create: `packages/engine/src/types.ts`

> Pas de test dédié : ce sont des déclarations de types (vérifiées par `tsc` et utilisées par les tâches suivantes).

- [ ] **Step 1: Implémenter `types.ts`**

```typescript
// packages/engine/src/types.ts
import type { Faction, CharacterId } from '@oye/content';

export type Phase = 'DECOUVERTE' | 'NAVIGATION' | 'NUIT' | 'PLANCHE' | 'TERMINE';

export interface PlayerState {
  /** Identifiant stable (fourni a la creation). */
  id: string;
  /** Pseudo affiche. */
  name: string;
  /** Vrai si controle par un bot (utilise au Plan 4). */
  isBot: boolean;
  faction: Faction;
  character: CharacterId;
  gold: number;
  maxGold: number;
  alive: boolean;
}

export interface GameConfig {
  /** Ordre = placement autour de la table (index voisins). */
  players: Array<{ id: string; name: string; isBot?: boolean }>;
  seed: number;
}

export interface GameState {
  players: PlayerState[];
  /** Index dans `players` du tour de table (place physique). */
  phase: Phase;
  /** Numero de tour, commence a 1. */
  round: number;
  /** Joueur attendu pour une action, ou null si aucune action interactive en attente. */
  awaiting: ActionRequest | null;
  /** Carte Ile tiree ce tour (id), ou null. */
  currentIsland: string | null;
  /** Etat du vote de la Phase Planche, ou null hors vote. */
  vote: VoteState | null;
  /** Vainqueur si la partie est terminee. */
  winner: Faction | null;
  /** Graine RNG courante (avance a chaque consommation pour la reproductibilite). */
  rngSeed: number;
  /** Journal d'evenements produits (pour l'UI et les tests). */
  log: GameEvent[];
}

export interface VoteState {
  /** ids des joueurs ayant leve la main et paye. */
  voters: string[];
  /** map votant -> cible. */
  ballots: Record<string, string>;
  /** Cout en or d'un vote ce tour (1 par defaut). */
  cost: number;
}

/** Une requete d'action que le moteur attend d'un joueur precis. */
export type ActionRequest =
  | { type: 'VOTE_DECLARE'; playerId: string }      // lever la main ou passer
  | { type: 'VOTE_TARGET'; playerId: string }       // designer une cible
  | { type: 'GOUVERNEUR_TIEBREAK'; playerId: string }; // trancher une egalite

/** Une action soumise par un joueur. */
export type Action =
  | { type: 'VOTE_DECLARE'; playerId: string; willVote: boolean }
  | { type: 'VOTE_TARGET'; playerId: string; targetId: string }
  | { type: 'GOUVERNEUR_TIEBREAK'; playerId: string; targetId: string };

export type GameEvent =
  | { type: 'GAME_CREATED'; round: number }
  | { type: 'PHASE_ENTERED'; phase: Phase; round: number }
  | { type: 'ISLAND_DRAWN'; islandId: string }
  | { type: 'GOLD_CHANGED'; playerId: string; delta: number; gold: number }
  | { type: 'PLAYER_DIED'; playerId: string; cause: 'PLANCHE' | 'ZERO_GOLD' }
  | { type: 'GAME_OVER'; winner: Faction };

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}
```

- [ ] **Step 2: Vérifier la compilation des types**

Run: `npm run typecheck -w @oye/engine`
Expected: aucune erreur de type.

- [ ] **Step 3: Commit**

```bash
git add packages/engine/src/types.ts
git commit -m "feat(engine): types du jeu (GameState, Action, events)"
```

---

## Task 8 : `engine` — Création de partie & distribution des Personnages

**Files:**
- Create: `packages/engine/src/setup.ts`
- Test: `packages/engine/src/setup.test.ts`

- [ ] **Step 1: Écrire le test qui échoue**

```typescript
// packages/engine/src/setup.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { factionCountsFor, charactersFor } from '@oye/content';

function cfg(n: number, seed = 1) {
  return {
    seed,
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
  };
}

describe('createGame', () => {
  it('cree un etat en phase DECOUVERTE au tour 1', () => {
    const s = createGame(cfg(7));
    expect(s.phase).toBe('DECOUVERTE');
    expect(s.round).toBe(1);
    expect(s.winner).toBeNull();
  });

  it('distribue exactement les Personnages attendus pour l effectif', () => {
    const s = createGame(cfg(9));
    const expected = charactersFor(9);
    const got = s.players.map((p) => p.character).sort();
    expect(got).toEqual([...expected].sort());
  });

  it('respecte le tableau de repartition des Factions', () => {
    const s = createGame(cfg(12));
    const counts = { PIRATE: 0, NOBLE: 0, ECUME: 0 };
    for (const p of s.players) counts[p.faction]++;
    expect(counts).toEqual(factionCountsFor(12));
  });

  it('le porteur du Gouverneur est toujours Noble', () => {
    for (let seed = 0; seed < 50; seed++) {
      const s = createGame(cfg(10, seed));
      const gov = s.players.find((p) => p.character === 'gouverneur')!;
      expect(gov.faction).toBe('NOBLE');
    }
  });

  it('chaque joueur demarre au maximum (7, ou 10 pour le Gouverneur)', () => {
    const s = createGame(cfg(8));
    for (const p of s.players) {
      const expectedMax = p.character === 'gouverneur' ? 10 : 7;
      expect(p.maxGold).toBe(expectedMax);
      expect(p.gold).toBe(expectedMax);
      expect(p.alive).toBe(true);
    }
  });

  it('est deterministe pour une meme graine', () => {
    const a = createGame(cfg(11, 99));
    const b = createGame(cfg(11, 99));
    expect(a.players).toEqual(b.players);
  });

  it('rejette un effectif hors bornes', () => {
    expect(() => createGame(cfg(6))).toThrow();
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `npm test -w @oye/engine`
Expected: FAIL (`setup.js` introuvable).

- [ ] **Step 3: Implémenter `setup.ts`**

```typescript
// packages/engine/src/setup.ts
import { factionCountsFor, charactersFor, type Faction } from '@oye/content';
import { createRng } from './rng.js';
import type { GameConfig, GameState, PlayerState } from './types.js';

const GOVERNOR_MAX_GOLD = 10;
const DEFAULT_MAX_GOLD = 7;

export function createGame(config: GameConfig): GameState {
  const n = config.players.length;
  const factionCounts = factionCountsFor(n); // jette si hors bornes
  const rng = createRng(config.seed);

  // 1. Distribuer les Personnages : melanger la liste attendue et l'assigner aux sieges.
  const characters = rng.shuffle(charactersFor(n));

  // 2. Construire le sac de Factions, en reservant un Noble pour le Gouverneur.
  const bag: Faction[] = [];
  for (let i = 0; i < factionCounts.PIRATE; i++) bag.push('PIRATE');
  for (let i = 0; i < factionCounts.NOBLE; i++) bag.push('NOBLE');
  for (let i = 0; i < factionCounts.ECUME; i++) bag.push('ECUME');

  const governorSeat = characters.indexOf('gouverneur');
  // Retirer un Noble du sac pour le donner au Gouverneur.
  bag.splice(bag.indexOf('NOBLE'), 1);
  const shuffledBag = rng.shuffle(bag);

  const players: PlayerState[] = config.players.map((p, seat) => {
    const character = characters[seat]!;
    const isGovernor = seat === governorSeat;
    const faction: Faction = isGovernor ? 'NOBLE' : shuffledBag.pop()!;
    const maxGold = character === 'gouverneur' ? GOVERNOR_MAX_GOLD : DEFAULT_MAX_GOLD;
    return {
      id: p.id,
      name: p.name,
      isBot: p.isBot ?? false,
      faction,
      character,
      gold: maxGold,
      maxGold,
      alive: true,
    };
  });

  return {
    players,
    phase: 'DECOUVERTE',
    round: 1,
    awaiting: null,
    currentIsland: null,
    vote: null,
    winner: null,
    rngSeed: config.seed,
    log: [{ type: 'GAME_CREATED', round: 1 }],
  };
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `npm test -w @oye/engine`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/engine/src/setup.ts packages/engine/src/setup.test.ts
git commit -m "feat(engine): creation de partie + distribution factions/personnages"
```

---

## Task 9 : `engine` — Conditions de victoire

**Files:**
- Create: `packages/engine/src/victory.ts`
- Test: `packages/engine/src/victory.test.ts`

- [ ] **Step 1: Écrire le test qui échoue**

```typescript
// packages/engine/src/victory.test.ts
import { describe, it, expect } from 'vitest';
import { deriveWinner } from './victory.js';
import type { PlayerState } from './types.js';
import type { Faction, CharacterId } from '@oye/content';

function P(id: string, faction: Faction, character: CharacterId, alive: boolean): PlayerState {
  return { id, name: id, isBot: false, faction, character, gold: alive ? 5 : 0, maxGold: 7, alive };
}

describe('deriveWinner', () => {
  it('Pirates gagnent si le Gouverneur est mort et un Pirate vit', () => {
    const players = [
      P('a', 'NOBLE', 'gouverneur', false),
      P('b', 'PIRATE', 'flibustier', true),
      P('c', 'NOBLE', 'medecin', true),
      P('d', 'ECUME', 'sirene', true),
    ];
    expect(deriveWinner(players)).toBe('PIRATE');
  });

  it('Pirates ne gagnent pas si le Gouverneur est mort mais aucun Pirate ne vit', () => {
    const players = [
      P('a', 'NOBLE', 'gouverneur', false),
      P('b', 'PIRATE', 'flibustier', false),
      P('c', 'ECUME', 'sirene', true),
    ];
    // Gouverneur mort + plus aucun Pirate => ce n'est pas une victoire Pirate.
    // L'Ecume survit avec un Noble encore en vie ? ici pas de Noble vivant non plus...
    // Ecume derniers survivants => ECUME
    expect(deriveWinner(players)).toBe('ECUME');
  });

  it('Nobles gagnent si tous Pirates et toute l Ecume sont morts', () => {
    const players = [
      P('a', 'NOBLE', 'gouverneur', true),
      P('b', 'PIRATE', 'flibustier', false),
      P('c', 'ECUME', 'sirene', false),
      P('d', 'NOBLE', 'medecin', true),
    ];
    expect(deriveWinner(players)).toBe('NOBLE');
  });

  it('Ecume gagne si ce sont les derniers survivants', () => {
    const players = [
      P('a', 'NOBLE', 'gouverneur', false),
      P('b', 'PIRATE', 'flibustier', false),
      P('c', 'ECUME', 'sirene', true),
      P('d', 'ECUME', 'cache_sang', true),
    ];
    expect(deriveWinner(players)).toBe('ECUME');
  });

  it('renvoie null si la partie continue', () => {
    const players = [
      P('a', 'NOBLE', 'gouverneur', true),
      P('b', 'PIRATE', 'flibustier', true),
      P('c', 'ECUME', 'sirene', true),
    ];
    expect(deriveWinner(players)).toBeNull();
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `npm test -w @oye/engine`
Expected: FAIL (`victory.js` introuvable).

- [ ] **Step 3: Implémenter `victory.ts`**

```typescript
// packages/engine/src/victory.ts
import type { Faction } from '@oye/content';
import type { PlayerState } from './types.js';

/**
 * Determine le vainqueur selon les conditions du livret, ou null si la partie continue.
 * Ordre d'evaluation : Nobles (elimination totale adverse), puis Pirates (Gouverneur mort + 1 Pirate vivant),
 * puis Ecume (derniers survivants).
 */
export function deriveWinner(players: PlayerState[]): Faction | null {
  const alive = players.filter((p) => p.alive);
  const aliveBy = (f: Faction) => alive.filter((p) => p.faction === f).length;
  const governor = players.find((p) => p.character === 'gouverneur');
  const governorDead = governor ? !governor.alive : true;

  // Nobles : plus aucun Pirate ni Ecume en vie.
  if (aliveBy('PIRATE') === 0 && aliveBy('ECUME') === 0 && aliveBy('NOBLE') > 0) {
    return 'NOBLE';
  }

  // Ecume : derniers survivants (uniquement de l'Ecume en vie).
  if (alive.length > 0 && aliveBy('ECUME') === alive.length) {
    return 'ECUME';
  }

  // Pirates : Gouverneur mort + au moins un Pirate vivant.
  if (governorDead && aliveBy('PIRATE') > 0) {
    return 'PIRATE';
  }

  return null;
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `npm test -w @oye/engine`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/engine/src/victory.ts packages/engine/src/victory.test.ts
git commit -m "feat(engine): conditions de victoire des trois factions"
```

---

## Task 10 : `engine` — Mort par 0 or & application des deltas

**Files:**
- Create: `packages/engine/src/gold.ts`
- Test: `packages/engine/src/gold.test.ts`

> Fonction utilitaire pure utilisée partout : ajuste l'or d'un joueur en respectant le plafond et déclenche la mort à 0.

- [ ] **Step 1: Écrire le test qui échoue**

```typescript
// packages/engine/src/gold.test.ts
import { describe, it, expect } from 'vitest';
import { applyGoldDelta } from './gold.js';
import type { PlayerState, GameEvent } from './types.js';

function P(over: Partial<PlayerState> = {}): PlayerState {
  return { id: 'a', name: 'a', isBot: false, faction: 'PIRATE', character: 'flibustier', gold: 5, maxGold: 7, alive: true, ...over };
}

describe('applyGoldDelta', () => {
  it('ajoute de l or sans depasser le plafond', () => {
    const p = P({ gold: 6, maxGold: 7 });
    const events: GameEvent[] = [];
    applyGoldDelta(p, +5, events);
    expect(p.gold).toBe(7);
    expect(events).toContainEqual({ type: 'GOLD_CHANGED', playerId: 'a', delta: 1, gold: 7 });
  });

  it('retire de l or sans descendre sous 0', () => {
    const p = P({ gold: 2 });
    const events: GameEvent[] = [];
    applyGoldDelta(p, -5, events);
    expect(p.gold).toBe(0);
  });

  it('declenche la mort a 0 or', () => {
    const p = P({ gold: 1 });
    const events: GameEvent[] = [];
    applyGoldDelta(p, -1, events);
    expect(p.alive).toBe(false);
    expect(events).toContainEqual({ type: 'PLAYER_DIED', playerId: 'a', cause: 'ZERO_GOLD' });
  });

  it('n applique rien a un joueur deja mort', () => {
    const p = P({ gold: 0, alive: false });
    const events: GameEvent[] = [];
    applyGoldDelta(p, +3, events);
    expect(p.gold).toBe(0);
    expect(events).toHaveLength(0);
  });

  it('un delta nul ne produit pas d evenement', () => {
    const p = P({ gold: 4 });
    const events: GameEvent[] = [];
    applyGoldDelta(p, 0, events);
    expect(events).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `npm test -w @oye/engine`
Expected: FAIL (`gold.js` introuvable).

- [ ] **Step 3: Implémenter `gold.ts`**

```typescript
// packages/engine/src/gold.ts
import type { PlayerState, GameEvent } from './types.js';

/**
 * Ajuste l'or d'un joueur en respectant [0, maxGold].
 * Pousse un GOLD_CHANGED si la valeur change reellement, et un PLAYER_DIED si l'or atteint 0.
 * No-op sur un joueur deja mort.
 */
export function applyGoldDelta(player: PlayerState, delta: number, events: GameEvent[]): void {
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
  }
}
```

- [ ] **Step 4: Lancer le test pour vérifier le succès**

Run: `npm test -w @oye/engine`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/engine/src/gold.ts packages/engine/src/gold.test.ts
git commit -m "feat(engine): ajustement d or + mort a zero"
```

---

## Task 11 : `engine` — Machine à états des phases (`advance`)

**Files:**
- Create: `packages/engine/src/phases.ts`
- Test: `packages/engine/src/phases.test.ts`

> Dans ce plan, Navigation et Nuit ne déclenchent **aucune capacité** : elles sont traversées immédiatement. La Phase Découverte tire une Carte Île **sans appliquer d'effet** (effets au Plan 3) — on enregistre seulement `currentIsland`. La logique du vote (Phase Planche) est branchée à la Task 12. `advance` fait progresser l'état jusqu'au prochain point d'attente (`awaiting != null`), une victoire, ou un nouveau tour.

- [ ] **Step 1: Écrire le test qui échoue**

```typescript
// packages/engine/src/phases.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';

function game(n = 7, seed = 1) {
  return createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
}

describe('advance (sans capacites)', () => {
  it('tire une Carte Ile en Phase Decouverte', () => {
    const s = advance(game());
    expect(s.currentIsland).not.toBeNull();
    expect(s.log.some((e) => e.type === 'ISLAND_DRAWN')).toBe(true);
  });

  it('au tour 1, saute la Phase Planche et passe au tour 2', () => {
    // Tour 1 : pas de vote. advance doit traverser Decouverte->Navigation->Nuit
    // puis demarrer le tour 2 en Decouverte (sans s'arreter sur un vote).
    const s = advance(game());
    expect(s.round).toBe(2);
    expect(s.phase).toBe('DECOUVERTE');
    expect(s.awaiting).toBeNull();
  });

  it('a partir du tour 2, s arrete pour le vote (awaiting VOTE_DECLARE)', () => {
    let s = advance(game()); // -> tour 2, Decouverte deja faite ? on re-advance le tour 2
    s = advance(s); // tour 2 : Decouverte -> Navigation -> Nuit -> PLANCHE (attente vote)
    expect(s.phase).toBe('PLANCHE');
    expect(s.awaiting?.type).toBe('VOTE_DECLARE');
  });

  it('est deterministe', () => {
    const a = advance(game(7, 55));
    const b = advance(game(7, 55));
    expect(a.currentIsland).toBe(b.currentIsland);
    expect(a.round).toBe(b.round);
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `npm test -w @oye/engine`
Expected: FAIL (`phases.js` introuvable).

- [ ] **Step 3: Implémenter `phases.ts`**

```typescript
// packages/engine/src/phases.ts
import { ISLANDS } from '@oye/content';
import { createRng } from './rng.js';
import { deriveWinner } from './victory.js';
import { openVote, isVoteResolved } from './voting.js';
import type { GameState, GameEvent } from './types.js';

/**
 * Fait progresser l'etat jusqu'au prochain point d'attente d'action (awaiting != null),
 * une fin de partie (phase TERMINE), ou le debut d'un nouveau tour pret a etre traverse.
 * Idempotent vis-a-vis des actions : ne consomme jamais d'action joueur, il les attend.
 */
export function advance(state: GameState): GameState {
  const s = clone(state);

  // Boucle jusqu'a un point d'attente ou la fin.
  // Garde-fou anti-boucle infinie.
  for (let guard = 0; guard < 1000; guard++) {
    if (s.phase === 'TERMINE' || s.awaiting) return s;

    const winner = deriveWinner(s.players);
    if (winner) {
      s.winner = winner;
      s.phase = 'TERMINE';
      s.log.push({ type: 'GAME_OVER', winner });
      return s;
    }

    switch (s.phase) {
      case 'DECOUVERTE': {
        drawIsland(s);
        enter(s, 'NAVIGATION');
        break;
      }
      case 'NAVIGATION': {
        // Plan 1 : aucune capacite de jour. Traversee immediate.
        enter(s, 'NUIT');
        break;
      }
      case 'NUIT': {
        // Plan 1 : aucune capacite de nuit. Traversee immediate.
        if (s.round === 1) {
          // Tour 1 : pas de Phase Planche -> tour suivant.
          startNextRound(s);
        } else {
          enter(s, 'PLANCHE');
        }
        break;
      }
      case 'PLANCHE': {
        if (!s.vote) {
          openVote(s); // pose awaiting = VOTE_DECLARE du premier votant potentiel
          return s;
        }
        if (isVoteResolved(s)) {
          startNextRound(s);
        } else {
          return s; // en attente d'actions de vote
        }
        break;
      }
    }
  }
  return s;
}

function enter(s: GameState, phase: GameState['phase']): void {
  s.phase = phase;
  s.log.push({ type: 'PHASE_ENTERED', phase, round: s.round });
}

function startNextRound(s: GameState): void {
  s.round += 1;
  s.currentIsland = null;
  s.vote = null;
  enter(s, 'DECOUVERTE');
}

function drawIsland(s: GameState): void {
  const rng = createRng(s.rngSeed + s.round * 1000);
  const idx = rng.int(ISLANDS.length);
  const island = ISLANDS[idx]!;
  s.currentIsland = island.id;
  s.log.push({ type: 'ISLAND_DRAWN', islandId: island.id });
}

function clone(state: GameState): GameState {
  return structuredClone(state);
}

export type { GameEvent };
```

> Note : `phases.ts` importe `openVote` et `isVoteResolved` de `voting.js`, créés à la Task 12. Les tests de cette tâche ne couvrent que le tour 1 (sans vote) et l'**ouverture** du vote au tour 2 ; ils s'exécuteront une fois `voting.ts` présent. Implémenter `voting.ts` (Task 12) **avant** de lancer les tests de cette tâche, ou créer un stub minimal. Pour respecter le TDD pas-à-pas, créer d'abord le stub ci-dessous.

- [ ] **Step 4: Créer un stub minimal `voting.ts` pour compiler**

```typescript
// packages/engine/src/voting.ts (stub temporaire, complete a la Task 12)
import type { GameState } from './types.js';

export function openVote(s: GameState): void {
  s.vote = { voters: [], ballots: {}, cost: 1 };
  const first = s.players.find((p) => p.alive && p.character !== 'gouverneur');
  s.awaiting = first ? { type: 'VOTE_DECLARE', playerId: first.id } : null;
}

export function isVoteResolved(_s: GameState): boolean {
  return false;
}
```

- [ ] **Step 5: Lancer les tests pour vérifier le succès**

Run: `npm test -w @oye/engine`
Expected: PASS (les tests de phases passent ; le vote complet est testé à la Task 12).

- [ ] **Step 6: Commit**

```bash
git add packages/engine/src/phases.ts packages/engine/src/voting.ts packages/engine/src/phases.test.ts
git commit -m "feat(engine): machine a etats des phases + stub vote"
```

---

## Task 12 : `engine` — Vote « vanilla » de la Phase Planche

**Files:**
- Modify: `packages/engine/src/voting.ts` (remplace le stub)
- Test: `packages/engine/src/voting.test.ts`

> Vote sans capacités (Sirène/Amiral/Demoiselle viennent au Plan 2/3). Déroulé : chaque joueur vivant non-Gouverneur déclare s'il vote (paye 1 or à ce moment), puis désigne une cible. Le Gouverneur ne vote pas. La cible la plus votée est éliminée (mort `PLANCHE`). En cas d'égalité, le Gouverneur tranche (`GOUVERNEUR_TIEBREAK`) ; s'il est mort, l'égalité est résolue par le RNG déterministe.

- [ ] **Step 1: Écrire le test qui échoue**

```typescript
// packages/engine/src/voting.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameAtVote(n = 7, seed = 3): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s); // tour 1 -> tour 2 Decouverte
  s = advance(s); // tour 2 -> PLANCHE, awaiting VOTE_DECLARE
  return s;
}

describe('vote vanilla', () => {
  it('un votant paye 1 or en declarant son vote', () => {
    let s = gameAtVote();
    const voterId = s.awaiting!.playerId;
    const before = s.players.find((p) => p.id === voterId)!.gold;
    s = applyAction(s, { type: 'VOTE_DECLARE', playerId: voterId, willVote: true }).state;
    const after = s.players.find((p) => p.id === voterId)!.gold;
    expect(after).toBe(before - 1);
    expect(s.awaiting?.type).toBe('VOTE_TARGET');
    expect(s.awaiting?.playerId).toBe(voterId);
  });

  it('passer son vote ne coute rien et avance au votant suivant', () => {
    let s = gameAtVote();
    const voterId = s.awaiting!.playerId;
    const before = s.players.find((p) => p.id === voterId)!.gold;
    s = applyAction(s, { type: 'VOTE_DECLARE', playerId: voterId, willVote: false }).state;
    expect(s.players.find((p) => p.id === voterId)!.gold).toBe(before);
    expect(s.awaiting?.playerId).not.toBe(voterId);
  });

  it('le Gouverneur ne fait jamais partie des votants appeles', () => {
    let s = gameAtVote();
    const gov = s.players.find((p) => p.character === 'gouverneur')!;
    // Faire voter tout le monde "non" et verifier que le gouverneur n'est jamais sollicite.
    let guard = 0;
    while (s.awaiting?.type === 'VOTE_DECLARE' && guard++ < 50) {
      expect(s.awaiting.playerId).not.toBe(gov.id);
      s = applyAction(s, { type: 'VOTE_DECLARE', playerId: s.awaiting.playerId, willVote: false }).state;
    }
    expect(true).toBe(true);
  });

  it('elimine la cible majoritaire et la marque morte par PLANCHE', () => {
    let s = gameAtVote(7, 3);
    // Determiner une cible non-gouverneur vivante.
    const target = s.players.find((p) => p.alive && p.character !== 'gouverneur')!;
    // Faire voter chaque votant appele contre la cible.
    let guard = 0;
    while (s.phase === 'PLANCHE' && s.awaiting && guard++ < 100) {
      const a = s.awaiting;
      if (a.type === 'VOTE_DECLARE') {
        const decl = a.playerId === target.id
          ? { type: 'VOTE_DECLARE' as const, playerId: a.playerId, willVote: false }
          : { type: 'VOTE_DECLARE' as const, playerId: a.playerId, willVote: true };
        s = applyAction(s, decl).state;
      } else if (a.type === 'VOTE_TARGET') {
        s = applyAction(s, { type: 'VOTE_TARGET', playerId: a.playerId, targetId: target.id }).state;
      } else if (a.type === 'GOUVERNEUR_TIEBREAK') {
        s = applyAction(s, { type: 'GOUVERNEUR_TIEBREAK', playerId: a.playerId, targetId: target.id }).state;
      }
    }
    expect(s.players.find((p) => p.id === target.id)!.alive).toBe(false);
    expect(s.log.some((e) => e.type === 'PLAYER_DIED' && e.playerId === target.id && e.cause === 'PLANCHE')).toBe(true);
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `npm test -w @oye/engine`
Expected: FAIL (`actions.js` introuvable et `voting.ts` incomplet).

- [ ] **Step 3: Remplacer `voting.ts` par l'implémentation complète**

```typescript
// packages/engine/src/voting.ts
import { createRng } from './rng.js';
import type { GameState, GameEvent, PlayerState } from './types.js';

/** Joueurs sollicites pour voter : vivants, hors Gouverneur, dans l'ordre de table. */
function eligibleVoters(s: GameState): PlayerState[] {
  return s.players.filter((p) => p.alive && p.character !== 'gouverneur');
}

/** Le prochain votant non encore passe (n'a ni vote ni decline). */
function nextVoter(s: GameState): PlayerState | undefined {
  const vote = s.vote!;
  const decided = new Set([...vote.voters, ...declinedIds(s)]);
  return eligibleVoters(s).find((p) => !decided.has(p.id));
}

/** ids ayant explicitement decline (suivi via un marqueur dans ballots = '' ? non : set separe). */
const DECLINED = new WeakMap<GameState, Set<string>>();
function declinedIds(s: GameState): Set<string> {
  let set = DECLINED.get(s);
  if (!set) {
    set = new Set();
    DECLINED.set(s, set);
  }
  return set;
}

export function openVote(s: GameState): void {
  s.vote = { voters: [], ballots: {}, cost: 1 };
  promptNext(s);
}

/** Pose l'attente sur le prochain votant, ou resout le vote si tous ont decide. */
function promptNext(s: GameState): void {
  const next = nextVoter(s);
  if (next) {
    s.awaiting = { type: 'VOTE_DECLARE', playerId: next.id };
  } else {
    s.awaiting = null; // resolution geree par resolveVote via advance
  }
}

export function declareVote(s: GameState, playerId: string, willVote: boolean): GameEvent[] {
  const vote = s.vote!;
  if (s.awaiting?.type !== 'VOTE_DECLARE' || s.awaiting.playerId !== playerId) {
    throw new Error(`Declaration de vote inattendue de ${playerId}`);
  }
  const events: GameEvent[] = [];
  if (willVote) {
    const player = s.players.find((p) => p.id === playerId)!;
    // payer 1 or (importer applyGoldDelta cause une dependance circulaire avec gold ? non, gold n'importe pas voting)
    player.gold = Math.max(0, player.gold - vote.cost);
    events.push({ type: 'GOLD_CHANGED', playerId, delta: -vote.cost, gold: player.gold });
    vote.voters.push(playerId);
    s.awaiting = { type: 'VOTE_TARGET', playerId };
  } else {
    declinedIds(s).add(playerId);
    promptNext(s);
  }
  return events;
}

export function castVote(s: GameState, playerId: string, targetId: string): GameEvent[] {
  if (s.awaiting?.type !== 'VOTE_TARGET' || s.awaiting.playerId !== playerId) {
    throw new Error(`Cible de vote inattendue de ${playerId}`);
  }
  const target = s.players.find((p) => p.id === targetId);
  if (!target || !target.alive) throw new Error(`Cible de vote invalide: ${targetId}`);
  s.vote!.ballots[playerId] = targetId;
  promptNext(s);
  return [];
}

export function governorTiebreak(s: GameState, playerId: string, targetId: string): GameEvent[] {
  if (s.awaiting?.type !== 'GOUVERNEUR_TIEBREAK' || s.awaiting.playerId !== playerId) {
    throw new Error('Tiebreak inattendu');
  }
  const events = eliminate(s, targetId);
  s.awaiting = null;
  return events;
}

/** Vrai si tous les votants ont decide ET, le cas echeant, le tiebreak Gouverneur a ete tranche. */
export function isVoteResolved(s: GameState): boolean {
  if (!s.vote) return false;
  if (s.awaiting) return false; // encore une action en attente
  if (allDecided(s) && !s._planche_done) {
    resolve(s);
  }
  return Boolean(s._planche_done);
}

function allDecided(s: GameState): boolean {
  return nextVoter(s) === undefined;
}

/** Resout le vote : compte les ballots, elimine, ou demande un tiebreak. */
function resolve(s: GameState): void {
  const tally = new Map<string, number>();
  for (const targetId of Object.values(s.vote!.ballots)) {
    tally.set(targetId, (tally.get(targetId) ?? 0) + 1);
  }
  if (tally.size === 0) {
    s._planche_done = true; // personne n'a vote : aucun saut
    return;
  }
  const max = Math.max(...tally.values());
  const leaders = [...tally.entries()].filter(([, c]) => c === max).map(([id]) => id);

  if (leaders.length === 1) {
    eliminateInto(s, leaders[0]!);
    s._planche_done = true;
    return;
  }

  // Egalite : le Gouverneur tranche s'il est vivant ; sinon RNG deterministe.
  const gov = s.players.find((p) => p.character === 'gouverneur');
  if (gov && gov.alive) {
    s.awaiting = { type: 'GOUVERNEUR_TIEBREAK', playerId: gov.id };
    s._planche_tie = leaders;
    return;
  }
  const rng = createRng(s.rngSeed + s.round * 7777);
  eliminateInto(s, leaders[rng.int(leaders.length)]!);
  s._planche_done = true;
}

function eliminateInto(s: GameState, targetId: string): void {
  const events = eliminate(s, targetId);
  s.log.push(...events);
}

function eliminate(s: GameState, targetId: string): GameEvent[] {
  const target = s.players.find((p) => p.id === targetId)!;
  target.alive = false;
  target.gold = 0;
  s._planche_done = true;
  return [{ type: 'PLAYER_DIED', playerId: targetId, cause: 'PLANCHE' }];
}
```

> Le test du tiebreak Gouverneur s'appuie sur `s._planche_tie` (liste des ex aequo). Ajouter ces champs internes au type `GameState` (Step 4).

- [ ] **Step 4: Étendre `GameState` avec les marqueurs internes du vote**

Modifier `packages/engine/src/types.ts`, dans l'interface `GameState`, ajouter :

```typescript
  /** Marqueurs internes de resolution de la Phase Planche (non exposes au client). */
  _planche_done?: boolean;
  _planche_tie?: string[];
```

- [ ] **Step 5: Lancer le test pour vérifier le succès**

Run: `npm test -w @oye/engine`
Expected: PASS (après la Task 13 qui crée `actions.ts`). Si `actions.js` manque encore, passer à la Task 13 puis relancer.

- [ ] **Step 6: Commit**

```bash
git add packages/engine/src/voting.ts packages/engine/src/types.ts packages/engine/src/voting.test.ts
git commit -m "feat(engine): vote vanilla de la Phase Planche + tiebreak Gouverneur"
```

---

## Task 13 : `engine` — `applyAction` + `enumerateLegalActions`

**Files:**
- Create: `packages/engine/src/actions.ts`
- Test: `packages/engine/src/actions.test.ts`

- [ ] **Step 1: Écrire le test qui échoue**

```typescript
// packages/engine/src/actions.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction, enumerateLegalActions } from './actions.js';
import type { GameState } from './types.js';

function gameAtVote(n = 7, seed = 4): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s);
  s = advance(s);
  return s;
}

describe('applyAction', () => {
  it('rejette une action d un joueur qui n est pas attendu', () => {
    const s = gameAtVote();
    const other = s.players.find((p) => p.id !== s.awaiting!.playerId)!;
    expect(() => applyAction(s, { type: 'VOTE_DECLARE', playerId: other.id, willVote: true })).toThrow();
  });

  it('ne mute pas l etat d entree (immutabilite)', () => {
    const s = gameAtVote();
    const snapshot = structuredClone(s);
    applyAction(s, { type: 'VOTE_DECLARE', playerId: s.awaiting!.playerId, willVote: true });
    expect(s).toEqual(snapshot);
  });

  it('apres la derniere action de vote, advance resout et passe au tour suivant', () => {
    let s = gameAtVote(7, 4);
    let guard = 0;
    while (s.phase === 'PLANCHE' && s.awaiting && guard++ < 100) {
      const a = s.awaiting;
      if (a.type === 'VOTE_DECLARE') {
        s = applyAction(s, { type: 'VOTE_DECLARE', playerId: a.playerId, willVote: false }).state;
      }
    }
    // personne n'a vote -> resolution sans mort -> tour suivant
    s = advance(s);
    expect(s.round).toBeGreaterThan(2);
  });
});

describe('enumerateLegalActions', () => {
  it('propose VOTE_DECLARE (oui/non) au votant attendu', () => {
    const s = gameAtVote();
    const voterId = s.awaiting!.playerId;
    const legal = enumerateLegalActions(s, voterId);
    expect(legal).toContainEqual({ type: 'VOTE_DECLARE', playerId: voterId, willVote: true });
    expect(legal).toContainEqual({ type: 'VOTE_DECLARE', playerId: voterId, willVote: false });
  });

  it('ne propose rien a un joueur non attendu', () => {
    const s = gameAtVote();
    const other = s.players.find((p) => p.id !== s.awaiting!.playerId)!;
    expect(enumerateLegalActions(s, other.id)).toEqual([]);
  });

  it('propose une cible vivante par VOTE_TARGET', () => {
    let s = gameAtVote();
    const voterId = s.awaiting!.playerId;
    s = applyAction(s, { type: 'VOTE_DECLARE', playerId: voterId, willVote: true }).state;
    const legal = enumerateLegalActions(s, voterId);
    expect(legal.length).toBeGreaterThan(0);
    expect(legal.every((a) => a.type === 'VOTE_TARGET')).toBe(true);
  });
});
```

- [ ] **Step 2: Lancer le test pour vérifier l'échec**

Run: `npm test -w @oye/engine`
Expected: FAIL (`actions.js` introuvable).

- [ ] **Step 3: Implémenter `actions.ts`**

```typescript
// packages/engine/src/actions.ts
import { declareVote, castVote, governorTiebreak } from './voting.js';
import { advance } from './phases.js';
import type { Action, ApplyResult, GameState } from './types.js';

/**
 * Applique une action joueur a l'etat (immutable : retourne un nouvel etat).
 * Valide que l'action correspond a l'attente courante, puis fait avancer la machine.
 */
export function applyAction(state: GameState, action: Action): ApplyResult {
  const s = structuredClone(state);
  const events = [];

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

  s.log.push(...events);
  const advanced = advance(s);
  return { state: advanced, events };
}

/** Enumere les actions legales d'un joueur donne dans l'etat courant (pour l'IA et les tests). */
export function enumerateLegalActions(state: GameState, playerId: string): Action[] {
  const a = state.awaiting;
  if (!a || a.playerId !== playerId) return [];

  switch (a.type) {
    case 'VOTE_DECLARE':
      return [
        { type: 'VOTE_DECLARE', playerId, willVote: true },
        { type: 'VOTE_DECLARE', playerId, willVote: false },
      ];
    case 'VOTE_TARGET':
      return state.players
        .filter((p) => p.alive && p.id !== playerId && p.character !== 'gouverneur')
        .map((p) => ({ type: 'VOTE_TARGET', playerId, targetId: p.id }));
    case 'GOUVERNEUR_TIEBREAK': {
      const tie = state._planche_tie ?? [];
      return tie.map((targetId) => ({ type: 'GOUVERNEUR_TIEBREAK', playerId, targetId }));
    }
  }
}
```

> Note d'immuabilité : `applyAction` clone l'état en entrée. Le `WeakMap` `DECLINED` de `voting.ts` est lié à l'identité de l'objet `GameState` ; après `structuredClone`, le set de déclinés repart vide à chaque action. Pour que l'état des déclinés survive entre actions, **remplacer le `WeakMap` par un champ explicite** dans `GameState`.

- [ ] **Step 4: Remplacer le `WeakMap DECLINED` par un champ d'état explicite**

Dans `packages/engine/src/types.ts`, ajouter à `GameState` :

```typescript
  /** ids des joueurs ayant decline le vote ce tour (interne). */
  _declined?: string[];
```

Dans `packages/engine/src/voting.ts`, remplacer tout le bloc `WeakMap`/`declinedIds` par :

```typescript
function declinedIds(s: GameState): Set<string> {
  s._declined ??= [];
  return new Set(s._declined);
}

function addDeclined(s: GameState, id: string): void {
  s._declined ??= [];
  if (!s._declined.includes(id)) s._declined.push(id);
}
```

Et dans `declareVote`, remplacer `declinedIds(s).add(playerId);` par `addDeclined(s, playerId);`.
À l'ouverture du vote (`openVote`) et au démarrage d'un nouveau tour, réinitialiser : ajouter `s._declined = [];` dans `openVote`, et `s._declined = []; s._planche_done = false; s._planche_tie = undefined;` dans `startNextRound` (`phases.ts`).

- [ ] **Step 5: Lancer toute la suite pour vérifier le succès**

Run: `npm test -w @oye/engine`
Expected: PASS (rng, setup, victory, gold, phases, voting, actions).

- [ ] **Step 6: Commit**

```bash
git add packages/engine/src/actions.ts packages/engine/src/actions.test.ts packages/engine/src/voting.ts packages/engine/src/phases.ts packages/engine/src/types.ts
git commit -m "feat(engine): applyAction + enumerateLegalActions + etat de vote explicite"
```

---

## Task 14 : `engine` — API publique + partie « golden » de bout en bout

**Files:**
- Create: `packages/engine/src/index.ts`
- Test: `packages/engine/src/game.golden.test.ts`

- [ ] **Step 1: Implémenter l'API publique `index.ts`**

```typescript
// packages/engine/src/index.ts
export { createGame } from './setup.js';
export { advance } from './phases.js';
export { applyAction, enumerateLegalActions } from './actions.js';
export { deriveWinner } from './victory.js';
export { createRng } from './rng.js';
export type {
  GameState, PlayerState, Phase, Action, ActionRequest, GameEvent, GameConfig, ApplyResult, VoteState,
} from './types.js';
```

- [ ] **Step 2: Écrire le test golden (partie complète jusqu'à une victoire)**

```typescript
// packages/engine/src/game.golden.test.ts
import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from './index.js';
import type { GameState } from './index.js';

/**
 * Partie scriptee : a chaque vote, on cible systematiquement le joueur vivant
 * de plus petit index (hors Gouverneur). La partie doit se terminer par une victoire.
 */
describe('partie golden de bout en bout', () => {
  it('atteint une victoire en un nombre fini de tours', () => {
    let s: GameState = createGame({
      seed: 2026,
      players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
    });
    s = advance(s);

    let guard = 0;
    while (s.phase !== 'TERMINE' && guard++ < 5000) {
      if (!s.awaiting) {
        s = advance(s);
        continue;
      }
      const a = s.awaiting;
      const legal = enumerateLegalActions(s, a.playerId);
      // Strategie deterministe : tout le monde vote, contre la 1ere cible legale.
      let choice = legal[0]!;
      if (a.type === 'VOTE_DECLARE') {
        choice = { type: 'VOTE_DECLARE', playerId: a.playerId, willVote: true };
      } else if (a.type === 'VOTE_TARGET' || a.type === 'GOUVERNEUR_TIEBREAK') {
        choice = legal[0]!;
      }
      s = applyAction(s, choice).state;
    }

    expect(s.phase).toBe('TERMINE');
    expect(s.winner).not.toBeNull();
    expect(['PIRATE', 'NOBLE', 'ECUME']).toContain(s.winner);
  });

  it('ne laisse jamais l or hors de [0, maxGold]', () => {
    let s: GameState = createGame({
      seed: 7,
      players: Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
    });
    s = advance(s);
    let guard = 0;
    while (s.phase !== 'TERMINE' && guard++ < 5000) {
      if (!s.awaiting) { s = advance(s); continue; }
      const a = s.awaiting;
      const legal = enumerateLegalActions(s, a.playerId);
      const choice = a.type === 'VOTE_DECLARE'
        ? { type: 'VOTE_DECLARE' as const, playerId: a.playerId, willVote: true }
        : legal[0]!;
      s = applyAction(s, choice).state;
      for (const p of s.players) {
        expect(p.gold).toBeGreaterThanOrEqual(0);
        expect(p.gold).toBeLessThanOrEqual(p.maxGold);
      }
    }
    expect(s.phase).toBe('TERMINE');
  });
});
```

- [ ] **Step 3: Lancer le test pour vérifier le succès**

Run: `npm test -w @oye/engine`
Expected: PASS (la partie se termine, invariants d'or respectés).

- [ ] **Step 4: Vérifier le typecheck global**

Run: `npm run typecheck`
Expected: aucune erreur sur tous les workspaces.

- [ ] **Step 5: Commit**

```bash
git add packages/engine/src/index.ts packages/engine/src/game.golden.test.ts
git commit -m "feat(engine): API publique + partie golden de bout en bout"
```

---

## Task 15 : Vérification finale & documentation du Plan 1

**Files:**
- Create: `packages/engine/README.md`
- Create: `packages/content/README.md`

- [ ] **Step 1: Lancer toute la suite de tests du monorepo**

Run: `npm test`
Expected: tous les paquets verts (`@oye/content`, `@oye/engine`).

- [ ] **Step 2: Écrire `packages/content/README.md`**

```markdown
# @oye/content

Données statiques du jeu *Oye, oye, oye !* (figées d'après le livret) :
- `factions.ts` — factions + tableau de répartition 7→26 joueurs.
- `characters.ts` — 26 personnages, ordres d'appel jour/nuit, distribution par effectif.
- `islands.ts` — 29 effets de Cartes Île (métadonnées ; effets implémentés dans `@oye/engine`).

Aucune dépendance runtime. Importé par `@oye/engine` et (plus tard) le client.
```

- [ ] **Step 3: Écrire `packages/engine/README.md`**

```markdown
# @oye/engine

Moteur de règles déterministe (TypeScript pur, zéro dépendance runtime hors `@oye/content`).

## API
- `createGame(config)` — crée une partie (distribution factions/personnages).
- `advance(state)` — fait progresser la machine à phases jusqu'au prochain point d'attente / victoire.
- `applyAction(state, action)` — applique une action joueur (immutable).
- `enumerateLegalActions(state, playerId)` — coups légaux (IA + tests).
- `deriveWinner(players)` — condition de victoire.

## Périmètre actuel (Plan 1)
Setup, phases, vote vanilla, victoire. **Les capacités des personnages et les effets des Cartes Île arrivent aux Plans 2 et 3.**

Tests : `npm test -w @oye/engine`.
```

- [ ] **Step 4: Commit**

```bash
git add packages/engine/README.md packages/content/README.md
git commit -m "docs: README des paquets content et engine (Plan 1)"
```

---

## Auto-revue (effectuée par l'auteur du plan)

**Couverture du spec (Plan 1 uniquement) :**
- §1 monorepo workspaces ✓ (Task 1). §5.1 engine pur déterministe ✓. §5.2 content ✓.
- §2.1 factions & victoire ✓ (Task 9). §2.2 or max/départ ✓ (Task 8/10). §2.4 phases & premier tour sans Planche ✓ (Task 11). §9.1 tableau factions ✓ (Task 3).
- §5.1 RNG à graine ✓ (Task 6), `enumerateLegalActions` ✓ (Task 13), `deriveWinner` ✓ (Task 9), `advance`/`applyAction` ✓.
- **Hors périmètre Plan 1 (planifié plus tard) :** capacités des 26 personnages (Plan 2), effets Cartes Île + Équipage Maudit + Héritage Maudit (Plan 3), vues serveur & anti-triche (Plan 5), bots (Plan 4), client (Plan 6). Ces points du spec sont **délibérément** absents de ce plan.

**Scan des placeholders :** aucun TODO/TBD ; tout le code est fourni.

**Cohérence des types :** `GameState`, `Action`, `ActionRequest`, `GameEvent` définis en Task 7 et étendus explicitement en Task 12/13 ; signatures `createGame`/`advance`/`applyAction`/`enumerateLegalActions`/`deriveWinner`/`applyGoldDelta`/`createRng` cohérentes entre tâches.

**Points d'attention pour l'exécutant :**
- Tasks 11→13 sont **interdépendantes** (phases ↔ voting ↔ actions) : suivre l'ordre, le stub de la Task 11 puis l'implémentation complète Task 12/13. Lancer la suite complète après la Task 13.
- Le suivi des « déclinés » et des marqueurs de Planche doit vivre **dans `GameState`** (champs `_`-préfixés), pas dans un `WeakMap`, à cause du `structuredClone` de `applyAction` (corrigé en Task 13, Step 4).
