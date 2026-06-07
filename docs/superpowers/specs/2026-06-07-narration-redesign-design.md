# Refonte des écrans de narration — Design

**Date :** 2026-06-07
**Statut :** validé en brainstorming, prêt pour le plan d'implémentation

## Objectif

Unifier graphiquement les écrans de narration plein écran (`NarrationLayer`) autour
d'une **grammaire visuelle unique portée par les icônes et la couleur**, en
supprimant la verbosité textuelle. Aujourd'hui chaque type d'événement a sa propre
mise en page hétérogène et s'appuie sur des phrases longues redondantes avec
l'icône. Objectif : on **regarde** plus qu'on ne **lit**, et on comprend « qui fait
quoi à qui » d'un coup d'œil.

## Contraintes du projet (rappel)

- **Zéro emoji** : icônes vectorielles dorées MaterialCommunityIcons uniquement
  (les emojis des maquettes de brainstorming ne sont que des substituts).
- **Thème pirate** : bois, parchemin, laiton ; cohérent avec le reste de l'app.
- La narration reste **plein écran, cadencée par le serveur** (pas de clic, commune
  à tous les joueurs) — on ne touche pas à `useNarration.ts` ni au transport.
- Le **journal texte complet** (`eventText` dans `client-core/labels.ts`) reste
  inchangé : c'est la source des phrases longues du log. La narration n'en dépend
  plus.

## Décisions validées (brainstorming)

1. **Squelette « héro + chip » (option C)** pour les scènes acteur/cible.
2. **Politique de texte « label + sous-ligne optionnelle » (option B)** : un label
   de 1-2 mots, plus une courte ligne **seulement quand elle porte une vraie info de
   jeu** (cible secondaire d'un charme, raison d'un effet…).
3. **5 familles de couleur** : la couleur dit bon/mauvais, l'icône dit quoi.
4. **Labels courts générés dans `narrate.ts` (app)**, à côté du mapping
   icône/couleur/archétype.
5. **Animations légères** : fade + pop discret (sans bounce) sur le médaillon et la
   carte héro à l'apparition ; sobre côté Android (2-3 nœuds animés max par écran).

## Grammaire visuelle

### Familles de couleur (`Family`)

| Famille    | Couleur            | Sens                                            |
|------------|--------------------|-------------------------------------------------|
| `gain`     | vert (`COLORS.gain`)        | or gagné, soin, sauvetage, résurrection |
| `loss`     | rouge (`COLORS.dangerBright`)| or perdu, attaque, mort, sacrifice     |
| `protect`  | bleu (`#5b8db8`)            | bouclier, absorption                    |
| `manip`    | violet (`#a974d6`)         | sommeil, sortilège, charme, vision, spectres |
| `mech`     | or (`COLORS.goldBright`)   | échanges, hasard, héritage, îles, phases|

Ajouter au thème : `COLORS.protect = '#5b8db8'` et `COLORS.manip = '#a974d6'`
(remplace le `VIOLET` local de `narrate.ts`).

### Archétypes (`Archetype`)

Six mises en page couvrent **tous** les événements :

- **`solo`** — une carte héro + médaillon d'effet, **pas de chip** (gain sur soi,
  effet d'île sur un joueur, vision privée, potion…).
- **`sourceTarget`** — **chip source** en haut (avatar acteur + petite icône
  d'action) + carte héro (la cible) avec médaillon. Le chip n'apparaît que si un
  acteur est connu.
- **`death`** — variante `solo` : carte héro grisée/désaturée + médaillon crâne.
- **`exchange`** — cas **symétrique** : deux cartes côte à côte + glyphe `⇄`
  (`swap-horizontal`), pas de héro unique (Singe, Marionnettiste, Gouverneur,
  bourses échangées).
- **`group`** — panneau « grand livre » : une ligne par joueur (icône + couleur +
  chiffre), pour le **vote** (barres + décompte, ligne éliminée surlignée) et les
  **effets de masse** (`massGold`).
- **`announce`** — bannière de phase (icône + titre + « Tour N ») ou révélation
  d'**île** (art d'île en grand + chip Capitaine).

### Composants nouveaux

- **`EffectMedallion`** — `{ icon, family, amount? }`. Cercle laiton, anneau de la
  couleur de famille, icône MCI au centre (couleur de famille), chiffre d'or
  optionnel (`+N` / `−N`). Posé en bas-droite de la carte héro, ou centré seul.
  Animation légère d'apparition (fade + scale 0.6→1, timing ~260 ms, sans bounce).
