# Refonte narration — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unifier les écrans de narration plein écran autour d'une grammaire visuelle unique portée par les icônes et la couleur, en supprimant la verbosité textuelle.

**Architecture:** `narrate.ts` (pur, testé) traduit chaque événement en un `NarrationDescriptor` { archetype, family, icon, label, subline?, amount?, ids }. `NarrationLayer.tsx` rend 6 archétypes (`solo`/`death`/`sourceTarget` → portrait + médaillon ; `exchange` → 2 cartes + glyphe ; `group` → panneau « grand livre » ; `announce` → bannière phase/île) via 2 nouveaux composants `EffectMedallion` et `SourceChip`. Couleur = bon/mauvais (5 familles), icône = quoi, label = 1-2 mots, sous-ligne seulement si info de jeu. Animations légères (fade/pop Moti, sans bounce).

**Tech Stack:** Expo SDK 54, React Native 0.81, TypeScript strict, Reanimated 4, Moti, expo-image, @expo/vector-icons (MaterialCommunityIcons), vitest (tests purs).

**Spec de référence:** `docs/superpowers/specs/2026-06-07-narration-redesign-design.md`

---

## Structure des fichiers

| Fichier | Rôle | Action |
|---------|------|--------|
| `app/src/theme.ts` | Jetons de couleur | + `COLORS.protect`, `COLORS.manip` |
| `app/src/anim/narrate.ts` | Event → descripteur (pur) | Réécriture : nouveaux types + `toStep`/`buildSteps`/`actorOf`/`familyColor` |
| `app/src/anim/narrate.test.ts` | Tests purs du mapping | Création |
| `app/src/anim/EffectMedallion.tsx` | Médaillon laiton + anneau coloré + icône + ±or | Création |
| `app/src/anim/SourceChip.tsx` | Pilule « source » (avatar + icône + nom) | Création |
| `app/src/anim/NarrationLayer.tsx` | Rendu des 6 archétypes | Réécriture |
| `app/src/anim/useNarration.ts` | File/cadence (lit `actorOf` + phase) | Mise à jour ciblée |

**Note d'ordre / compilation :** la Task 2 change la forme du descripteur ; `NarrationLayer.tsx` et `useNarration.ts` lisent encore l'ancienne forme `.visual` tant qu'ils ne sont pas réécrits. Donc **`cd app && npx tsc --noEmit` est attendu ROUGE** après la Task 2 et le reste jusqu'à la fin de la **Task 6**, qui le repasse VERT. En revanche le test pur `narrate.test.ts` (vitest) est VERT dès la Task 2. Les Tasks 3 et 4 (fichiers neufs, non importés) n'aggravent pas l'état tsc.

---

## Task 1 : Jetons de couleur des familles

**Files:**
- Modify: `app/src/theme.ts` (bloc `COLORS`, après `loss`)

- [ ] **Step 1 : Ajouter les deux couleurs de famille manquantes**

Dans `app/src/theme.ts`, dans l'objet `COLORS`, juste après la ligne `loss: '#e0746a',`, ajouter :

```ts
  // Familles de narration (la couleur dit bon/mauvais d'un coup d'œil)
  protect: '#5b8db8', // bleu — bouclier, absorption
  manip: '#a974d6',   // violet — sommeil, sortilège, charme, vision, spectres
```

(`gain` = vert utilisera `COLORS.success` existant `#3fbf7f` ; `loss` = `COLORS.dangerBright` ; `mech` = `COLORS.goldBright`.)

- [ ] **Step 2 : Vérifier la compilation du thème**

Run: `cd /Users/maxence/sites/oy3/app && npx tsc --noEmit 2>&1 | grep -c "theme.ts"`
Expected: `0` (aucune erreur dans theme.ts ; des erreurs ailleurs sont normales si la Task 2 a déjà tourné — on les ignore ici).

- [ ] **Step 3 : Commit**

```bash
cd /Users/maxence/sites/oy3
git add app/src/theme.ts
git commit -m "feat(narration): couleurs de famille protect/manip"
```

---

## Task 2 : narrate.ts — descripteur unifié (TDD, pur)

**Files:**
- Modify: `app/src/anim/narrate.ts` (réécriture complète)
- Test: `app/src/anim/narrate.test.ts` (création)

- [ ] **Step 1 : Écrire les tests qui échouent**

Créer `app/src/anim/narrate.test.ts` :

