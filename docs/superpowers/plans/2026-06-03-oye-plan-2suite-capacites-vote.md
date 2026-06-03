# Oye, oye, oye ! — Plan 2-suite : Capacités couplées au vote

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) ou superpowers:executing-plans. Étapes en checkbox (`- [ ]`).

**Goal:** Implémenter les 3 capacités actives restantes, qui interagissent avec la Phase Planche : **Cache-Sang** (protège → relance le vote si condamné), **Sirène** (envoûte → vote forcé, l'envoûté paie), **Sorcière Vaudou** (ensorcelle → l'ensorcelé ne vote pas + la Sorcière agit à sa place le tour même).

**Architecture:** On étend le moteur `@oye/engine` (Plans 1 & 2 : 95 tests verts). Ces 3 capacités s'ajoutent au cadre `abilities.ts` existant mais touchent aussi `voting.ts` (exclusion des ensorcelés, vote forcé automatique, relance après protection). Nouveaux drapeaux d'état par tour sur `PlayerState` (`cannotVote`, `forcedVoteTarget`, `protected`) réinitialisés dans `startNextRound`, sur le modèle de `asleep`.

**Tech Stack:** TypeScript strict, Vitest, imports ESM `.js`.

**Décisions de règles applicables (validées avec l'auteur) :**
- **Sirène** : c'est **l'envoûté qui paie 1 Pièce d'or** (= le coût normal du vote) ; il est **forcé de voter la cible dictée** par la Sirène ; la Sirène ne paie rien. Si l'envoûté ne peut pas payer (or ≤ coût), le vote forcé **n'a pas lieu** (cohérent avec la règle « il faut > coût pour voter »).
- **Sorcière** : effet **dès la même nuit** (pas de décalage d'un tour). L'ensorcelé **ne peut pas voter** ce tour, et la Sorcière **agit à sa place** immédiatement.
- Capacités **toujours facultatives**.
- Le Gouverneur reste **immunisé à la Planche**.

**Interprétations documentées (à confirmer par l'auteur, mais implémentées de façon déterministe) :**
- **Sorcière « agit à sa place »** : à l'ensorcellement, la Sorcière déclenche **immédiatement** la capacité active de la cible (action enchaînée décidée par la Sorcière, effets attribués à la cible). Pour éviter une double-action, la cible est marquée comme ayant « déjà agi » ce tour (drapeau `asleep`, qui fait sauter son propre appel). Si la cible est un **passif** (ou déjà appelé plus tôt dans le tour), seule l'interdiction de vote s'applique pleinement ; la double-action sur un personnage déjà appelé est un effet de bord assumé du choix « même nuit ».
- **Cache-Sang** : si le condamné de la Planche est le protégé, la protection est **révélée et consommée**, et **un** nouveau vote a lieu ; lors de la relance, le protégé est de nouveau ciblable normalement (protection déjà dépensée). Au plus une relance par Planche.

---

## Conventions (rappel livret)

| Personnage | Ordre Nuit | Effet |
|---|---|---|
| Sorcière Vaudou | 3ᵉ | Ensorcelle une cible : la Sorcière agit à sa place (même nuit) ; l'ensorcelé ne vote pas. Pas 2× de suite. |
| Sirène | 4ᵉ | Envoûte une cible : elle est forcée de voter la cible choisie par la Sirène, et **paie 1 or**. Pas 2× de suite. |
| Cache-Sang | 5ᵉ | Protège une cible la nuit ; si condamnée à la Planche, protection révélée + nouveau vote. Pas 2× de suite. |

Ordre de nuit complet (rappel) : `voleuse, oracle, sorciere, sirene, cache_sang, singe`.

---

## Structure des fichiers

```
packages/engine/src/
├── types.ts        # MODIF : flags cannotVote/forcedVoteTarget/protected, _protectionUsed, ABILITY.controller, 3 actions, events
├── phases.ts       # MODIF : startNextRound reset des nouveaux flags
├── abilities.ts    # MODIF : cases SORCIERE_BEWITCH, SIRENE_CHARM, CACHE_SANG_PROTECT + enumeration
├── voting.ts       # MODIF : exclure cannotVote ; vote force auto ; relance apres protection
└── *.test.ts       # tests par capacite + golden
```

---

## Task 1 : Types — drapeaux de vote, contrôle, actions, events

**Files:** Modify `packages/engine/src/types.ts`

- [ ] **Step 1: Ajouter les flags à `PlayerState`**

Après `asleep?: boolean;`, ajouter :

```typescript
  /** Ne peut pas voter ce tour (ensorcele par la Sorciere). Reset chaque tour. */
  cannotVote?: boolean;
  /** Cible imposee par la Sirene pour le vote force, ou null. Reset chaque tour. */
  forcedVoteTarget?: string | null;
  /** Protege ce tour par le Cache-Sang (id du protecteur), ou null. Reset chaque tour. */
  protectedBy?: string | null;
```

- [ ] **Step 2: Ajouter un marqueur de protection à `GameState`**

Après `cuistotRoll?: number | undefined;`, ajouter :

```typescript
  /** Vrai si une protection du Cache-Sang a deja ete consommee lors de la Planche courante. */
  _protectionUsed?: boolean;
```

- [ ] **Step 3: Étendre la requête `ABILITY` avec un contrôleur optionnel**

Remplacer la variante `ABILITY` de `ActionRequest` par :

```typescript
  | { type: 'ABILITY'; playerId: string; character: CharacterId; controller?: string }  // controller: si la Sorciere agit a la place de playerId
```

- [ ] **Step 4: Ajouter les 3 actions**

Dans le type `Action`, ajouter (dans le bloc des capacités) :

```typescript
  | { type: 'SORCIERE_BEWITCH'; playerId: string; character: CharacterId; targetId: string }
  | { type: 'SIRENE_CHARM'; playerId: string; character: CharacterId; targetId: string; voteTargetId: string }
  | { type: 'CACHE_SANG_PROTECT'; playerId: string; character: CharacterId; targetId: string }
```

- [ ] **Step 5: Ajouter les events**

Dans `GameEvent`, ajouter :

```typescript
  | { type: 'BEWITCHED'; targetId: string; byPlayerId: string }
  | { type: 'CHARMED'; targetId: string; voteTargetId: string; byPlayerId: string }
  | { type: 'PROTECTED'; targetId: string; byPlayerId: string }
  | { type: 'PROTECTION_REVEALED'; targetId: string; byPlayerId: string }
  | { type: 'FORCED_VOTE'; voterId: string; targetId: string }
  | { type: 'REVOTE'; reason: 'PROTECTION' }
```

- [ ] **Step 6: Typecheck partiel**

Run: `npm run typecheck -w @oye/engine`
Expected: erreurs attendues uniquement dans `abilities.ts` (switch des actions de capacité non exhaustif — les 3 nouvelles actions). Pas d'erreur dans `types.ts`.

- [ ] **Step 7: Commit**

```bash
git add packages/engine/src/types.ts
git commit -m "feat(engine): types des capacites couplees au vote (Sorciere/Sirene/Cache-Sang)"
```

---

## Task 2 : Reset des drapeaux de tour

**Files:** Modify `packages/engine/src/phases.ts` ; Test: ajout dans `packages/engine/src/phases.test.ts`

- [ ] **Step 1: Test (échec)**

Ajouter à `phases.test.ts` :

```typescript
describe('reset des drapeaux de vote au changement de tour', () => {
  it('cannotVote / forcedVoteTarget / protectedBy / _protectionUsed sont remis a zero', () => {
    let s = createGame({ seed: 1, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
    // poser des drapeaux a la main
    s.players[0]!.cannotVote = true;
    s.players[1]!.forcedVoteTarget = 'p2';
    s.players[2]!.protectedBy = 'p3';
    s._protectionUsed = true;
    // forcer un passage de tour via advance (tour 1 -> tour 2)
    s = advance(s);
    for (const p of s.players) {
      expect(p.cannotVote ?? false).toBe(false);
      expect(p.forcedVoteTarget ?? null).toBeNull();
      expect(p.protectedBy ?? null).toBeNull();
    }
    expect(s._protectionUsed ?? false).toBe(false);
  });
});
```

- [ ] **Step 2: Lancer (échec)** — `npm test -w @oye/engine`

- [ ] **Step 3: Implémenter** — dans `startNextRound` (`phases.ts`), dans la boucle de reset des joueurs, étendre :

Remplacer `for (const p of s.players) p.asleep = false;` par :

```typescript
  for (const p of s.players) {
    p.asleep = false;
    p.cannotVote = false;
    p.forcedVoteTarget = null;
    p.protectedBy = null;
  }
  s._protectionUsed = false;
```

- [ ] **Step 4: Lancer (succès)** — `npm test -w @oye/engine`
- [ ] **Step 5: Commit** — `git add packages/engine/src/phases.ts packages/engine/src/phases.test.ts && git commit -m "feat(engine): reset des drapeaux de vote au changement de tour"`

---

## Task 3 : Cache-Sang — pose la protection

**Files:** Modify `abilities.ts` ; Test `cache_sang.test.ts`

> Protège une cible vivante (≠ soi, pas 2× de suite). Pose `target.protectedBy = cacheSangId`. Émet `PROTECTED`. L'effet sur le vote est en Task 4. Le Cache-Sang est en 5ᵉ position de nuit (distribué dès 12 joueurs — voir `ACTIVE_PRIORITY`).

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/cache_sang.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

/** Avance jusqu'a la requete ABILITY du personnage voulu, en skippant les autres. 12 joueurs pour inclure cache_sang. */
function gameWith(character: string, seed = 1, n = 12): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 60) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Cache-Sang', () => {
  it('pose une protection sur une cible (protectedBy + event PROTECTED)', () => {
    let s = gameWith('cache_sang');
    if ((s.awaiting as { character?: string })?.character !== 'cache_sang') throw new Error('cache_sang non appele');
    const me = s.awaiting!.playerId;
    const target = s.players.find((p) => p.alive && p.id !== me)!;
    const r = applyAction(s, { type: 'CACHE_SANG_PROTECT', playerId: me, character: 'cache_sang', targetId: target.id });
    s = r.state;
    expect(s.players.find((p) => p.id === target.id)!.protectedBy).toBe(me);
    expect(r.events.some((e) => e.type === 'PROTECTED' && e.targetId === target.id)).toBe(true);
  });
});
```

- [ ] **Step 2: Lancer (échec)** — `npm test -w @oye/engine`
- [ ] **Step 3: Implémenter** — `applyAbility` switch (ajouter avant la fin du switch) :

```typescript
    case 'CACHE_SANG_PROTECT': {
      const target = requireAliveTarget(s, action.targetId);
      if (target.id === action.playerId) throw new Error('Le Cache-Sang ne se protege pas lui-meme');
      if (lastTargetOf(s, 'cache_sang') === target.id) throw new Error('Pas deux fois de suite la meme cible (Cache-Sang)');
      target.protectedBy = action.playerId;
      setLastTarget(s, 'cache_sang', target.id);
      events.push({ type: 'PROTECTED', targetId: target.id, byPlayerId: action.playerId });
      break;
    }