- **`SourceChip`** — `{ player, icon }`. Pilule sombre : avatar du joueur (selfie ou
  visage de bot) + petite icône d'action + nom court. Affichée en haut quand un
  acteur est connu.
- **`HeroCard`** — carte personnage (réutilise `GameCard`) + visage épinglé
  (réutilise l'`Avatar`, comme l'actuel `CardFace`) + slot médaillon en overlay.
  Option `dead` (désaturé) pour `death`.

`Burst` (halo radial SVG) et `LabeledCard` sont conservés/adaptés.

## Modèle de données

`narrate.ts` ne vise plus un `kind` de mise en page mais produit un **descripteur**
décrivant l'effet ; `NarrationLayer` choisit l'archétype à partir de lui.

```ts
type Family = 'gain' | 'loss' | 'protect' | 'manip' | 'mech';
type Archetype = 'solo' | 'sourceTarget' | 'death' | 'exchange' | 'group' | 'announce';

interface GroupRow {
  id: string;          // joueur
  icon: IconName;
  amount?: number;     // ±N or, ou nombre de voix
  family: Family;
  emphasis?: boolean;  // ligne éliminée / mise en avant
}

interface NarrationDescriptor {
  archetype: Archetype;
  family: Family;
  icon: IconName;       // icône du médaillon (ou de la bannière)
  label: string;        // court : 1-2 mots
  subline?: string;     // seulement si info de jeu utile
  amount?: number;      // delta d'or pour le médaillon
  auto: boolean;        // les events mineurs passent tout seuls (inchangé)
  // ids selon l'archétype :
  heroId?: string;        // solo / death / cible de sourceTarget
  sourceId?: string | null; // chip de sourceTarget (null = pas de chip)
  aId?: string; bId?: string; // exchange
  rows?: GroupRow[];      // group
  islandId?: string;      // announce (île)
  phase?: Phase; round?: number; // announce (phase)
}
```

`NarrationStep` = `NarrationDescriptor & { id: number }` (l'id reste attribué par
`useNarration`, inchangé).

## Mapping complet event → descripteur