```ts
import { describe, it, expect } from 'vitest';
import type { PlayerView, PublicEvent, PublicPlayer } from '@oye/server';
import { COLORS } from '../theme';
import { toStep, buildSteps, actorOf, familyColor } from './narrate';

function player(id: string, name: string): PublicPlayer {
  return { id, name, isBot: false, seatIndex: 0, gold: 5, maxGold: 10, alive: true, character: 'flibustier', faction: null } as PublicPlayer;
}
function view(o: Partial<PlayerView> = {}): PlayerView {
  return {
    me: 'p1', phase: 'NUIT', round: 2, currentIsland: 'caverne_doree', captainId: 'p1',
    activeId: null, myFaction: 'PIRATE', myCharacter: 'flibustier', myInheritedCharacters: [],
    players: [player('p1', 'Alice'), player('p2', 'Bob'), player('p3', 'Carol')],
    vote: { cost: 1, voters: [], ballots: {} }, winner: null, awaiting: null, legalActions: [], log: [],
    ...o,
  } as PlayerView;
}
function ev(o: Record<string, unknown>): PublicEvent { return o as unknown as PublicEvent; }

describe('toStep — archétypes', () => {
  it('GOLD_CHANGED avec acteur → sourceTarget rouge', () => {
    const s = toStep(ev({ type: 'GOLD_CHANGED', playerId: 'p2', delta: -2, gold: 3, byPlayerId: 'p1' }), view())!;
    expect(s.archetype).toBe('sourceTarget');
    expect(s.family).toBe('loss');
    expect(s.sourceId).toBe('p1');
    expect(s.heroId).toBe('p2');
    expect(s.amount).toBe(-2);
  });
  it('GOLD_CHANGED sans acteur → solo vert', () => {
    const s = toStep(ev({ type: 'GOLD_CHANGED', playerId: 'p2', delta: 3, gold: 8 }), view())!;
    expect(s.archetype).toBe('solo');
    expect(s.family).toBe('gain');
    expect(s.sourceId).toBeNull();
  });
  it('PLAYER_DIED → death + cause en sous-ligne', () => {
    const s = toStep(ev({ type: 'PLAYER_DIED', playerId: 'p2', cause: 'PLANCHE' }), view())!;
    expect(s.archetype).toBe('death');
    expect(s.icon).toBe('skull-crossbones');
    expect(s.subline).toContain('Planche');
  });
  it('CHARMED → manip + sous-ligne nomme la cible secondaire', () => {
    const s = toStep(ev({ type: 'CHARMED', targetId: 'p2', voteTargetId: 'p3', byPlayerId: 'p1' }), view())!;
    expect(s.archetype).toBe('sourceTarget');
    expect(s.family).toBe('manip');
    expect(s.subline).toContain('Carol');
  });
  it('VOTE_RESOLVED → group vote, éliminé mis en avant', () => {
    const s = toStep(ev({ type: 'VOTE_RESOLVED', tally: [{ targetId: 'p2', votes: 3 }, { targetId: 'p3', votes: 1 }], eliminatedId: 'p2', tie: false }), view())!;
    expect(s.archetype).toBe('group');
    expect(s.groupMode).toBe('vote');
    expect(s.rows).toHaveLength(2);
    expect(s.rows!.find((r) => r.id === 'p2')!.emphasis).toBe(true);
  });
  it('PHASE_ENTERED → announce + phase + auto', () => {
    const s = toStep(ev({ type: 'PHASE_ENTERED', phase: 'NUIT', round: 2 }), view())!;
    expect(s.archetype).toBe('announce');
    expect(s.phase).toBe('NUIT');
    expect(s.auto).toBe(true);
  });
  it('GAME_OVER → non narré (null)', () => {
    expect(toStep(ev({ type: 'GAME_OVER', winner: 'PIRATE' }), view())).toBeNull();
  });
});

describe('buildSteps — coalescing massGold', () => {
  it('≥2 GOLD_CHANGED sans acteur → un seul group gold', () => {
    const steps = buildSteps([
      ev({ type: 'GOLD_CHANGED', playerId: 'p1', delta: -1, gold: 4 }),
      ev({ type: 'GOLD_CHANGED', playerId: 'p2', delta: -1, gold: 4 }),
      ev({ type: 'GOLD_CHANGED', playerId: 'p3', delta: -1, gold: 4 }),
    ], view());
    expect(steps).toHaveLength(1);
    expect(steps[0]!.archetype).toBe('group');
    expect(steps[0]!.groupMode).toBe('gold');
    expect(steps[0]!.rows).toHaveLength(3);
  });
});

describe('actorOf', () => {
  it('sourceTarget → la source', () => {
    expect(actorOf({ archetype: 'sourceTarget', family: 'loss', icon: 'cash', label: '', sourceId: 'p1', heroId: 'p2', auto: false })).toBe('p1');
  });
  it('group → null', () => {
    expect(actorOf({ archetype: 'group', family: 'loss', icon: 'sword-cross', label: '', auto: false })).toBeNull();
  });
});

describe('familyColor', () => {
  it('mappe les 5 familles', () => {
    expect(familyColor('gain')).toBe(COLORS.success);
    expect(familyColor('loss')).toBe(COLORS.dangerBright);
    expect(familyColor('protect')).toBe(COLORS.protect);
    expect(familyColor('manip')).toBe(COLORS.manip);
    expect(familyColor('mech')).toBe(COLORS.goldBright);
  });
});
```

- [ ] **Step 2 : Lancer les tests pour vérifier l'échec**

Run: `cd /Users/maxence/sites/oy3 && npx vitest run app/src/anim/narrate.test.ts`
Expected: FAIL — `toStep`/`actorOf`/`familyColor` n'ont pas la nouvelle signature (erreurs de type / propriétés `archetype` inexistantes).

- [ ] **Step 3 : Réécrire `narrate.ts`**

Remplacer **tout** le contenu de `app/src/anim/narrate.ts` par :