```

`enumerateAbilityActions` switch :

```typescript
    case 'cache_sang':
      for (const t of aliveOthers) {
        if (lastTargetOf(s, 'cache_sang') === t.id) continue;
        actions.push({ type: 'CACHE_SANG_PROTECT', playerId: me, character: 'cache_sang', targetId: t.id });
      }
      break;
```

- [ ] **Step 4: Lancer (succès)** — `npm test -w @oye/engine`
- [ ] **Step 5: Commit** — `"feat(engine): capacite Cache-Sang (pose de protection)"`

---

## Task 4 : Cache-Sang — relance du vote si le protégé est condamné

**Files:** Modify `voting.ts` ; Test `cache_sang_vote.test.ts`

> Dans `resolve`, après détermination du condamné : si c'est un joueur **protégé** et que la protection n'a pas encore été consommée (`!_protectionUsed`), alors : consommer la protection (`_protectionUsed = true`, effacer `protectedBy` du protégé), émettre `PROTECTION_REVEALED` + `REVOTE`, et **relancer** le vote (réinitialiser `vote`, `_declined`, et ré-ouvrir la déclaration). Au plus une relance.

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/cache_sang_vote.test.ts
import { describe, it, expect } from 'vitest';
import { openVote, resolveVoteIfReady } from './voting.js';
import type { GameState, PlayerState } from './types.js';

function P(id: string, over: Partial<PlayerState> = {}): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character: 'flibustier', gold: 5, maxGold: 7, alive: true, ...over };
}
function gs(players: PlayerState[]): GameState {
  return { players, phase: 'PLANCHE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [] };
}

describe('Cache-Sang — relance apres protection', () => {
  it('si le condamne est protege, la protection est revelee et un nouveau vote est ouvert', () => {
    // 3 votants ciblent 'victim' (protege par 'cs')
    const players = [
      P('gov', { character: 'gouverneur' }),
      P('a'), P('b'), P('c'),
      P('victim', { protectedBy: 'cs' }),
      P('cs', { character: 'cache_sang' }),
    ];
    const s = gs(players);
    openVote(s);
    // simuler : a, b, c ont vote victim ; tous ont decide
    s.vote!.voters = ['a', 'b', 'c'];
    s.vote!.ballots = { a: 'victim', b: 'victim', c: 'victim' };
    s._declined = players.filter((p) => !['a', 'b', 'c'].includes(p.id) && p.character !== 'gouverneur').map((p) => p.id);
    s.awaiting = null;
    const done = resolveVoteIfReady(s);
    // victim protege -> pas finalise, protection revelee, nouveau vote ouvert
    expect(s.players.find((p) => p.id === 'victim')!.alive).toBe(true);
    expect(s._protectionUsed).toBe(true);
    expect(s.players.find((p) => p.id === 'victim')!.protectedBy ?? null).toBeNull();
    expect(s.log.some((e) => e.type === 'PROTECTION_REVEALED')).toBe(true);
    expect(s.log.some((e) => e.type === 'REVOTE')).toBe(true);
    // un nouveau vote est ouvert (awaiting VOTE_DECLARE ou done=false)
    expect(done).toBe(false);
  });

  it('lors de la relance, le protege peut etre condamne (protection deja consommee)', () => {
    const players = [
      P('gov', { character: 'gouverneur' }),
      P('a'), P('b'),
      P('victim', { protectedBy: 'cs' }),
      P('cs', { character: 'cache_sang' }),
    ];
    const s = gs(players);
    openVote(s);
    s.vote!.voters = ['a', 'b']; s.vote!.ballots = { a: 'victim', b: 'victim' };
    s._declined = ['cs']; s.awaiting = null;
    resolveVoteIfReady(s); // 1er passage : protection revelee, relance
    expect(s._protectionUsed).toBe(true);
    // 2e vote : a et b revotent victim
    s.vote!.voters = ['a', 'b']; s.vote!.ballots = { a: 'victim', b: 'victim' };
    s._declined = ['cs']; s.awaiting = null;
    const done = resolveVoteIfReady(s);
    expect(done).toBe(true);
    expect(s.players.find((p) => p.id === 'victim')!.alive).toBe(false);
  });
});
```

