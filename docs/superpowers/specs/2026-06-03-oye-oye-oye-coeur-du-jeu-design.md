# Oye, oye, oye ! — Spec du cœur du jeu

**Date :** 2026-06-03
**Statut :** Design approuvé, en attente de revue finale
**Périmètre :** Sous-projet 1 sur 4 — le cœur jouable de bout en bout.

---

## 1. Vision produit

Application mobile (Expo / React Native) qui **remplace intégralement le matériel physique et le Maître du Jeu** du jeu de société *Oye, oye, oye !*. Les joueurs sont **physiquement autour d'une table**, chacun pose son téléphone devant lui. La discussion, le bluff et les accusations se font **en présentiel** (donc **aucun chat ni vocal in-app**). L'app gère tout le reste : distribution secrète des rôles, narration des phases, appel des personnages, actions de nuit secrètes (sur chaque téléphone), Pièces d'or, votes, conditions de victoire.

On crée / rejoint une partie par **code de salon**. Le serveur est **autoritaire** : il détient la vérité et ne transmet à chaque téléphone que ce que le joueur a le droit de voir — impossible de tricher en inspectant l'appareil.

### Décisions cadrantes (validées)

| Sujet | Décision |
|---|---|
| Rôle de l'app | Multijoueur en ligne, joueurs **co-localisés** autour d'une table |
| Communication | **Aucune** (in-app) — discussion en présentiel |
| Maître du Jeu | **100 % automatisé** (l'app EST le MJ) |
| Vote | **Sur téléphone** (l'app prélève l'or, gère égalités/effets) |
| Pile technique | **Expo/React Native** (client) + **Node + Colyseus** (serveur) |
| IA / bots | **Politique Aléatoire + Politique Heuristique** |
| Effectif | **7 à 26** participants ; les **bots complètent** jusqu'à 7+ (solo = 1 humain + 6 bots) |
| Monétisation | À décider plus tard (archi laissée flexible, sous-projet 3) |

### Découpage du projet (séquencé, hors de ce spec)

1. **Cœur du jeu** *(ce spec)* — moteur + serveur + client + IA : une partie complète et fidèle, du lobby à la victoire.
2. Comptes & persistance — profils, reprise, historique.
3. Monétisation — modèle à trancher, archi déjà flexible.
4. Polish & sortie store — sons, animations, onboarding, assets stores, conformité Apple/Google.

---

## 2. Règles du jeu (source de vérité)

Extraites du livret `data/Règles du jeu.pages`. Résumé fonctionnel — le moteur doit les implémenter à la lettre.

### 2.1 Factions & conditions de victoire

Trois factions ; chaque joueur appartient secrètement à l'une d'elles.

- **Pirates** — gagnent si le **Gouverneur est éliminé**, à condition qu'il reste **au moins un Pirate vivant**.
- **Nobles** — gagnent si **tous les Pirates ET toute l'Écume Sanglante** sont éliminés.
- **Écume Sanglante** — gagnent s'ils sont **les derniers survivants**.

Le Gouverneur est **toujours Noble** et **unique**. La victoire est vérifiée **après chaque mutation d'état** ; dès qu'une condition est remplie, le tour s'interrompt, tout le monde révèle sa faction, fin sans appel.

### 2.2 Pièces d'or (points de vie)

- Les Pièces d'or **sont** les points de vie. Max **7** par joueur ; **Gouverneur max 10**.
- Gagner / perdre de l'or = ajuster la frise. **0 or ⇒ mort** (rejoint l'Équipage Maudit).
- Au départ, chaque joueur place sa pièce sur **la case la plus remplie de sa frise** ⇒ **or de départ = maximum** (7, ou 10 pour le Gouverneur).

### 2.3 Mise en place

Chaque joueur reçoit : 1 **Carte Faction** (secrète), 1 **Carte Personnage** (visible de tous, capacité unique), 1 Pièce d'or de départ. Le joueur Gouverneur prend le plateau spécial Gouverneur. Répartition factions et personnages selon l'effectif (voir §9, données à finaliser).