```ts
// narrate.ts — Pur : événement de jeu → DESCRIPTEUR visuel unifié à animer.
//
// Grammaire unique : chaque event saillant devient un NarrationDescriptor
// { archetype, family (couleur), icon (MCI), label court, subline?, amount? }.
// La COULEUR (family) dit bon/mauvais ; l'ICÔNE dit quoi ; le LABEL tient en
// 1-2 mots ; la SUBLINE n'apparaît que si elle porte une info de jeu. Aucun
// emoji. Module PUR (pas de React, pas d'I/O) → testable.

import { characterName, eventText, factionName, islandName, nameOf } from '@oye/client-core';
import type { PlayerView, PublicEvent } from '@oye/server';
import type { Phase } from '@oye/engine';
import { COLORS } from '../theme';
import type { IconName } from '../components/Icon';

/** Famille de couleur : bon/mauvais d'un coup d'œil. */
export type Family = 'gain' | 'loss' | 'protect' | 'manip' | 'mech';

/** Mise en page d'une étape de narration. */
export type Archetype = 'solo' | 'sourceTarget' | 'death' | 'exchange' | 'group' | 'announce';

/** Couleur d'une famille. */
export function familyColor(family: Family): string {
  switch (family) {
    case 'gain':
      return COLORS.success; // vert
    case 'loss':
      return COLORS.dangerBright; // rouge
    case 'protect':
      return COLORS.protect; // bleu
    case 'manip':
      return COLORS.manip; // violet
    case 'mech':
      return COLORS.goldBright; // or
  }
}

/** Une ligne du panneau « grand livre » (vote ou effet de masse). */
export interface GroupRow {
  id: string; // joueur concerné
  icon: IconName;
  amount: number; // ±or (gold) ou nombre de voix (vote)
  family: Family;
  emphasis?: boolean; // ligne mise en avant (éliminé)
}

/** Descripteur visuel d'une étape (sans id — attribué par useNarration). */
export interface NarrationDescriptor {
  archetype: Archetype;
  family: Family;
  icon: IconName; // icône du médaillon / de la bannière
  label: string; // court : 1-2 mots
  subline?: string; // seulement si info de jeu utile
  amount?: number; // delta d'or pour le médaillon
  auto: boolean; // les events mineurs passent tout seuls
  heroId?: string; // solo / death / cible de sourceTarget
  sourceId?: string | null; // chip de sourceTarget / capitaine d'île (null = pas de chip)
  aId?: string; // exchange
  bId?: string; // exchange
  rows?: GroupRow[]; // group
  groupMode?: 'vote' | 'gold'; // group : barres de voix vs pièces ±
  islandId?: string; // announce (île)
  phase?: Phase; // announce (phase)
  round?: number; // announce (phase)
}

export type NarrationStepData = NarrationDescriptor;
export interface NarrationStep extends NarrationStepData {
  id: number;
}

/** Joueur qui AGIT dans une étape (surbrillance plateau pendant la « réflexion »). */
export function actorOf(d: NarrationDescriptor): string | null {
  switch (d.archetype) {
    case 'sourceTarget':
      return d.sourceId ?? d.heroId ?? null;
    case 'solo':
    case 'death':
      return d.heroId ?? null;
    case 'exchange':
      return d.aId ?? null;
    case 'announce':
      return d.sourceId ?? null;
    case 'group':
      return null;
  }
}

/**
 * Convertit un événement en descripteur de narration, ou null si non narré.
 * Couleur = bon/mauvais ; icône = quoi ; label = 1-2 mots ; subline = info de jeu.
 */
export function toStep(event: PublicEvent, view: PlayerView): NarrationStepData | null {
  switch (event.type) {
    // ----- non narrés -----
    case 'GAME_CREATED':
    case 'GAME_OVER': // victoire gérée par VictoryOverlay
      return null;

    // ----- annonce de phase -----
    case 'PHASE_ENTERED':
      return {
        archetype: 'announce',
        family: 'mech',
        icon: phaseIcon(event.phase),
        label: phaseLabel(event.phase),
        subline: `Tour ${event.round}`,
        phase: event.phase,
        round: event.round,
        auto: true,
      };

    // ----- or -----
    case 'GOLD_CHANGED': {
      const gain = event.delta >= 0;
      const family: Family = gain ? 'gain' : 'loss';
      const by = event.byPlayerId ?? null;
      if (by !== null && by !== event.playerId) {
        return { archetype: 'sourceTarget', family, icon: 'cash', label: gain ? 'Butin' : 'Or perdu', amount: event.delta, heroId: event.playerId, sourceId: by, auto: false };
      }
      return { archetype: 'solo', family, icon: 'cash', label: gain ? 'Or gagné' : 'Or perdu', amount: event.delta, heroId: event.playerId, sourceId: null, auto: false };
    }

    // ----- vie / mort -----
    case 'PLAYER_DIED':
      return { archetype: 'death', family: 'loss', icon: 'skull-crossbones', label: 'À la mer', subline: event.cause === 'PLANCHE' ? 'la Planche' : 'plus d’or', heroId: event.playerId, auto: false };
    case 'PLAYER_REVIVED': {
      const by = event.byPlayerId ?? null;
      if (by !== null && by !== event.playerId) {
        return { archetype: 'sourceTarget', family: 'gain', icon: 'star-four-points', label: 'Ressuscité', heroId: event.playerId, sourceId: by, auto: false };
      }
      return { archetype: 'solo', family: 'gain', icon: 'star-four-points', label: 'Ressuscité', heroId: event.playerId, sourceId: null, auto: false };
    }

    // ----- échanges (symétriques) -----
    case 'PERSONA_SWAPPED':
      return { archetype: 'exchange', family: 'mech', icon: 'swap-horizontal', label: 'Échange', aId: event.playerA, bId: event.playerB, auto: false };
    case 'GOLD_SWAPPED':
      return { archetype: 'exchange', family: 'mech', icon: 'cash-sync', label: 'Bourses', aId: event.playerA, bId: event.playerB, auto: false };

    // ----- effets ciblés (nuit / jour) -----
    case 'CHARACTER_SLEPT':
      return { archetype: 'sourceTarget', family: 'manip', icon: 'sleep', label: 'Endormi', heroId: event.targetId, sourceId: event.byPlayerId ?? null, auto: false };
    case 'BEWITCHED':
      return { archetype: 'sourceTarget', family: 'manip', icon: 'auto-fix', label: 'Ensorcelé', heroId: event.targetId, sourceId: event.byPlayerId ?? null, auto: false };
    case 'CHARMED':
      return { archetype: 'sourceTarget', family: 'manip', icon: 'heart', label: 'Charme', subline: `votera contre ${nameOf(view, event.voteTargetId)}`, heroId: event.targetId, sourceId: event.byPlayerId ?? null, auto: false };
    case 'PROTECTED':
    case 'PROTECTION_REVEALED':
      return { archetype: 'sourceTarget', family: 'protect', icon: 'shield', label: 'Protégé', heroId: event.targetId, sourceId: event.byPlayerId ?? null, auto: false };

    // ----- îles (annonces) -----
    case 'ISLAND_DRAWN':
      return { archetype: 'announce', family: 'mech', icon: 'palm-tree', label: islandName(event.islandId), islandId: event.islandId, sourceId: view.captainId ?? null, auto: false };
    case 'ISLAND_CHOSEN':
    case 'ISLAND_REDRAWN':
      return { archetype: 'announce', family: 'mech', icon: 'palm-tree', label: islandName(event.islandId), islandId: event.islandId, sourceId: event.byPlayerId ?? null, auto: false };
    case 'ISLAND_EFFECT_APPLIED':
      return { archetype: 'announce', family: 'mech', icon: 'palm-tree', label: 'Effet d’île', subline: islandName(event.islandId), islandId: event.islandId, auto: true };

    // ----- vote -----
    case 'FORCED_VOTE':
      return { archetype: 'solo', family: 'manip', icon: 'vote', label: 'Vote forcé', subline: `contre ${nameOf(view, event.targetId)}`, heroId: event.voterId, sourceId: null, auto: true };
    case 'REVOTE':
      return { archetype: 'announce', family: 'mech', icon: 'vote', label: 'Nouveau vote', auto: true };
    case 'VOTE_RESOLVED': {
      const rows: GroupRow[] = event.tally.map((t) => ({
        id: t.targetId,
        icon: 'sword-cross',
        amount: t.votes,
        family: t.targetId === event.eliminatedId ? 'loss' : 'mech',
        emphasis: t.targetId === event.eliminatedId,
      }));
      const label =
        event.eliminatedId !== null
          ? `${nameOf(view, event.eliminatedId)} à la mer`
          : event.tie
            ? 'Le Gouverneur tranche'
            : 'Personne éliminé';
      return { archetype: 'group', groupMode: 'vote', family: 'loss', icon: 'sword-cross', label, rows, auto: false };
    }

    // ----- visions (privées, déjà redacted serveur) -----
    case 'ORACLE_RESULT':
      return { archetype: 'solo', family: 'manip', icon: 'eye', label: 'Vision', subline: `Faction : ${factionName(event.faction)}`, heroId: event.aboutId, sourceId: null, auto: false };
    case 'FACTION_PEEKED':
      return { archetype: 'solo', family: 'manip', icon: 'eye', label: 'Murmure', subline: `Faction : ${factionName(event.faction)}`, heroId: event.aboutId, sourceId: null, auto: false };
    case 'PERSONA_PEEKED':
      return { archetype: 'solo', family: 'manip', icon: 'eye', label: 'Vision', subline: characterName(event.character), heroId: event.aboutId, sourceId: null, auto: false };

    // ----- divers ciblés -----
    case 'SACRIFICED':
      return { archetype: 'solo', family: 'loss', icon: 'water', label: 'Sacrifié', heroId: event.targetId, sourceId: null, auto: false };
    case 'CUISTOT_ROLLED':
      return { archetype: 'solo', family: 'mech', icon: 'dice-multiple', label: 'Dé', subline: `${event.roll}`, heroId: event.playerId, sourceId: null, auto: true };
    case 'MEDECIN_POTION': {
      const poison = event.potion === 'POISON';
      return { archetype: 'solo', family: poison ? 'loss' : 'gain', icon: 'flask-round-bottom', label: poison ? 'Poison' : 'Remède', heroId: event.playerId, sourceId: null, auto: true };
    }
    case 'HERITAGE_BEQUEATHED':
      return { archetype: 'sourceTarget', family: 'mech', icon: 'coffin', label: 'Héritage', heroId: event.toId, sourceId: event.fromId, auto: false };
    case 'PERSONA_GIVEN':
      return { archetype: 'sourceTarget', family: 'mech', icon: 'swap-horizontal', label: 'Carte donnée', heroId: event.toId, sourceId: event.fromId, auto: false };
    case 'PERSONA_TRADED':
      return { archetype: 'sourceTarget', family: 'mech', icon: 'swap-horizontal', label: 'Échange', heroId: event.targetId, sourceId: null, auto: false };
    case 'PERSONAS_SHUFFLED':
      return { archetype: 'announce', family: 'mech', icon: 'shuffle-variant', label: 'Cartes mélangées', auto: true };
    case 'FACTIONS_SHUFFLED':
      return { archetype: 'announce', family: 'mech', icon: 'shuffle-variant', label: 'Factions mélangées', auto: true };
    case 'MEGALODON_REVEALED':
      return { archetype: 'solo', family: 'gain', icon: 'fish', label: 'Mégalodon', subline: `révèle : ${factionName(event.faction)}`, heroId: event.playerId, sourceId: null, auto: true };

    // ----- passifs / passes / spectres -----
    case 'PASSIVE_TRIGGERED':
      return { archetype: 'solo', family: 'mech', icon: 'flash', label: 'Passif', subline: characterName(event.passive), heroId: event.playerId, sourceId: null, auto: true };
    case 'ABILITY_SKIPPED':
    case 'PASSIVE_SKIPPED':
      return { archetype: 'solo', family: 'mech', icon: 'close-circle', label: 'Passe', heroId: event.playerId, sourceId: null, auto: true };
    case 'TRADE_REFUSED':
      return { archetype: 'solo', family: 'mech', icon: 'close-circle', label: 'Refusé', heroId: event.targetId, sourceId: null, auto: true };
    case 'EQUIPAGE_ACTION':
      return { archetype: 'solo', family: 'manip', icon: 'ghost', label: 'Équipage Maudit', heroId: event.playerId, sourceId: null, auto: true };

    default:
      // Filet : type non couvert → bannière générique discrète (jamais de crash).
      return { archetype: 'announce', family: 'mech', icon: 'anchor', label: eventText(event, view), auto: true };
  }
}

function phaseIcon(phase: Phase): IconName {
  switch (phase) {
    case 'DECOUVERTE':
      return 'compass-rose';
    case 'NAVIGATION':
      return 'weather-sunny';
    case 'NUIT':
      return 'weather-night';
    case 'PLANCHE':
      return 'sword-cross';
    default:
      return 'flag-checkered';
  }
}

function phaseLabel(phase: Phase): string {
  switch (phase) {
    case 'DECOUVERTE':
      return 'Découverte';
    case 'NAVIGATION':
      return 'Navigation';
    case 'NUIT':
      return 'Nuit';
    case 'PLANCHE':
      return 'La Planche';
    case 'TERMINE':
      return 'Terminée';
    default:
      return String(phase);
  }
}

/**
 * Convertit une liste d'événements en étapes, en COALESCANT les changements d'or
 * consécutifs SANS auteur (effets d'île de groupe : « tous −1 or ») en UNE seule
 * étape `group` (groupMode 'gold') — sinon un message par joueur.
 */
export function buildSteps(events: PublicEvent[], view: PlayerView): NarrationStepData[] {
  const out: NarrationStepData[] = [];
  let i = 0;
  while (i < events.length) {
    const e = events[i]!;
    if (e.type === 'GOLD_CHANGED' && (e.byPlayerId === undefined || e.byPlayerId === null)) {
      const run: { playerId: string; delta: number }[] = [{ playerId: e.playerId, delta: e.delta }];
      let j = i + 1;
      while (j < events.length) {
        const n = events[j]!;
        if (n.type === 'GOLD_CHANGED' && (n.byPlayerId === undefined || n.byPlayerId === null)) {
          run.push({ playerId: n.playerId, delta: n.delta });
          j++;
        } else {
          break;
        }
      }
      if (run.length >= 2) {
        out.push(massGoldStep(run));
      } else {
        const s = toStep(e, view);
        if (s !== null) out.push(s);
      }
      i = j;
      continue;
    }
    const s = toStep(e, view);
    if (s !== null) out.push(s);
    i++;
  }
  return out;
}

function massGoldStep(changes: { playerId: string; delta: number }[]): NarrationStepData {
  const rows: GroupRow[] = changes.map((c) => ({ id: c.playerId, icon: 'cash', amount: c.delta, family: c.delta >= 0 ? 'gain' : 'loss' }));
  const allNeg = changes.every((c) => c.delta < 0);
  const allPos = changes.every((c) => c.delta > 0);
  const family: Family = allNeg ? 'loss' : allPos ? 'gain' : 'mech';
  const first = changes[0]!.delta;
  const uniform = changes.every((c) => c.delta === first);
  const label = uniform ? `${changes.length} joueurs : ${first >= 0 ? '+' : '−'}${Math.abs(first)} or` : 'Effet de groupe';
  return { archetype: 'group', groupMode: 'gold', family, icon: 'account-group', label, rows, auto: false };
}
```