- [ ] **Step 2: Lancer (échec)** — `npm test -w @oye/engine`

- [ ] **Step 3: Implémenter** — dans `voting.ts`, modifier `resolve`. Après avoir déterminé `leaders` et le condamné unique (la branche `leaders.length === 1`) ET dans la branche tiebreak RNG, **avant d'éliminer**, intercaler la vérification de protection. Le plus simple : extraire l'élimination finale dans une fonction `condemn(s, targetId)` qui gère la protection.

Remplacer la branche `if (leaders.length === 1) { eliminateInto(s, leaders[0]!); s._planche_done = true; return; }` par :

```typescript
  if (leaders.length === 1) {
    condemn(s, leaders[0]!);
    return;
  }
```

Remplacer la fin de la branche RNG `const rng = ...; eliminateInto(s, leaders[rng.int(leaders.length)]!); s._planche_done = true;` par :

```typescript
  const rng = createRng(roundSeed(s.rngSeed, s.round, TIEBREAK_SALT));
  condemn(s, leaders[rng.int(leaders.length)]!);
```

Ajouter la fonction `condemn` :

```typescript
/**
 * Condamne le joueur le plus vote. Si la cible est protegee par le Cache-Sang
 * (et protection non encore consommee), revele la protection et RELANCE le vote
 * au lieu d'eliminer. Sinon, elimine et finalise la Planche.
 */
function condemn(s: GameState, targetId: string): void {
  const target = s.players.find((p) => p.id === targetId)!;
  if (target.protectedBy && !s._protectionUsed) {
    const protector = target.protectedBy;
    s._protectionUsed = true;
    target.protectedBy = null;
    s.log.push({ type: 'PROTECTION_REVEALED', targetId, byPlayerId: protector });
    s.log.push({ type: 'REVOTE', reason: 'PROTECTION' });
    // Relancer un vote neuf (la protection est depensee : le protege redevient ciblable).
    s.vote = { voters: [], ballots: {}, cost: s.vote?.cost ?? 1 };
    s._declined = [];
    promptNext(s);
    return;
  }
  eliminateInto(s, targetId);
  s._planche_done = true;
}
```