Tous les `PublicEvent` narrés (le reste = `null`, non narré). `family` entre
crochets, `icon` = nom MCI candidat (l'implémentation valide contre le set `Icon`).

| Event | archetype | family | icon | label | subline |
|-------|-----------|--------|------|-------|---------|
| `PHASE_ENTERED` | announce | mech | `compass-rose`/`weather-sunny`/`weather-night`/`sword-cross` | nom de phase | `Tour N` |
| `GOLD_CHANGED` (avec `byPlayerId`≠cible) | sourceTarget | gain/loss (signe) | `cash-plus`/`cash-minus` (ou COIN) | `Butin` / `Or perdu` | — |
| `GOLD_CHANGED` (sans acteur) | solo | gain/loss | COIN | `Or gagné` / `Or perdu` | — |
| `PLAYER_DIED` | death | loss | `skull-crossbones` | `À la mer` | cause (`la Planche` / `plus d'or`) |
| `PLAYER_REVIVED` | solo (ou sourceTarget si `byId`) | gain | `star-four-points` | `Ressuscité` | — |
| `PERSONA_SWAPPED` | exchange | mech | `swap-horizontal` | `Échange` | — |
| `GOLD_SWAPPED` | exchange | mech | `cash-sync` | `Bourses` | — |
| `CHARACTER_SLEPT` | sourceTarget | manip | `sleep` | `Endormi` | — |
| `BEWITCHED` | sourceTarget | manip | `auto-fix` | `Ensorcelé` | — |
| `CHARMED` | sourceTarget | manip | `heart` | `Charme` | `votera contre <X>` |
| `PROTECTED` / `PROTECTION_REVEALED` | sourceTarget (ou solo) | protect | `shield` | `Protégé` | — |
| `ISLAND_DRAWN` | announce | mech | `palm-tree` | nom d'île | chip = Capitaine |
| `ISLAND_CHOSEN` / `ISLAND_REDRAWN` | announce | mech | `palm-tree` | nom d'île | chip = `byId` |
| `ISLAND_EFFECT_APPLIED` | announce | mech | `palm-tree` | `Effet d'île` | — |
| `FORCED_VOTE` | solo | manip | `vote` | `Vote forcé` | `contre <X>` |
| `REVOTE` | announce | mech | `vote` | `Nouveau vote` | — |
| `VOTE_RESOLVED` | group | loss | `sword-cross` | `Le vote tranche` | (ligne éliminée surlignée) |
| `ORACLE_RESULT` / `PERSONA_PEEKED` / `FACTION_PEEKED` | solo | manip | `eye` | `Vision` | info révélée (faction/perso) |
| `SACRIFICED` | solo | loss | `water` | `Sacrifié` | — |
| `CUISTOT_ROLLED` | solo | mech | `dice-multiple` | `Dé` | résultat du dé |
| `MEDECIN_POTION` | solo | poison→loss / remède→gain | `flask-round-bottom` | `Poison` / `Remède` | — |
| `HERITAGE_BEQUEATHED` | sourceTarget (from→to) | mech | `coffin` | `Héritage` | — |
| `PERSONA_GIVEN` | sourceTarget | mech | `swap-horizontal` | `Carte donnée` | — |
| `PERSONA_TRADED` | sourceTarget | mech | `swap-horizontal` | `Échange` | — |
| `PERSONAS_SHUFFLED` | announce | mech | `shuffle-variant` | `Cartes mélangées` | — |
| `FACTIONS_SHUFFLED` | announce | mech | `shuffle-variant` | `Factions mélangées` | — |
| `MEGALODON_REVEALED` | solo | gain | `fish` | `Mégalodon` | `révèle : <faction>` |
| `PASSIVE_TRIGGERED` | solo | mech | `flash` | `Passif` | nom du passif |
| `ABILITY_SKIPPED` / `PASSIVE_SKIPPED` | solo (discret, `auto`) | mech (atténué) | `close-circle` | `Passe` | — |
| `TRADE_REFUSED` | solo (discret, `auto`) | mech | `close-circle` | `Refusé` | — |
| `EQUIPAGE_ACTION` | solo | manip | `ghost` | `Équipage Maudit` | — |
| `massGold` (synthétique) | group | signe | `account-group` | `Effet de groupe` (ou `N joueurs : ±M`) | — |
| défaut (filet) | solo/announce | mech | `anchor` | label générique court | — |

## Fichiers touchés

- **Créer** `app/src/anim/EffectMedallion.tsx` — médaillon laiton + anneau coloré +
  icône + chiffre, animation légère.
- **Créer** `app/src/anim/SourceChip.tsx` — pilule avatar + icône d'action + nom.
- **Modifier** `app/src/anim/narrate.ts` — remplacer `NarrationVisual` par
  `NarrationDescriptor` ; `toStep` produit le descripteur (archétype/famille/icône/
  label/subline) selon le tableau ci-dessus ; `buildSteps`/`massGoldStep` adaptés au
  nouveau format `group`. Helper `familyColor(family)` + `shortLabel`.
- **Modifier** `app/src/anim/NarrationLayer.tsx` — remplacer le `switch(visual.kind)`
  par un rendu à 6 archétypes (`renderSolo`, `renderSourceTarget`, `renderDeath`,
  `renderExchange`, `renderGroup`, `renderAnnounce`) utilisant `EffectMedallion`,
  `SourceChip`, `HeroCard`. Réintroduit des MotiView légers (retire la neutralisation
  statique actuelle).
- **Modifier** `app/src/theme.ts` — ajouter `COLORS.protect`, `COLORS.manip`.

`client-core/labels.ts` : **inchangé** (journal). `useNarration.ts` : **inchangé**.

## Tests

- `app/src/anim/narrate.test.ts` (créer s'il n'existe pas) : pour chaque type
  d'event représentatif, vérifier `archetype`, `family`, `icon`, `label` attendus ;
  `GOLD_CHANGED` sans acteur → `archetype: 'solo'` & `sourceId` absent ; avec acteur
  → `'sourceTarget'` & `sourceId` défini ; `CHARMED` → `subline` contient le nom de
  la cible secondaire ; `massGold` coalescé → `group` avec N `rows`.
- `cd app && npx tsc --noEmit` vert.

## Hors périmètre

- Pas de changement serveur/moteur, pas de nouvel event.
- Pas de réintroduction d'animations lourdes (spring/bounce) — uniquement le
  fade/pop léger validé.
- Le journal texte (`eventText`) et son test restent tels quels.