- [ ] **Step 4 : Lancer les tests pour vérifier le succès**

Run: `cd /Users/maxence/sites/oy3 && npx vitest run app/src/anim/narrate.test.ts`
Expected: PASS (tous les `describe` verts).

Si tsc se plaint d'un **nom d'icône** invalide (ex. `cash-sync`), le remplacer par un équivalent MCI valide : `cash-sync` → `swap-horizontal`, `cash` → `cash-multiple`. Le type strict `IconName` garantit la validité à la compilation (Task 6).

- [ ] **Step 5 : Commit**

```bash
cd /Users/maxence/sites/oy3
git add app/src/anim/narrate.ts app/src/anim/narrate.test.ts
git commit -m "feat(narration): descripteur unifié (archetype/family/icon/label) + tests"
```

---

## Task 3 : Composant EffectMedallion

**Files:**
- Create: `app/src/anim/EffectMedallion.tsx`

- [ ] **Step 1 : Créer le composant**

Créer `app/src/anim/EffectMedallion.tsx` :

```tsx
// EffectMedallion.tsx — Le cœur du langage visuel de narration : un médaillon
// laiton, anneau coloré selon la famille (bon/mauvais), icône MCI au centre, et
// un montant d'or optionnel (±N). Apparition légère (fade + pop, sans bounce).

import React from 'react';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { MotiView } from 'moti';
import { COIN } from '../assets/cards';
import { FONTS } from '../theme';
import { Icon, type IconName } from '../components/Icon';
import { familyColor, type Family } from './narrate';

interface EffectMedallionProps {
  icon: IconName;
  family: Family;
  /** Montant d'or (±N) affiché sous l'icône ; absent = pas de chiffre. */
  amount?: number;
  size?: number;
}

export function EffectMedallion({ icon, family, amount, size = 56 }: EffectMedallionProps): React.JSX.Element {
  const color = familyColor(family);
  return (
    <MotiView
      pointerEvents="none"
      from={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'timing', duration: 260 }}
      style={[styles.medal, { width: size, height: size, borderRadius: size / 2, borderColor: color, shadowColor: color }]}
    >
      <Icon name={icon} size={Math.round(size * 0.42)} color={color} />
      {amount !== undefined && (
        <View style={styles.amountRow}>
          <Text style={[styles.amount, { color }]}>
            {amount >= 0 ? '+' : '−'}
            {Math.abs(amount)}
          </Text>
          <Image source={COIN} style={styles.coin} contentFit="contain" />
        </View>
      )}
    </MotiView>
  );
}

const styles = StyleSheet.create({
  medal: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    backgroundColor: 'rgba(8,14,22,0.92)',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 14,
    elevation: 10,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: -1,
  },
  amount: {
    fontFamily: FONTS.display,
    fontSize: 13,
    lineHeight: 15,
  },
  coin: {
    width: 13,
    height: 13,
  },
});
```