> Note : `resolveVoteIfReady` appelle déjà `resolve` puis renvoie `false` si `s.awaiting` est posé (cas relance : `promptNext` pose une attente ou laisse null). Vérifie que si la relance ne pose pas d'attente (cas limite : plus aucun votant éligible), `resolveVoteIfReady` ne boucle pas indéfiniment : si après relance `allDecided(s)` est vrai et `!_planche_done`, `resolve` sera rappelé au prochain `advance` et, la protection étant consommée, condamnera réellement.

- [ ] **Step 4: Lancer (succès)** — `npm test -w @oye/engine`
- [ ] **Step 5: Commit** — `"feat(engine): Cache-Sang relance le vote si le protege est condamne"`

---

## Task 5 : Sirène — envoûte (vote forcé, l'envoûté paie)

**Files:** Modify `abilities.ts` ; Test `sirene.test.ts`

> Envoûte une cible vivante T (≠ soi, pas 2× de suite) et impose la cible de vote V. Contraintes : V doit être une **cible de vote légale pour T** (vivant, ≠ Gouverneur, ≠ T) — réutiliser `isVotableTarget(s, T, V)`. Pose `T.forcedVoteTarget = V`. Émet `CHARMED`. Le paiement et le vote forcé sont gérés en Task 6. La Sirène est 4ᵉ de nuit (distribuée dès 6 joueurs — `ACTIVE_PRIORITY` position 6, donc dès 6 joueurs ; utiliser 7 dans les tests).

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/sirene.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1, n = 7): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 60) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}

describe('Sirene', () => {
  it('envoute une cible avec une cible de vote imposee (forcedVoteTarget + CHARMED)', () => {
    let s = gameWith('sirene');
    if ((s.awaiting as { character?: string })?.character !== 'sirene') throw new Error('sirene non appelee');
    const me = s.awaiting!.playerId;
    const victim = s.players.find((p) => p.alive && p.id !== me && p.character !== 'gouverneur')!;
    const voteTarget = s.players.find((p) => p.alive && p.id !== me && p.id !== victim.id && p.character !== 'gouverneur')!;
    const r = applyAction(s, { type: 'SIRENE_CHARM', playerId: me, character: 'sirene', targetId: victim.id, voteTargetId: voteTarget.id });
    s = r.state;
    expect(s.players.find((p) => p.id === victim.id)!.forcedVoteTarget).toBe(voteTarget.id);
    expect(r.events.some((e) => e.type === 'CHARMED' && e.targetId === victim.id)).toBe(true);
  });

  it('refuse une cible de vote illegale (le Gouverneur)', () => {
    let s = gameWith('sirene', 2);
    if ((s.awaiting as { character?: string })?.character !== 'sirene') throw new Error('sirene non appelee');
    const me = s.awaiting!.playerId;
    const victim = s.players.find((p) => p.alive && p.id !== me && p.character !== 'gouverneur')!;
    const gov = s.players.find((p) => p.character === 'gouverneur')!;
    expect(() => applyAction(s, { type: 'SIRENE_CHARM', playerId: me, character: 'sirene', targetId: victim.id, voteTargetId: gov.id })).toThrow();
  });
});
```

- [ ] **Step 2: Lancer (échec)** — `npm test -w @oye/engine`
- [ ] **Step 3: Implémenter** — `abilities.ts`, import : `import { isVotableTarget } from './voting.js';`

`applyAbility` switch :

```typescript
    case 'SIRENE_CHARM': {
      const target = requireAliveTarget(s, action.targetId);
      if (target.id === action.playerId) throw new Error('La Sirene ne s envoute pas elle-meme');
      if (lastTargetOf(s, 'sirene') === target.id) throw new Error('Pas deux fois de suite la meme cible (Sirene)');
      if (!isVotableTarget(s, target.id, action.voteTargetId)) throw new Error('Cible de vote imposee invalide');
      target.forcedVoteTarget = action.voteTargetId;
      setLastTarget(s, 'sirene', target.id);
      events.push({ type: 'CHARMED', targetId: target.id, voteTargetId: action.voteTargetId, byPlayerId: action.playerId });
      break;
    }