### 2.4 Déroulement d'un tour — 4 phases

1. **Découverte** — le MJ (l'app) tire **1 Carte Île**, effet immédiat ou jusqu'à la fin du tour. *Cartographe* : pioche 2, en choisit 1, remet l'autre dessous. *Navigateur* : peut payer 1 or pour re-tirer.
2. **Navigation (Jour)** — personnages **actifs de jour** appelés dans l'**ordre fixe**, yeux ouverts.
3. **Silence des Flots (Nuit)** — personnages **actifs de nuit** appelés dans l'ordre fixe, actions secrètes.
4. **Planche (Vote)** — main levée → paiement **1 Pièce d'or** → désignation. Le plus voté « saute de la Planche », est éliminé et révèle sa faction.

> **Le premier tour ne comporte pas de Phase 4** (pas de vote, pour ne pas éliminer trop tôt).

**Ordre d'appel fixe (connu de tous) :**
- **Jour :** Le Charmeur des Typhons → Le Gouverneur → Le Flibustier → Le Médecin de Bord → La Canonnière → Le Cuistot.
- **Nuit :** La Voleuse de Reliques → L'Oracle des Mers → La Sorcière Vaudou → La Sirène → Le Cache-Sang → Le Singe.

Les **personnages passifs** ne sont pas appelés : leurs capacités s'activent **à la volonté du joueur** quand la condition est remplie (interruption), et ils votent en Phase Planche.

### 2.5 La Mort & l'Équipage Maudit

Un personnage meurt s'il tombe à **0 or** ou est envoyé sur la Planche. Il révèle sa faction, retourne son plateau et rejoint l'**Équipage Maudit** (les morts).

**Au-delà — Le Cap des Âmes Perdues :** après chaque Phase Planche, les morts votent **ensemble** une action mineure ; le dernier mort désigne la cible. Actions :
- **Offrande des Abysses** — +1 or à un vivant (jamais deux fois de suite au même).
- **Marque de la Mort** — −1 or à un vivant (ne peut pas le tuer).
- **Échange Obscur** — permute deux Cartes Personnage (hors Gouverneur).
- **Murmure des Profondeurs** — un vivant consulte secrètement la Carte Faction d'un joueur de son choix.

Les morts ne peuvent jamais mentir, mais peuvent brouiller les votes.

### 2.6 Héritage Maudit (personnages offensifs)

Si un personnage **offensif** meurt — **Le Flibustier, La Canonnière, La Voleuse de Reliques** — sa capacité **survit** : il lègue sa Carte Personnage à un autre joueur vivant (de préférence passif). Le receveur cumule sa capacité de base **et** celle du défunt (« Héritage Maudit ») ; le MJ continue d'appeler le personnage défunt, et c'est le porteur qui agit.

### 2.7 Fin de partie

Dès qu'une faction remplit sa condition : tour interrompu, révélation générale, victoire sans appel.

---

## 3. Catalogue des personnages

### 3.1 Actifs — Jour (6)

| Personnage | Capacité (résumé) |
|---|---|
| **Le Charmeur des Typhons** | Endort un personnage : sa capacité est inutilisable ce tour (se réveille pour le vote). Pas deux fois de suite la même cible. |
| **Le Gouverneur** | Immunisé à la Planche, ne vote pas, tranche les égalités. À son tour : soit −2 or à un personnage, soit +1 or à lui-même. Seul perso à 10 PV. |
| **Le Flibustier** *(offensif)* | −3 or à un personnage (n'importe qui, vivant). 1×/tour. |
| **Le Médecin de Bord** | +3 or à un personnage (y compris lui). Excédent au-delà du max perdu. |
| **La Canonnière** *(offensif)* | −1 or à 3 personnages **côte à côte** (placement autour de la table). Pas sur elle-même. |
| **Le Cuistot** | Lance 1d6 ; répartit librement de 1 à 6 or entre les personnages (lui inclus), total = résultat du dé. |

### 3.2 Actifs — Nuit (6)

| Personnage | Capacité (résumé) |
|---|---|
| **La Voleuse de Reliques** *(offensif)* | Vole 2 or à un joueur, les redistribue librement (elle incluse), même tour. |
| **L'Oracle des Mers** | Consulte secrètement la Carte Faction d'un joueur ; partage seulement à l'oral (ou garde). |
| **La Sorcière Vaudou** | Ensorcelle un personnage : le lendemain elle agit à sa place ; l'ensorcelé ne vote pas. Pas deux fois de suite la même cible. |
| **La Sirène** | Envoûte un personnage : il vote comme la Sirène veut (lui coûte 1 or). Pas deux fois de suite la même cible. |
| **Le Cache-Sang** | Protège un personnage la nuit : si condamné à la Planche, protection révélée et **nouveau vote**. Pas deux fois de suite la même cible. |
| **Le Singe** | Échange sa Carte Personnage avec un autre (hors Gouverneur), en secret. Pas deux nuits de suite le même joueur. |

### 3.3 Passifs (14)

| Personnage | Capacité (résumé) |
|---|---|
| **Le Cartographe** | Phase Découverte : pioche 2 Cartes Île, en joue 1, remet l'autre dessous. |
| **Le Pirate Vengeur** | À sa mort : −5 or au personnage de son choix, immédiatement. |
| **La Demoiselle** | Phase Planche : si <1 or, peut voler 1 or à un joueur ayant ≥2 pour payer son vote. |
| **Amiral** | Immunisé aux capacités **et aux votes** de ses deux voisins immédiats. |
| **Le Moine des Récifs** | À tout moment, peut donner autant d'or qu'il veut à un autre joueur. Pas pour empêcher une mort imminente. |
| **Ange Gardien** | Quand un autre joueur meurt à 0 or (hors Planche, hors Gouverneur) : sacrifie 4 or pour le ressusciter à 2 or. Peut y laisser sa propre vie. |
| **Le Marchand** | Phase Navigation : propose de l'or pour échanger sa Carte Personnage ; la cible peut refuser/négocier. S'il obtient l'échange, il peut utiliser la nouvelle capacité ce tour. |
| **La Mendiante** | Début de Navigation : si ≤2 or, reçoit 2 or. |
| **Le Gardien de l'Ancre** | À tout moment, encaisse une perte d'or à la place d'un autre joueur. |
| **Le Croque-Mort** | Chaque fois qu'un joueur meurt à 0 or : +1 or. |
| **Le Banquier** | Si un voisin (gauche/droite) gagne de l'or (hors Carte Île), peut gagner +1 or aussi, mais alors ne vote pas ce tour. |
| **Le Maître de la Poudre** | Quand un joueur perd de l'or, peut dépenser de l'or pour lui en faire perdre autant de plus (**jusqu'à 3**). |
| **Le Navigateur** | Juste après une Carte Île révélée : paie 1 or pour la remettre dessous et en tirer une nouvelle. |
| **Le Capitaine** | Quand un joueur en tue un autre via une capacité : peut lui prendre 1 or, immédiatement. *(Art manquant — voir §9)* |

---

## 4. Cartes Île (~33)

Effet immédiat ou jusqu'à la fin du tour. Le livret référence 33 cartes (`event 1`…`event 33`). Liste extraite (à réconcilier 1:1 avec les images, voir §9) :

**Bénéfiques :** Caverne dorée (le plus pauvre +3, rien si égalité) · Île du Réconfort (≤3 or → +1) · Coffre au trésor (tous +1) · Corne d'abondance (tous gains d'or +1 ce tour) · Île de l'opulence (gains d'or doublés ce tour) · C'est ma tournée ! (vote gratuit ce tour) · Révolte des Flots (si Gouverneur strictement le plus riche : tous les autres +1, Gouverneur −1).

**Néfastes :** Attaque de serpents (tous −1) · Volcan en éruption (tous −2) · Totem de Cupidité (≥6 or → −1) · Crabe géant (le plus riche −2, tous concernés si égalité) · Île du mauvais œil (chaque perte d'or → −1 de plus) · Trésor maudit (personne ne gagne d'or ce tour) · Scorbut (<3 or → pas de capacité ce tour) · Remèdes périmés (le soin du Médecin n'accorde que 1 or) · Tribut de la Planche (voter coûte 2 or) · Œil pour œil (faire perdre de l'or → −1 or en retour).

**Chaos / perturbation :** Île du Singe (le Singe peut aussi permuter l'or de deux joueurs, hors Gouverneur) · Perroquet farceur (tous hors Gouverneur donnent leur Carte Personnage au voisin de gauche) · Triangle des Bermudes (toutes les Cartes Personnage hors Gouverneur mélangées et redistribuées) · Île des Révélations (chacun peut regarder secrètement une Carte Personnage) · Île des Cannibales (vote gratuit pour un sacrifié : pas de capacité ni de vote, et inciblable) · Île du Pacte Maudit (payer 1 or pour utiliser sa capacité, même passive) · Nuit noire (la Navigation se joue yeux fermés).

**Modifient la structure du tour :** Île déserte (aucun effet) · Île du Répit (pas de Phase Planche) · Vents contraires (pas de Navigation, direct à la Nuit) · Échos des Abysses (la Sirène agit 2× ce tour) · Le Kraken est affamé (deux votes de Planche consécutifs en fin de tour).

---

## 5. Architecture technique

Monorepo en **workspaces npm**. Frontières nettes, chaque paquet testable isolément.

```
oye-oye-oye/
├── packages/
│   ├── engine/     # Moteur de règles : TS pur, déterministe, sans réseau/UI
│   ├── content/    # Données partagées : persos, îles, factions, distribution, registre d'assets
│   └── ai/         # Politiques de décision des bots (Aléatoire, Heuristique)
├── server/         # Colyseus : salons, vues par joueur, reconnexion
├── app/            # Expo / React Native : client mince
└── data/           # Assets sources (conservés tels quels) + livret .pages
```

### 5.1 `packages/engine` — le moteur (joyau du produit)

- **TypeScript pur**, aucune dépendance réseau/UI. Forme **réducteur** : `applyAction(state, action) → { state, events }`.
- **Déterministe** : toute aléa passe par un **RNG à graine injectée** (tirage d'îles, dé du Cuistot, distributions, Triangle des Bermudes). → tests reproductibles + rejeu/spectateur futurs.
- État = vérité complète : joueurs (faction, personnage, or, vivant/mort, voisins/ordre de table), phase courante, pointeur `awaitingAction`, Carte Île active, pile de votes, état Équipage Maudit, drapeaux d'effets (endormi, ensorcelé, envoûté, protégé, sacrifié, immunités, modificateurs de tour).
- Expose :
  - `applyAction(state, action)` — valide et applique ; rejette les actions illégales (erreur typée).
  - `enumerateLegalActions(state, playerId)` — **génération des coups légaux** (utilisée par l'IA **et** les tests).
  - `deriveWinner(state)` — vérification des conditions de victoire.
  - `advance(state)` — fait avancer la machine à états jusqu'au prochain `awaitingAction` ou à la fin de partie (résout effets automatiques, appels d'ordre fixe, sauts de phase).
- **Machine à états des phases** : à chaque arrêt, `awaitingAction` pointe un joueur + une **requête d'action typée** (ex. `CHARMEUR_ENDORMIR`, `VOTE_PLANCHE`, `EQUIPAGE_MAUDIT_ACTION`). Les passifs sont des **interruptions** : `enumerateLegalActions` expose l'action passive quand sa condition est remplie.

### 5.2 `packages/content` — données partagées

Définitions statiques importées par l'engine (logique) et le client (affichage) :
- Catalogue des personnages (id, nom, type jour/nuit/passif, faction par défaut s'il y a lieu, métadonnées de capacité).
- Catalogue des Cartes Île (id, nom, catégorie, paramètres d'effet).
- Config factions + **tableaux de répartition** factions/personnages par effectif *(données à finaliser, §9)*.
- **Registre d'assets** : mapping `id → require('...')` **statique** (le bundler RN exige des `require` littéraux ; les chemins-string de l'ancien code ne fonctionnent pas). Les binaires images vivent côté `app/`.

### 5.3 `packages/ai` — bots

- Interface `Policy { decideAction(view: PlayerView, request: ActionRequest, rng): Action }`.
- **`RandomPolicy`** — choisit uniformément parmi `enumerateLegalActions` (filtré sur la `PlayerView` du bot). Sert au **fuzz-testing** massif du moteur.
- **`HeuristicPolicy`** — stratégie à base de règles selon faction/personnage : viser les ennemis présumés, protéger/soigner ses alliés, voter contre les suspects, déclencher les passifs au bon moment, voter l'Équipage Maudit utilement.
- **Frontière anti-triche identique aux humains** : un bot ne décide qu'à partir de sa propre `PlayerView`. Pas d'accès à la vérité complète.

### 5.4 `server/` — Colyseus

- **1 salon Colyseus = 1 partie.** Code de salon court partagé à la table.
- Détient l'état autoritaire de l'engine. Traduit messages client → actions engine via `applyAction`. Appelle `advance` après chaque action.
- **Vues par joueur (`PlayerView`)** : à chaque changement d'état, le serveur dérive pour **chaque** participant une projection filtrée — sa faction seule, ses infos privées (prompts/résultats de nuit, ex. Oracle), et le plateau public (or, vivants/morts, Carte Île, phase, décompte des votes après révélation). **Aucune faction adverse ni Carte Personnage cachée n'est jamais envoyée à un client non autorisé.**
- **Bots côté serveur** : quand `awaitingAction` cible un bot, le serveur invoque sa `Policy` (avec un léger délai temporisé pour lisibilité humaine) et soumet l'action.
- **Reconnexion** : `allowReconnection` ; le client conserve un **jeton de session** pour rejoindre après un verrouillage d'écran. Présence + timeouts sur prompt non répondu.

### 5.5 `app/` — client Expo / React Native

Client **mince** : affiche la `PlayerView`, envoie des intentions. Écrans :
- **Accueil** — Créer / Rejoindre / Règles.
- **Créer une partie** — pseudo, nombre de bots (remplissage jusqu'à 7+), difficulté des bots, lance le salon.
- **Rejoindre** — pseudo + code de salon.
- **Lobby** — liste des participants (humains + bots), prêt, lancement par l'hôte.
- **Partie** — piloté par la phase : plateau public, ma Carte Faction (privée), ma Carte Personnage, mon or, **prompt d'action** quand c'est mon tour, affordance « Utiliser ma capacité » (passifs), interface de vote, vue Équipage Maudit pour les morts.
- **Fin de partie** — révélation des factions, faction gagnante, rejouer.

Conserve l'idée de **reprise de session** (l'ancien `SessionRecoveryScreen` validait le besoin).

---

## 6. Robustesse & cas limites

Couverts par l'engine et testés :
- Chaînes de morts (Pirate Vengeur tuant en mourant ; morts en cascade).
- Attribution de l'Héritage Maudit (choix du receveur, cumul de capacité, appel maintenu).
- Résurrection Ange Gardien (timing : seulement mort par 0 or hors Planche, hors Gouverneur ; auto-sacrifice possible).
- Amiral (immunité capacités **et** votes des deux voisins).
- Sorcière agissant à la place d'autrui ; ensorcelé qui ne vote pas.
- Singe / Perroquet farceur / Triangle des Bermudes (échanges et redistributions de Cartes Personnage hors Gouverneur).
- Cache-Sang (protection révélée → nouveau vote).
- Sirène (vote forcé, coût 1 or, Échos des Abysses = 2 usages).
- Interactions Carte Île × capacités (Scorbut, Trésor maudit, Île du Pacte Maudit, Remèdes périmés, Île de l'opulence/Corne d'abondance sur les gains, etc.).
- Sauts de phase (premier tour sans Planche, Île du Répit, Vents contraires, Le Kraken est affamé = 2 votes).

**Gestion d'erreurs :** action illégale → rejetée par l'engine (validation pure), erreur renvoyée **au seul** client concerné, état inchangé. Déconnexion → reconnexion possible ; prompt non répondu → timeout (l'hôte peut passer / le bot peut suppléer — politique à préciser au plan).

---

## 7. Stratégie de tests

- **Engine (TDD, exhaustif)** : un fichier de test par **personnage** (capacité nominale + cas limites + interactions), par **Carte Île**, par **phase**, et pour les **conditions de victoire**.
- **Parties scriptées « golden »** : déroulés complets, assertions sur l'état final, déterministes via graine RNG.
- **Auto-jeu / fuzz** : harnais lançant des milliers de parties 100 % `RandomPolicy` pour débusquer crashs et états illégaux (invariants : or ∈ [0, max], pas de double-mort, somme cohérente, terminaison garantie).
- **Serveur (intégration)** : **filtrage des vues** (aucune fuite de secret entre clients), reconnexion, présence/timeout, pilotage des bots.
- **Client** : tests de composants légers + vérification manuelle des écrans.

---

## 8. Migration de l'existant

- **Supprimé** : `App.tsx`, `src/` (screens, services, data, utils, components, theme), `server/` (Socket.IO), docs de debug `.md` racine, `scripts/` liés à l'ancienne copie d'assets.
- **Conservé** : `data/` (assets sources + livret `.pages`), `assets/` (icônes/splash app).
- **Réutilisé conceptuellement** : besoin de reprise de session (ancien `SessionRecoveryScreen`), mapping personnage→image.

---

## 9. Données de référence & points ouverts

Le livret a été lu intégralement (PDF `data/Règles du jeu.pdf`, 17 pages). Données chiffrées désormais figées :

### 9.1 Tableau de répartition des Factions (figé)

Nombre de cartes Faction à distribuer selon l'effectif (hors MJ ; le Gouverneur est inclus dans les Nobles, toujours unique).

| Joueurs | Pirates | Nobles | Écume | | Joueurs | Pirates | Nobles | Écume |
|---:|---:|---:|---:|---|---:|---:|---:|---:|
| 7 | 3 | 3 | 1 | | 17 | 6 | 6 | 5 |
| 8 | 3 | 3 | 2 | | 18 | 6 | 7 | 5 |
| 9 | 3 | 4 | 2 | | 19 | 6 | 7 | 6 |
| 10 | 3 | 4 | 3 | | 20 | 7 | 7 | 6 |
| 11 | 4 | 4 | 3 | | 21 | 7 | 8 | 6 |
| 12 | 4 | 5 | 3 | | 22 | 7 | 8 | 7 |
| 13 | 4 | 5 | 4 | | 23 | 8 | 8 | 7 |
| 14 | 5 | 5 | 4 | | 24 | 8 | 9 | 7 |
| 15 | 5 | 6 | 4 | | 25 | 8 | 9 | 8 |
| 16 | 5 | 6 | 5 | | 26 | 9 | 9 | 8 |

### 9.2 Valeurs d'or (figé)

Max **7** par joueur, **10 pour le Gouverneur** ; **or de départ = maximum** (case la plus remplie de la frise).

### 9.3 Points ouverts restants (décisions de design, non bloquants)

1. **Algorithme de distribution des Personnages par effectif.** Le livret précise : à **12** joueurs = les **12 actifs** ; à **>12** = les 12 actifs + des **passifs** (jusqu'à 26 = 12 actifs + 14 passifs, ça tombe juste) ; à **<12** = « sélection équilibrée d'actifs » avec un exemple de **7** pour le minimum (Charmeur, Gouverneur, Flibustier, Médecin, Voleuse, Sirène, Singe). Le livret reste **volontairement souple** pour 8–11 et l'ordre d'ajout des passifs. ⇒ **À définir : une liste de priorité déterministe** (quels actifs ajouter pour 8→11, quels passifs ajouter pour 13→26) à valider avec l'auteur. Contrainte : le Gouverneur est **toujours** distribué.
2. **Composition du deck de Cartes Île.** Le livret décrit **29 effets distincts** ; le dossier d'assets contient **33 images** (`event 1`…`event 33`). ⇒ **À réconcilier** : soit 4 cartes manquent dans le texte, soit le deck physique contient des **doublons** de cartes courantes (probable). Détermine le **nombre d'exemplaires de chaque carte** dans la pioche.
3. **Art manquant : « Le Capitaine »** — fiche présente dans les règles, **aucune image** dans `data/Cartes/Cartes Personnages/` (à produire ou réutiliser un visuel).

### Mapping personnage → image (connu à ce jour)

| Personnage (règles) | Fichier image |
|---|---|
| Le Charmeur des Typhons | `jour/chazrmeurrr 4.png` |
| Le Gouverneur | `jour/gouverneur.png` |
| Le Flibustier | `jour/flibustier 2.png` |
| Le Médecin de Bord | `jour/medecin 3.png` |
| La Canonnière | `jour/cannonière.png` |
| Le Cuistot | `jour/cuistot.png` |
| La Voleuse de Reliques | `nuit/voleuse.png` |
| L'Oracle des Mers | `nuit/oracle.png` |
| La Sorcière Vaudou | `nuit/sorciere vaudou.png` |
| La Sirène | `nuit/sirene.png` |
| Le Cache-Sang | `nuit/cache sang.png` |
| Le Singe | `nuit/singe.png` |
| Le Cartographe | `passifs/cartographe.png` |
| Le Pirate Vengeur | `passifs/pirate vengeur.png` |
| La Demoiselle | `passifs/demoiselle.png` |
| Amiral | `passifs/amiral.png` |
| Le Moine des Récifs | `passifs/moine.png` |
| Ange Gardien | `passifs/ange gardien.png` |
| Le Marchand | `passifs/marchand.png` |
| La Mendiante | `passifs/mendiante.png` |
| Le Gardien de l'Ancre | `passifs/gardien de l'ancre.png` |
| Le Croque-Mort | `passifs/croque mort.png` |
| Le Banquier | `passifs/banquier.png` |
| Le Maître de la Poudre | `passifs/maitre de la poudre.png` |
| Le Navigateur | `passifs/navigateur.png` |
| Le Capitaine | **manquant** |

---

## 10. Définition de « terminé » pour ce spec

Une partie complète et fidèle aux règles se joue de bout en bout :
- Création/rejoint par code de salon, lobby, remplissage par bots jusqu'à 7+.
- Distribution secrète des factions et personnages selon l'effectif.
- Les 4 phases s'enchaînent correctement (avec premier tour sans Planche et toutes les Cartes Île structurelles).
- Toutes les capacités (12 actifs + 14 passifs) implémentées et testées.
- Cartes Île, Équipage Maudit, Héritage Maudit fonctionnels.
- Conditions de victoire détectées, fin de partie avec révélation.
- Secrets jamais fuités entre téléphones (vérifié par test).
- Bots jouables (Aléatoire + Heuristique) ; solo 1 humain + 6 bots possible.
- Reconnexion après verrouillage d'écran.
- Suite de tests verte (engine exhaustif, golden, fuzz, intégration serveur).