- [ ] **Step 2 : Vérifier que le fichier compile isolément**

Run: `cd /Users/maxence/sites/oy3/app && npx tsc --noEmit 2>&1 | grep -c "EffectMedallion.tsx"`
Expected: `0` (aucune erreur propre à ce fichier ; les erreurs de NarrationLayer/useNarration restent attendues jusqu'à la Task 6).

- [ ] **Step 3 : Commit**

```bash
cd /Users/maxence/sites/oy3
git add app/src/anim/EffectMedallion.tsx
git commit -m "feat(narration): composant EffectMedallion"
```

---

## Task 4 : Composant SourceChip

**Files:**
- Create: `app/src/anim/SourceChip.tsx`

- [ ] **Step 1 : Créer le composant**

Créer `app/src/anim/SourceChip.tsx` :

```tsx
// SourceChip.tsx — Pilule « source » posée en haut d'une scène : avatar du
// joueur qui AGIT + petite icône d'action + son nom. N'apparaît que quand un
// acteur est connu (sinon la scène est en solo).

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MotiView } from 'moti';
import type { PublicPlayer } from '@oye/server';
import { COLORS, FONTS, RADIUS } from '../theme';
import { Avatar } from '../components/Avatar';
import { Icon, type IconName } from '../components/Icon';
import { botFaceFor } from '../assets/botFaces';

interface SourceChipProps {
  player: PublicPlayer;
  /** Avatar (selfie) du joueur, ou null → visage de bot / initiale. */
  avatar?: string | null;
  /** Icône de l'action menée par la source. */
  icon: IconName;
}

export function SourceChip({ player, avatar = null, icon }: SourceChipProps): React.JSX.Element {
  const botSrc = !avatar && player.isBot ? botFaceFor(player.id) : null;
  return (
    <MotiView
      pointerEvents="none"
      from={{ opacity: 0, translateY: -8 }}
      animate={{ opacity: 1, translateY: 0 }}
      transition={{ type: 'timing', duration: 240 }}
      style={styles.chip}
    >
      <Avatar uri={avatar} source={botSrc} size={26} name={player.name} ring={COLORS.goldBright} ringWidth={2} />
      <Text style={styles.name} numberOfLines={1}>
        {player.name}
      </Text>
      <Icon name={icon} size={16} color={COLORS.goldBright} />
    </MotiView>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
    paddingLeft: 5,
    paddingRight: 12,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(10,18,26,0.92)',
    borderWidth: 1,
    borderColor: '#2a4760',
  },
  name: {
    fontFamily: FONTS.bodyBold,
    fontSize: 12.5,
    color: COLORS.bone,
    maxWidth: 130,
  },
});
```

- [ ] **Step 2 : Vérifier l'isolation de compilation**

Run: `cd /Users/maxence/sites/oy3/app && npx tsc --noEmit 2>&1 | grep -c "SourceChip.tsx"`
Expected: `0`.

Note : si `RADIUS.pill` n'existe pas, utiliser `999` en dur. Vérifier d'abord : `grep -nE "pill" app/src/theme.ts`.

- [ ] **Step 3 : Commit**

```bash
cd /Users/maxence/sites/oy3
git add app/src/anim/SourceChip.tsx
git commit -m "feat(narration): composant SourceChip"
```

---

## Task 5 : NarrationLayer — rendu des 6 archétypes

**Files:**
- Modify: `app/src/anim/NarrationLayer.tsx` (réécriture complète)

- [ ] **Step 1 : Réécrire le fichier**

Remplacer **tout** le contenu de `app/src/anim/NarrationLayer.tsx` par :

```tsx
// NarrationLayer.tsx — Narration PLEIN ÉCRAN, grammaire unique.
//
// Le plateau s'estompe ; une scène centrée raconte l'événement via 6 archétypes :
//  - solo / death / sourceTarget : carte « héro » + médaillon d'effet (+ chip source)
//  - exchange : deux cartes + glyphe d'échange (cas symétrique)
//  - group : panneau « grand livre » (vote ou effet de masse)
//  - announce : bannière de phase ou révélation d'île
// Couleur = bon/mauvais, icône = quoi, label = 1-2 mots, sous-ligne = info de jeu.
// Animations LÉGÈRES (fade/pop Moti, sans bounce). PAS de Modal (overlay absolu).

import React from 'react';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { MotiView } from 'moti';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { PlayerView, PublicPlayer } from '@oye/server';
import { characterCard, islandCard } from '../assets/cards';
import { COLORS, FONTS, RADIUS } from '../theme';
import { Icon } from '../components/Icon';
import { GameCard } from '../components/GameCard';
import { Avatar } from '../components/Avatar';
import { botFaceFor } from '../assets/botFaces';
import { EffectMedallion } from './EffectMedallion';
import { SourceChip } from './SourceChip';
import { familyColor, type NarrationStep } from './narrate';

interface NarrationLayerProps {
  view: PlayerView;
  current: NarrationStep | null;
  /** Avatars (selfies) keyés par id de joueur. */
  avatars?: Record<string, string>;
}

/** Avatars partagés dans la sous-arborescence de narration (évite de threader). */
const AvatarsContext = React.createContext<Record<string, string>>({});

function useAvatar(id: string | null | undefined): string | null {
  const avatars = React.useContext(AvatarsContext);
  return id ? avatars[id] ?? null : null;
}

function playerOf(view: PlayerView, id: string | null | undefined): PublicPlayer | undefined {
  if (!id) return undefined;
  return view.players.find((p) => p.id === id);
}

function nameOf(view: PlayerView, id: string): string {
  return view.players.find((p) => p.id === id)?.name ?? '?';
}

/** Halo radial diffus (SVG) derrière la scène. */
function Burst({ color, size = 340 }: { color: string; size?: number }): React.JSX.Element {
  const id = `burst-${React.useId().replace(/:/g, '')}`;
  return (
    <View pointerEvents="none" style={[styles.burst, { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx={size / 2} cy={size / 2} r={size / 2} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={color} stopOpacity={0.42} />
            <Stop offset="0.55" stopColor={color} stopOpacity={0.12} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** Visage du joueur épinglé sur le coin d'une carte. */
function CardFace({ player, size }: { player: PublicPlayer | undefined; size: number }): React.JSX.Element | null {
  const uri = useAvatar(player?.id);
  if (!player) return null;
  const botSrc = !uri && player.isBot ? botFaceFor(player.id) : null;
  return (
    <View style={styles.cardFace} pointerEvents="none">
      <Avatar uri={uri} source={botSrc} size={size} name={player.name} ring={COLORS.goldBright} ringWidth={2} />
    </View>
  );
}

/** Carte personnage + visage épinglé + nom dessous. Médaillon optionnel en overlay. */
function NarCard({
  view,
  id,
  width,
  dead = false,
  medallion = null,
}: {
  view: PlayerView;
  id: string;
  width: number;
  dead?: boolean;
  medallion?: React.ReactNode;
}): React.JSX.Element {
  const p = playerOf(view, id);
  return (
    <MotiView
      from={{ opacity: 0, scale: 0.82, translateY: 10 }}
      animate={{ opacity: 1, scale: 1, translateY: 0 }}
      transition={{ type: 'timing', duration: 280 }}
      style={styles.narCard}
    >
      <View>
        <GameCard source={characterCard(p?.character ?? null)} width={width} highlighted faded={dead} />
        <CardFace player={p} size={Math.round(width * 0.42)} />
        {medallion !== null && <View style={styles.medalSlot}>{medallion}</View>}
      </View>
      <Text style={styles.cardName} numberOfLines={1}>
        {nameOf(view, id)}
      </Text>
    </MotiView>
  );
}

/** Label en gros (couleur de famille) + sous-ligne optionnelle. */
function LabelBlock({ label, subline, color }: { label: string; subline?: string; color: string }): React.JSX.Element {
  return (
    <MotiView
      pointerEvents="none"
      from={{ opacity: 0, translateY: 10 }}
      animate={{ opacity: 1, translateY: 0 }}
      transition={{ type: 'timing', duration: 260, delay: 100 }}
      style={styles.labelBlock}
    >
      <Text style={[styles.bigLabel, { color }]} numberOfLines={1}>
        {label.toUpperCase()}
      </Text>
      {subline ? (
        <Text style={styles.subline} numberOfLines={2}>
          {subline}
        </Text>
      ) : null}
    </MotiView>
  );
}

/** Scène portrait : solo / death / sourceTarget. Chip si source, désaturé si death. */
function PortraitScene({ view, step }: { view: PlayerView; step: NarrationStep }): React.JSX.Element {
  const color = familyColor(step.family);
  const dead = step.archetype === 'death';
  const src = playerOf(view, step.sourceId ?? undefined);
  const srcAvatar = useAvatar(src?.id);
  return (
    <View style={styles.stage}>
      <Burst color={color} size={360} />
      {src && <SourceChip player={src} avatar={srcAvatar} icon={step.icon} />}
      {step.heroId && (
        <NarCard
          view={view}
          id={step.heroId}
          width={150}
          dead={dead}
          medallion={<EffectMedallion icon={step.icon} family={step.family} amount={step.amount} />}
        />
      )}
      <LabelBlock label={step.label} subline={step.subline} color={color} />
    </View>
  );
}

/** Scène d'échange (symétrique) : deux cartes + glyphe central. */
function ExchangeScene({ view, step }: { view: PlayerView; step: NarrationStep }): React.JSX.Element {
  return (
    <View style={styles.stage}>
      <Burst color={COLORS.goldBright} size={340} />
      <View style={styles.swapRow}>
        {step.aId && <NarCard view={view} id={step.aId} width={116} />}
        <MotiView
          from={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: 'timing', duration: 260 }}
          style={styles.swapGlyph}
        >
          <Icon name={step.icon} size={34} color={COLORS.goldBright} />
        </MotiView>
        {step.bId && <NarCard view={view} id={step.bId} width={116} />}
      </View>
      <LabelBlock label={step.label} subline={step.subline} color={COLORS.goldBright} />
    </View>
  );
}

/** Scène groupe : panneau « grand livre » (vote = barres, gold = pièces ±). */
function GroupScene({ view, step }: { view: PlayerView; step: NarrationStep }): React.JSX.Element {
  const rows = step.rows ?? [];
  const maxVotes = Math.max(1, ...rows.map((r) => r.amount));
  return (
    <View style={styles.stage}>
      <Burst color={familyColor(step.family)} size={380} />
      <View style={styles.panel}>
        <View style={styles.panelHead}>
          <Icon name={step.icon} size={16} color={familyColor(step.family)} />
          <Text style={styles.panelTitle} numberOfLines={1}>
            {step.label}
          </Text>
        </View>
        {rows.map((r, i) =>
          step.groupMode === 'vote' ? (
            <View key={i} style={styles.row}>
              <Text style={[styles.rowName, r.emphasis && { color: COLORS.dangerBright, fontFamily: FONTS.bodyBold }]} numberOfLines={1}>
                {nameOf(view, r.id)}
              </Text>
              <View style={styles.voteTrack}>
                <View style={[styles.voteFill, { width: `${(r.amount / maxVotes) * 100}%`, backgroundColor: familyColor(r.family) }]} />
              </View>
              <Text style={styles.rowCount}>{r.amount}</Text>
            </View>
          ) : (
            <View key={i} style={styles.row}>
              <Text style={styles.rowName} numberOfLines={1}>
                {nameOf(view, r.id)}
              </Text>
              <Text style={[styles.rowDelta, { color: familyColor(r.family) }]}>
                {r.amount >= 0 ? '+' : '−'}
                {Math.abs(r.amount)}
              </Text>
              <Icon name="cash" size={15} color={familyColor(r.family)} />
            </View>
          ),
        )}
      </View>
    </View>
  );
}

/** Scène annonce : bannière de phase, OU révélation d'île, OU générique. */
function AnnounceScene({ view, step }: { view: PlayerView; step: NarrationStep }): React.JSX.Element {
  const cap = playerOf(view, step.sourceId ?? undefined);
  const capAvatar = useAvatar(cap?.id);

  if (step.phase !== undefined) {
    return (
      <View style={styles.stage}>
        <Burst color={COLORS.goldBright} size={360} />
        <MotiView
          from={{ opacity: 0, scale: 0.85, translateY: 8 }}
          animate={{ opacity: 1, scale: 1, translateY: 0 }}
          transition={{ type: 'timing', duration: 300 }}
          style={styles.phaseCard}
        >
          <Icon name={step.icon} size={38} color={COLORS.goldBright} />
          <Text style={styles.phaseTitle}>{step.label}</Text>
          {step.subline ? <Text style={styles.phaseRound}>{step.subline}</Text> : null}
        </MotiView>
      </View>
    );
  }

  if (step.islandId) {
    const art = islandCard(step.islandId);
    return (
      <View style={styles.stage}>
        <Burst color={COLORS.gold} size={440} />
        {cap && <SourceChip player={cap} avatar={capAvatar} icon="palm-tree" />}
        <MotiView
          from={{ opacity: 0, scale: 0.78 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: 'timing', duration: 300 }}
        >
          {art ? (
            <Image source={art} style={styles.islandArt} contentFit="contain" />
          ) : (
            <EffectMedallion icon="palm-tree" family="mech" size={70} />
          )}
        </MotiView>
        <LabelBlock label={step.label} subline={step.subline} color={COLORS.goldBright} />
      </View>
    );
  }

  return (
    <View style={styles.stage}>
      <Burst color={familyColor(step.family)} size={320} />
      <EffectMedallion icon={step.icon} family={step.family} size={70} />
      <LabelBlock label={step.label} subline={step.subline} color={familyColor(step.family)} />
    </View>
  );
}

function Stage({ view, step }: { view: PlayerView; step: NarrationStep }): React.JSX.Element {
  switch (step.archetype) {
    case 'solo':
    case 'death':
    case 'sourceTarget':
      return <PortraitScene view={view} step={step} />;
    case 'exchange':
      return <ExchangeScene view={view} step={step} />;
    case 'group':
      return <GroupScene view={view} step={step} />;
    case 'announce':
      return <AnnounceScene view={view} step={step} />;
  }
}

export function NarrationLayer({ view, current, avatars = {} }: NarrationLayerProps): React.JSX.Element | null {
  if (current === null) return null;
  return (
    <AvatarsContext.Provider value={avatars}>
      <View style={styles.overlay}>
        <View style={styles.dim} pointerEvents="none" />
        <View style={styles.content} pointerEvents="none">
          <View style={styles.scene}>
            <Stage view={view} step={current} />
          </View>
        </View>
      </View>
    </AvatarsContext.Provider>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: -160,
    left: -80,
    right: -80,
    bottom: -160,
    zIndex: 60,
    elevation: 60,
  },
  dim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(3,6,10,0.94)',
  },
  content: {
    position: 'absolute',
    top: 160,
    left: 80,
    right: 80,
    bottom: 160,
  },
  scene: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  burst: {
    position: 'absolute',
    left: '50%',
    top: '50%',
  },
  narCard: {
    alignItems: 'center',
    gap: 8,
  },
  cardFace: {
    position: 'absolute',
    top: -10,
    left: -10,
  },
  medalSlot: {
    position: 'absolute',
    right: -16,
    bottom: -14,
  },
  cardName: {
    fontFamily: FONTS.bodyBold,
    fontSize: 13,
    color: COLORS.cream,
    maxWidth: 174,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  labelBlock: {
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  bigLabel: {
    fontFamily: FONTS.display,
    fontSize: 24,
    letterSpacing: 2,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  subline: {
    fontFamily: FONTS.title,
    fontSize: 14,
    color: COLORS.bone,
    textAlign: 'center',
    maxWidth: 260,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  swapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  swapGlyph: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  islandArt: {
    width: 210,
    height: 210 / (790 / 1186),
    borderRadius: RADIUS.card,
  },
  phaseCard: {
    alignItems: 'center',
    gap: 10,
  },
  phaseTitle: {
    fontFamily: FONTS.display,
    fontSize: 30,
    letterSpacing: 4,
    textTransform: 'uppercase',
    color: COLORS.cream,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 16,
  },
  phaseRound: {
    fontFamily: FONTS.label,
    fontSize: 12,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: COLORS.muted,
  },
  panel: {
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: RADIUS.panel,
    borderWidth: 1,
    borderColor: COLORS.gold,
    backgroundColor: 'rgba(13,27,42,0.96)',
    minWidth: 260,
    maxWidth: 330,
  },
  panelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    justifyContent: 'center',
    marginBottom: 4,
  },
  panelTitle: {
    fontFamily: FONTS.label,
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: COLORS.cream,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowName: {
    flex: 1,
    fontFamily: FONTS.body,
    fontSize: 14,
    color: COLORS.cream,
  },
  rowDelta: {
    fontFamily: FONTS.bodyBold,
    fontSize: 16,
    minWidth: 30,
    textAlign: 'right',
  },
  voteTrack: {
    flex: 1,
    height: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.4)',
    overflow: 'hidden',
  },
  voteFill: {
    height: '100%',
    borderRadius: 999,
  },
  rowCount: {
    width: 20,
    textAlign: 'right',
    fontFamily: FONTS.bodyBold,
    fontSize: 14,
    color: COLORS.goldBright,
  },
});
```

- [ ] **Step 2 : Vérifier que NarrationLayer ne produit plus d'erreur tsc**

Run: `cd /Users/maxence/sites/oy3/app && npx tsc --noEmit 2>&1 | grep "NarrationLayer.tsx" || echo "NarrationLayer OK"`
Expected: `NarrationLayer OK` (les seules erreurs restantes doivent venir de `useNarration.ts`, corrigé en Task 6).

Note : si `RADIUS.panel` / `RADIUS.card` n'existent pas, vérifier `grep -nE "panel|card|pill" app/src/theme.ts` et adapter (l'ancien NarrationLayer utilisait déjà `RADIUS.card`/`RADIUS.panel`/`RADIUS.pill`, donc ils existent).