```

`enumerateAbilityActions` switch (option canonique : envoûter le 1er autre votable, lui imposer la 1ère cible votable distincte) :

```typescript
    case 'sirene': {
      const victims = aliveOthers.filter((t) => t.character !== 'gouverneur' && lastTargetOf(s, 'sirene') !== t.id);
      for (const victim of victims) {
        const voteTargets = s.players.filter((p) => isVotableTarget(s, victim.id, p.id));
        const v = voteTargets[0];
        if (v) actions.push({ type: 'SIRENE_CHARM', playerId: me, character: 'sirene', targetId: victim.id, voteTargetId: v.id });
      }
      break;
    }
```

- [ ] **Step 4: Lancer (succès)** — `npm test -w @oye/engine`
- [ ] **Step 5: Commit** — `"feat(engine): capacite Sirene (envoutement, cible de vote imposee)"`

---

## Task 6 : Vote — exclure les ensorcelés et appliquer les votes forcés

**Files:** Modify `voting.ts` ; Test `vote_interactions.test.ts`

> Deux changements dans `voting.ts` :
> 1. **`cannotVote`** : un joueur ensorcelé (Sorcière) ne fait pas partie des votants éligibles.
> 2. **Vote forcé (Sirène)** : quand on s'apprête à solliciter un votant qui a `forcedVoteTarget`, on **résout automatiquement** son vote sans le prompter : il paie le coût (s'il peut, c.-à-d. or > coût) et son ballot = `forcedVoteTarget` ; s'il ne peut pas payer, il est marqué comme décliné (vote forcé sans effet). Émettre `FORCED_VOTE`.

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/vote_interactions.test.ts
import { describe, it, expect } from 'vitest';
import { openVote } from './voting.js';
import { applyAction } from './actions.js';
import { advance } from './phases.js';
import { createGame } from './setup.js';
import type { GameState, PlayerState } from './types.js';

function P(id: string, over: Partial<PlayerState> = {}): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character: 'flibustier', gold: 5, maxGold: 7, alive: true, ...over };
}
function gs(players: PlayerState[]): GameState {
  return { players, phase: 'PLANCHE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [] };
}

describe('interactions de vote', () => {
  it('un joueur cannotVote n est jamais sollicite pour voter', () => {
    const players = [P('gov', { character: 'gouverneur' }), P('a', { cannotVote: true }), P('b'), P('c')];
    const s = gs(players);
    openVote(s);
    // parcourir les sollicitations : 'a' ne doit jamais apparaitre
    let guard = 0;
    while (s.awaiting?.type === 'VOTE_DECLARE' && guard++ < 20) {
      expect(s.awaiting.playerId).not.toBe('a');
      const r = applyAction(s, { type: 'VOTE_DECLARE', playerId: s.awaiting.playerId, willVote: false });
      Object.assign(s, r.state);
    }
    expect(true).toBe(true);
  });

  it('un votant avec forcedVoteTarget vote automatiquement la cible imposee et paie', () => {
    const players = [P('gov', { character: 'gouverneur' }), P('a', { forcedVoteTarget: 'b', gold: 5 }), P('b'), P('c')];
    const s = gs(players);
    openVote(s);
    // 'a' ne doit PAS etre sollicite (vote auto) ; son ballot doit etre 'b' et son or = 4
    let guard = 0;
    while (s.awaiting?.type === 'VOTE_DECLARE' && guard++ < 20) {
      expect(s.awaiting.playerId).not.toBe('a');
      const r = applyAction(s, { type: 'VOTE_DECLARE', playerId: s.awaiting.playerId, willVote: false });
      Object.assign(s, r.state);
    }
    expect(s.vote!.ballots['a']).toBe('b');
    expect(s.players.find((p) => p.id === 'a')!.gold).toBe(4);
    expect(s.log.some((e) => e.type === 'FORCED_VOTE' && e.voterId === 'a')).toBe(true);
  });
});
```

> Note : `Object.assign(s, r.state)` est utilisé pour réinjecter l'état muté dans la boucle de test (puisque `applyAction` est immuable). Acceptable pour un test.

- [ ] **Step 2: Lancer (échec)** — `npm test -w @oye/engine`

- [ ] **Step 3: Implémenter** — `voting.ts` :

a) `eligibleVoters` exclut `cannotVote` :

```typescript
function eligibleVoters(s: GameState): PlayerState[] {
  return s.players.filter((p) => p.alive && p.character !== 'gouverneur' && !p.cannotVote);
}
```

b) Vote forcé : modifier `promptNext` pour résoudre automatiquement un votant forcé avant de le solliciter. Remplacer `promptNext` par :

```typescript
/** Pose l'attente sur le prochain votant ; resout d'abord automatiquement tout votant forcé (Sirene). */
function promptNext(s: GameState): void {
  // Resoudre en boucle les votants forces tant qu'il y en a en tete de file.
  for (;;) {
    const next = nextVoter(s);
    if (!next) { s.awaiting = null; return; }
    if (next.forcedVoteTarget) {
      resolveForcedVote(s, next);
      continue; // passer au votant suivant
    }
    s.awaiting = { type: 'VOTE_DECLARE', playerId: next.id };
    return;
  }
}

/** Resout le vote force d'un envoute (Sirene) : il paie s'il le peut, sinon il decline. */
function resolveForcedVote(s: GameState, voter: PlayerState): void {
  const vote = s.vote!;
  const target = voter.forcedVoteTarget!;
  // Cible toujours valide ? (peut etre morte entre-temps) sinon : decline.
  if (voter.gold > vote.cost && isVotableTarget(s, voter.id, target)) {
    const events: GameEvent[] = [];
    applyGoldDelta(voter, -vote.cost, events);
    s.log.push(...events);
    vote.voters.push(voter.id);
    vote.ballots[voter.id] = target;
    s.log.push({ type: 'FORCED_VOTE', voterId: voter.id, targetId: target });
  } else {
    addDeclined(s, voter.id);
  }
}
```

> Note : `resolveForcedVote` est appelé depuis `promptNext`, lui-même appelé par `openVote`, `declareVote`, `castVote`. Un votant forcé n'est donc jamais sollicité interactivement. Veille à ce que `isVotableTarget` soit importé dans `voting.ts` (il y est défini — pas d'import nécessaire) et `applyGoldDelta`/`GameEvent` déjà importés.

- [ ] **Step 4: Lancer (succès)** — `npm test -w @oye/engine`
- [ ] **Step 5: Commit** — `"feat(engine): vote — exclure ensorceles + appliquer votes forces (Sirene)"`

---

## Task 7 : Sorcière Vaudou — ensorcelle (ne vote pas + agit à sa place)

**Files:** Modify `abilities.ts` ; Test `sorciere.test.ts`