- [ ] **Step 3 : Commit**

```bash
cd /Users/maxence/sites/oy3
git add app/src/anim/NarrationLayer.tsx
git commit -m "feat(narration): NarrationLayer 6 archétypes (héro+chip, groupe, annonce)"
```

---

## Task 6 : useNarration — câblage sur le nouveau descripteur

**Files:**
- Modify: `app/src/anim/useNarration.ts`

- [ ] **Step 1 : Remplacer la fonction `actorOf` locale par l'import pur**

Dans `app/src/anim/useNarration.ts`, modifier l'import de la ligne 14 :

```ts
import { buildSteps, actorOf, type NarrationStep } from './narrate';
```

Puis **supprimer** entièrement la fonction locale `actorOf` (lignes ~42-68, le bloc `/** Joueur qui AGIT... */ function actorOf(step: NarrationStep): string | null { ... }`). La version pure importée prend un `NarrationDescriptor` ; `NarrationStep` en est un sur-type → l'appel `actorOf(current)` reste valide.

- [ ] **Step 2 : Mettre à jour le test de phase (override d'ambiance)**

Toujours dans `useNarration.ts`, remplacer le bloc :

```ts
  useEffect(() => {
    if (current !== null && current.visual.kind === 'phase') {
      setPhaseOverride(current.visual.phase);
    }
  }, [current]);
```

par :

```ts
  useEffect(() => {
    if (current !== null && current.phase !== undefined) {
      setPhaseOverride(current.phase);
    }
  }, [current]);
```

- [ ] **Step 3 : Vérifier la compilation COMPLÈTE de l'app (gate)**

Run: `cd /Users/maxence/sites/oy3/app && npx tsc --noEmit`
Expected: **exit 0, aucune erreur** (l'app entière recompile : narrate, EffectMedallion, SourceChip, NarrationLayer, useNarration alignés).

Si une erreur subsiste sur un **nom d'icône** (`IconName`), la corriger ici en choisissant l'équivalent MCI valide le plus proche (cf. note Task 2), puis relancer.

- [ ] **Step 4 : Relancer les tests purs (non-régression)**

Run: `cd /Users/maxence/sites/oy3 && npx vitest run app/src/anim/narrate.test.ts`
Expected: PASS.

- [ ] **Step 5 : Commit**

```bash
cd /Users/maxence/sites/oy3
git add app/src/anim/useNarration.ts
git commit -m "feat(narration): useNarration câblé sur le descripteur unifié"
```

---

## Task 7 : Build APK de test

**Files:** aucun (build natif)

- [ ] **Step 1 : Rebuild l'APK release**

Run:
```bash
export ANDROID_HOME="$HOME/Library/Android/sdk"; APP=/Users/maxence/sites/oy3/app; \
rm -f "$APP/android/app/build/outputs/apk/release/app-release.apk"; \
"$APP/android/gradlew" -p "$APP/android" :app:assembleRelease --no-daemon
```
Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 2 : Vérifier l'APK et ouvrir le dossier**

Run:
```bash
APK=/Users/maxence/sites/oy3/app/android/app/build/outputs/apk/release/app-release.apk; \
ls -lh "$APK" && open "$(dirname "$APK")"
```
Expected: l'APK existe (~110 Mo), le dossier s'ouvre.

- [ ] **Step 3 : Vérification manuelle sur téléphone (checklist)**

Installer l'APK et lancer une partie avec bots. Vérifier la narration :
- un **gain/perte d'or avec acteur** → chip source en haut + carte héro + médaillon coloré ±N ;
- une **mort** → carte grisée + médaillon crâne rouge + « À LA MER » ;
- un **charme** → médaillon cœur violet + sous-ligne « votera contre X » ;
- un **vote** → panneau avec barres, éliminé en rouge ;
- un **effet d'île de groupe** → panneau pièces ± ;
- une **annonce de phase** → bannière icône + titre + « Tour N » ;
- une **révélation d'île** → art d'île + chip Capitaine ;
- **aucun emoji**, thème pirate cohérent, animations légères (fade/pop sans bounce).

---

## Auto-revue (writing-plans)

**1. Couverture de la spec :**
- Médaillon (icône+couleur+±or) → Task 3 ✓
- Chip source → Task 4 ✓
- 6 archétypes (solo/death/sourceTarget/exchange/group/announce) → Task 5 (`Stage`) ✓
- 5 familles de couleur + 2 jetons thème → Task 1 + `familyColor` Task 2 ✓
- Politique label + sous-ligne optionnelle → `LabelBlock` Task 5, `subline` Task 2 ✓
- Labels courts dans narrate.ts → Task 2 ✓
- Animations légères (fade/pop, sans bounce) → MotiView `timing` Tasks 3/4/5 ✓
- Mapping complet event→descripteur (tableau spec) → `toStep` Task 2 ✓
- `useNarration` mis à jour (spec disait « inchangé » à tort) → Task 6 ✓
- Journal `eventText`/`labels.ts` inchangé ✓ (non touché)

**2. Placeholders :** aucun — code complet dans chaque step.

**3. Cohérence des types :** `Family`, `Archetype`, `GroupRow`, `NarrationDescriptor`, `NarrationStep`, `familyColor`, `actorOf`, `toStep`, `buildSteps` définis en Task 2 et utilisés à l'identique en Tasks 3/4/5/6. `EffectMedallion`/`SourceChip` importent `familyColor`/`Family`/`IconName` depuis les bons modules. `step.phase`, `step.rows`, `step.groupMode`, `step.sourceId`, `step.heroId`, `step.aId/bId`, `step.amount`, `step.subline` cohérents entre producteur (narrate) et consommateur (NarrationLayer/useNarration).

**4. Risque connu :** validité des noms d'icônes MCI — capté à la compilation stricte (`IconName`) en Task 6, avec procédure de remplacement documentée.