> Ensorcelle une cible vivante T (≠ soi, pas 2× de suite). Effets immédiats (même nuit) :
> 1. `T.cannotVote = true` (ne votera pas ce tour).
> 2. `T.asleep = true` (son propre appel sera sauté → évite la double-action).
> 3. Émet `BEWITCHED`.
> 4. **Si T est un personnage actif** (présent dans l'ordre Jour ou Nuit), la Sorcière agit à sa place : on pose une **requête ABILITY enchaînée** `{ type:'ABILITY', playerId: T.id, character: T.character, controller: sorciereId }` et on **ne clôt pas** l'appel de la Sorcière (pas de `finishAbilityCall`). L'action enchaînée (décidée par la Sorcière, effets attribués à T) clôturera l'appel via son propre `finishAbilityCall`.
> 5. **Si T est un passif**, seuls 1–3 s'appliquent ; on clôt normalement l'appel de la Sorcière.

- [ ] **Step 1: Test (échec)**

```typescript
// packages/engine/src/sorciere.test.ts
import { describe, it, expect } from 'vitest';
import { createGame } from './setup.js';
import { advance } from './phases.js';
import { applyAction } from './actions.js';
import { DAY_CALL_ORDER, NIGHT_CALL_ORDER } from '@oye/content';
import type { GameState } from './types.js';

function gameWith(character: string, seed = 1, n = 10): GameState {
  let s = createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
  s = advance(s);
  let guard = 0;
  while (s.awaiting?.type === 'ABILITY' && (s.awaiting as { character: string }).character !== character && guard++ < 60) {
    const a = s.awaiting; s = applyAction(s, { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character }).state;
  }
  return s;
}
const isActive = (c: string) => DAY_CALL_ORDER.includes(c as never) || NIGHT_CALL_ORDER.includes(c as never);

describe('Sorciere Vaudou', () => {
  it('ensorcelle : cannotVote + asleep + BEWITCHED', () => {
    let s = gameWith('sorciere');
    if ((s.awaiting as { character?: string })?.character !== 'sorciere') throw new Error('sorciere non appelee');
    const me = s.awaiting!.playerId;
    // choisir une cible PASSIVE pour eviter la chaine (test simple)
    const passiveTarget = s.players.find((p) => p.alive && p.id !== me && !isActive(p.character));
    const target = passiveTarget ?? s.players.find((p) => p.alive && p.id !== me)!;
    const r = applyAction(s, { type: 'SORCIERE_BEWITCH', playerId: me, character: 'sorciere', targetId: target.id });
    s = r.state;
    const t = s.players.find((p) => p.id === target.id)!;
    expect(t.cannotVote).toBe(true);
    expect(t.asleep).toBe(true);
    expect(r.events.some((e) => e.type === 'BEWITCHED' && e.targetId === target.id)).toBe(true);
  });

  it('si la cible est active, une requete ABILITY enchainee est posee (controller = sorciere)', () => {
    let s = gameWith('sorciere', 3);
    if ((s.awaiting as { character?: string })?.character !== 'sorciere') throw new Error('sorciere non appelee');
    const me = s.awaiting!.playerId;
    const activeTarget = s.players.find((p) => p.alive && p.id !== me && isActive(p.character) && p.character !== 'gouverneur');
    if (!activeTarget) return; // pas de cible active dispo dans cette distribution
    s = applyAction(s, { type: 'SORCIERE_BEWITCH', playerId: me, character: 'sorciere', targetId: activeTarget.id }).state;
    expect(s.awaiting?.type).toBe('ABILITY');
    const req = s.awaiting as { playerId: string; character: string; controller?: string };
    expect(req.playerId).toBe(activeTarget.id);
    expect(req.character).toBe(activeTarget.character);
    expect(req.controller).toBe(me);
  });
});
```

- [ ] **Step 2: Lancer (échec)** — `npm test -w @oye/engine`

- [ ] **Step 3: Implémenter** — `abilities.ts`. Import des ordres : `import { DAY_CALL_ORDER, NIGHT_CALL_ORDER } from '@oye/content';`

Ajouter un helper local :

```typescript
function isActiveCharacter(c: string): boolean {
  return (DAY_CALL_ORDER as readonly string[]).includes(c) || (NIGHT_CALL_ORDER as readonly string[]).includes(c);
}
```

Dans `applyAbility`, le cas Sorcière nécessite un traitement spécial de clôture. Ajouter le `case` AVANT le `finishAbilityCall(s)` final, et **retourner tôt** s'il pose une chaîne :

```typescript
    case 'SORCIERE_BEWITCH': {
      const target = requireAliveTarget(s, action.targetId);
      if (target.id === action.playerId) throw new Error('La Sorciere ne s ensorcelle pas elle-meme');
      if (lastTargetOf(s, 'sorciere') === target.id) throw new Error('Pas deux fois de suite la meme cible (Sorciere)');
      target.cannotVote = true;
      target.asleep = true;
      setLastTarget(s, 'sorciere', target.id);
      events.push({ type: 'BEWITCHED', targetId: target.id, byPlayerId: action.playerId });
      if (isActiveCharacter(target.character)) {
        // La Sorciere agit a la place de la cible : requete enchainee, sans clore l'appel.
        s.awaiting = { type: 'ABILITY', playerId: target.id, character: target.character, controller: action.playerId };
        return events; // PAS de finishAbilityCall : la chaine cloturera
      }
      break;
    }
```

> ⚠️ Structure : actuellement `applyAbility` fait `switch (...) { ... } finishAbilityCall(s); return events;`. Le `return events;` à l'intérieur du case Sorcière court-circuite le `finishAbilityCall` final pour le cas chaîné. Vérifie que tous les autres cas tombent bien dans le `finishAbilityCall(s)` terminal. (Le `ABILITY_SKIP` et les autres capacités gardent le comportement normal.)

`enumerateAbilityActions` switch :

```typescript
    case 'sorciere':
      for (const t of aliveOthers) {
        if (lastTargetOf(s, 'sorciere') === t.id) continue;
        actions.push({ type: 'SORCIERE_BEWITCH', playerId: me, character: 'sorciere', targetId: t.id });
      }
      break;
```

> Note sur l'action enchaînée : quand `awaiting = { ABILITY, playerId: T, character: Tchar, controller }`, `enumerateAbilityActions` énumère les actions de la capacité de T avec T comme acteur (`me = req.playerId = T`), ce qui donne des effets corrects (auto-références = T). `controller` est une métadonnée (pour le serveur/bots, Plan 5) ignorée par la logique d'effet. L'action enchaînée, une fois appliquée, appelle `finishAbilityCall` qui incrémente `_callIndex` (position de la Sorcière) → l'appel de la Sorcière est clôturé, et `T.asleep` fait sauter le propre appel de T s'il vient plus tard.

- [ ] **Step 4: Lancer (succès)** — `npm test -w @oye/engine`

- [ ] **Step 5: Test d'intégration de la chaîne (bout en bout)**

Ajouter à `sorciere.test.ts` :

```typescript
  it('l action enchainee de la cible active s applique puis le tour reprend', () => {
    let s = gameWith('sorciere', 3);
    if ((s.awaiting as { character?: string })?.character !== 'sorciere') throw new Error('sorciere non appelee');
    const me = s.awaiting!.playerId;
    const activeTarget = s.players.find((p) => p.alive && p.id !== me && isActive(p.character) && p.character !== 'gouverneur');
    if (!activeTarget) return;
    s = applyAction(s, { type: 'SORCIERE_BEWITCH', playerId: me, character: 'sorciere', targetId: activeTarget.id }).state;
    // Resoudre la requete enchainee par un skip de la capacite controlee
    const req = s.awaiting as { playerId: string; character: string };
    s = applyAction(s, { type: 'ABILITY_SKIP', playerId: req.playerId, character: req.character as never }).state;
    // Le jeu doit avoir progresse (la Sorciere et la cible ne sont plus a rejouer ce tour)
    expect(s.awaiting === null || s.awaiting.type === 'ABILITY' || s.awaiting.type === 'VOTE_DECLARE').toBe(true);
    // la cible reste asleep (n'agira pas a son propre tour) et cannotVote
    expect(s.players.find((p) => p.id === activeTarget.id)!.asleep).toBe(true);
  });
```

Run: `npm test -w @oye/engine` → PASS.

- [ ] **Step 6: Commit** — `"feat(engine): capacite Sorciere Vaudou (ensorcelle : ne vote pas + agit a sa place)"`

---

## Task 8 : Golden complet + vérification & doc

**Files:** Test `game-full.golden.test.ts` ; Modify `packages/engine/README.md`

> Une grande partie (12 joueurs, pour inclure toutes les capacités dont Cuistot/Cache-Sang) pilotée par une stratégie déterministe qui utilise toutes les capacités disponibles (skip par défaut, mais accepte les requêtes enchaînées et les votes), et doit **terminer** sans violer les invariants ni boucler.

- [ ] **Step 1: Écrire le test**

```typescript
// packages/engine/src/game-full.golden.test.ts
import { describe, it, expect } from 'vitest';
import { createGame, advance, applyAction, enumerateLegalActions } from './index.js';
import type { GameState, Action } from './index.js';

describe('golden complet — 12 joueurs, toutes capacites', () => {
  it('une partie pilotee (skip capacites, vote les ennemis) termine sans violer les invariants', () => {
    let s: GameState = createGame({ seed: 2026, players: Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, name: `J${i}` })) });
    s = advance(s);
    let guard = 0;
    while (s.phase !== 'TERMINE' && guard++ < 30000) {
      if (!s.awaiting) { s = advance(s); continue; }
      const a = s.awaiting;
      let choice: Action;
      if (a.type === 'ABILITY') {
        // skip systematique (y compris les requetes enchainees de la Sorciere)
        choice = { type: 'ABILITY_SKIP', playerId: a.playerId, character: a.character };
      } else if (a.type === 'VOTE_DECLARE') {
        const enemy = s.players.find((p) => p.alive && (p.faction === 'PIRATE' || p.faction === 'ECUME'));
        choice = { type: 'VOTE_DECLARE', playerId: a.playerId, willVote: enemy !== undefined };
      } else {
        const legal = enumerateLegalActions(s, a.playerId);
        // pour VOTE_TARGET : viser un ennemi des Nobles si possible
        const enemy = s.players.find((p) => p.alive && (p.faction === 'PIRATE' || p.faction === 'ECUME'));
        const wanted = legal.find((x) => x.type === 'VOTE_TARGET' && x.targetId === enemy?.id);
        choice = wanted ?? legal[0]!;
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

- [ ] **Step 2: Lancer** — `npm test -w @oye/engine`. Si la partie boucle (guard atteint), déboguer (un vote forcé/relance/chaîne mal géré peut empêcher la convergence). Comprendre la cause avant de patcher.

- [ ] **Step 3: Suite complète** — `npm test` (racine) + `npm run typecheck` (racine) : tout vert/propre.

- [ ] **Step 4: Mettre à jour `packages/engine/README.md`** : « Plan 2-suite : Sorcière, Sirène, Cache-Sang implémentées → **les 12 capacités actives sont complètes**. Restent (Plan 3) : passifs, Cartes Île, Équipage Maudit, Héritage Maudit. »

- [ ] **Step 5: Commit** — `git add packages/engine/src/game-full.golden.test.ts packages/engine/README.md && git commit -m "test(engine): golden complet 12 joueurs + doc (12/12 capacites actives)"`

---

## Auto-revue (auteur du plan)

**Couverture :** Cache-Sang (Task 3 pose + Task 4 relance), Sirène (Task 5 envoûtement + Task 6 vote forcé), Sorcière (Task 7 ensorcellement + chaîne, s'appuie sur l'exclusion `cannotVote` de Task 6), reset des flags (Task 2), golden complet (Task 8). À l'issue : **12/12 capacités actives**.

**Placeholders :** aucun (code et tests fournis).

**Cohérence des types :** nouveaux flags `cannotVote`/`forcedVoteTarget`/`protectedBy` sur `PlayerState`, `_protectionUsed` sur `GameState`, `controller?` sur la requête ABILITY ; tous réinitialisés dans `startNextRound` (sauf semantique voulue). `condemn` centralise l'élimination de Planche (protection-aware). `promptNext` résout les votes forcés avant toute sollicitation et saute les `cannotVote`.

**Points d'attention pour l'exécutant :**
- **Ordre des tâches** : Task 6 (exclusion `cannotVote` + votes forcés) doit précéder ou accompagner Task 7 (Sorcière pose `cannotVote`) — respecter l'ordre.
- **Chaîne Sorcière** : le cas `SORCIERE_BEWITCH` sur cible active fait `return events;` AVANT le `finishAbilityCall` terminal — vérifier que la structure du `switch`/retour de `applyAbility` le permet sans clôturer prématurément.
- **`condemn` et relance** : après une relance de vote (protection), s'assurer que `resolveVoteIfReady`/`advance` ne boucle pas et finit par condamner (protection consommée). Le golden complet (Task 8) doit converger — c'est le filet de sécurité.
- **Effectifs de test** : Cache-Sang/Cuistot nécessitent 12 joueurs ; Sirène 7 ; Sorcière 10 (selon `ACTIVE_PRIORITY`). Utiliser les effectifs indiqués pour que le porteur existe (sinon `throw` explicite dans les helpers).
- **Interprétations à confirmer** (non bloquantes) : double-action possible de la Sorcière sur une cible déjà appelée ; relance unique du Cache-Sang. Signalées, pas à « corriger » sans l'auteur.
