// packages/engine/src/phase-passives.ts
import { ISLANDS } from '@oye/content';
import type { GameState, GameEvent, ActionRequest, Action } from './types.js';
import { changeGold, defaultIslandMods } from './gold.js';
import { createRng, roundSeed, ISLAND_SALT } from './rng.js';
import { applyIslandEffect } from './island-effects.js';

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

// ---------------------------------------------------------------------------
// Fenetres de passifs a l'entree de Navigation (Moine, Marchand)
// ---------------------------------------------------------------------------

/** Personnages a fenetre interactive a l'entree de Navigation, dans l'ordre. */
const NAVI_WINDOW_ORDER = ['moine', 'marionnettiste'] as const;

/**
 * Parcourt les fenetres de passifs Navigation a partir de `s._naviIndex` et
 * renvoie la requete pour le premier porteur vivant, ou null si epuise.
 * Le scan des fenetres (`_naviIndex`) est independant du scan d'appel
 * Jour/Nuit (`_callIndex`).
 */
export function scanNavigationWindows(s: GameState): ActionRequest | null {
  s._naviIndex ??= 0;
  while (s._naviIndex < NAVI_WINDOW_ORDER.length) {
    const charId = NAVI_WINDOW_ORDER[s._naviIndex]!;
    const holder = s.players.find((p) => p.alive && p.character === charId);
    if (!holder) { s._naviIndex++; continue; }
    if (charId === 'moine') return { type: 'MOINE_GIVE', playerId: holder.id };
    if (charId === 'marionnettiste') return { type: 'MARIONNETTISTE_OFFER', playerId: holder.id };
    s._naviIndex++;
  }
  return null;
}

/** Avance le scan des fenetres Navigation apres resolution d'une fenetre. */
export function finishNavigationWindow(s: GameState): void {
  s._naviIndex = (s._naviIndex ?? 0) + 1;
  s.awaiting = null;
}

// ---------------------------------------------------------------------------
// Moine des Recifs : don d'or a un autre joueur (fenetre Navigation)
// ---------------------------------------------------------------------------

/**
 * Enumere les actions legales du Moine : passer, ou donner a chaque beneficiaire
 * vivant distinct de lui. Ne liste qu'UNE action representative par beneficiaire
 * (montant = tout l'or du Moine) ; `applyMoine` accepte n'importe quel montant
 * valide 0..gold (l'UI/IA choisit le montant exact).
 */
export function enumerateMoineActions(s: GameState): Action[] {
  const req = s.awaiting;
  if (!req || req.type !== 'MOINE_GIVE') return [];
  const me = req.playerId;
  const moine = s.players.find((p) => p.id === me);
  const actions: Action[] = [{ type: 'MOINE_SKIP', playerId: me }];
  if (!moine || moine.gold <= 0) return actions;
  for (const t of s.players.filter((p) => p.alive && p.id !== me)) {
    // Une action representative par beneficiaire : donner tout l'or du Moine.
    actions.push({ type: 'MOINE_GIVE_ACTION', playerId: me, targetId: t.id, amount: moine.gold });
  }
  return actions;
}

/**
 * Applique la decision du Moine : transfert NEUTRAL (non modifie par l'Ile) du
 * Moine vers le beneficiaire, ou passer. amount=0 est autorise (equivaut a passer).
 * Cloture la fenetre via finishNavigationWindow.
 */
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
    changeGold(s, target, +action.amount, events, 'NEUTRAL', moine.id);
    events.push({ type: 'PASSIVE_TRIGGERED', passive: 'moine', playerId: moine.id });
  }
  finishNavigationWindow(s);
  return events;
}

// ---------------------------------------------------------------------------
// Marionnettiste : echange unilateral de 2 joueurs a or EGAL + vol 1 (fenetre Navigation)
// ---------------------------------------------------------------------------
//
// Elle echange les Cartes Personnage de deux joueurs (hors elle, hors Gouverneur)
// possedant EXACTEMENT le meme nombre d'or, puis vole 1 or a l'un d'eux. L'echange
// a lieu AVANT le scan du Jour (`_callIndex` encore a 0), donc les nouveaux porteurs
// sont appeles ce tour. Action unilaterale (pas de consentement). 1x/tour.

/** Toutes les paires {a,b} de joueurs vivants a or egal, hors la Marionnettiste et le Gouverneur. */
function equalGoldPairs(s: GameState, meId: string): Array<[string, string]> {
  const cand = s.players.filter((p) => p.alive && p.id !== meId && p.character !== 'gouverneur');
  const pairs: Array<[string, string]> = [];
  for (let i = 0; i < cand.length; i++) {
    for (let j = i + 1; j < cand.length; j++) {
      if (cand[i]!.gold === cand[j]!.gold) pairs.push([cand[i]!.id, cand[j]!.id]);
    }
  }
  return pairs;
}

/**
 * Enumere les actions de la Marionnettiste : passer, ou pour chaque paire a or egal,
 * un echange volant 1 or a l'un OU l'autre des deux joueurs.
 */
export function enumerateMarionnettiste(s: GameState): Action[] {
  const req = s.awaiting;
  if (!req || req.type !== 'MARIONNETTISTE_OFFER') return [];
  const me = req.playerId;
  const acts: Action[] = [{ type: 'MARIONNETTISTE_SKIP', playerId: me }];
  for (const [a, b] of equalGoldPairs(s, me)) {
    acts.push({ type: 'MARIONNETTISTE_SWAP', playerId: me, aId: a, bId: b, stealFromId: a });
    acts.push({ type: 'MARIONNETTISTE_SWAP', playerId: me, aId: a, bId: b, stealFromId: b });
  }
  return acts;
}

/**
 * Applique la decision de la Marionnettiste : SKIP clot la fenetre ; SWAP valide
 * deux joueurs distincts (vivants, != elle, != Gouverneur, or egal), echange leurs
 * Cartes Personnage puis vole 1 or a `stealFromId` (vers la Marionnettiste).
 */
export function applyMarionnettiste(s: GameState, action: Action): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'MARIONNETTISTE_OFFER' || req.playerId !== action.playerId) throw new Error('Action Marionnettiste inattendue');
  const events: GameEvent[] = [];
  if (action.type === 'MARIONNETTISTE_SKIP') { finishNavigationWindow(s); return events; }
  if (action.type !== 'MARIONNETTISTE_SWAP') throw new Error('Action Marionnettiste invalide');
  const me = s.players.find((p) => p.id === action.playerId)!;
  const a = s.players.find((p) => p.id === action.aId);
  const b = s.players.find((p) => p.id === action.bId);
  if (!a || !b || !a.alive || !b.alive || a.id === b.id) throw new Error('Joueurs invalides (Marionnettiste)');
  if (a.id === me.id || b.id === me.id) throw new Error('La Marionnettiste ne s echange pas elle-meme');
  if (a.character === 'gouverneur' || b.character === 'gouverneur') throw new Error('Le Gouverneur ne peut pas etre echange');
  if (a.gold !== b.gold) throw new Error('Les deux joueurs doivent avoir le meme nombre d or');
  if (action.stealFromId !== a.id && action.stealFromId !== b.id) throw new Error('Le vol doit cibler l un des deux joueurs');
  // Echange des Cartes Personnage.
  const tmp = a.character; a.character = b.character; b.character = tmp;
  events.push({ type: 'PERSONA_SWAPPED', playerA: a.id, playerB: b.id });
  // Vol de 1 or (vers la Marionnettiste), transfert NEUTRAL.
  const victim = s.players.find((p) => p.id === action.stealFromId)!;
  const stolen = Math.min(1, victim.gold);
  if (stolen > 0) {
    changeGold(s, victim, -stolen, events, 'NEUTRAL', me.id);
    changeGold(s, me, +stolen, events, 'NEUTRAL');
  }
  events.push({ type: 'PASSIVE_TRIGGERED', passive: 'marionnettiste', playerId: me.id });
  finishNavigationWindow(s);
  return events;
}

// ---------------------------------------------------------------------------
// Cartographe + Navigateur : revelation d'Ile interactive (effet differe)
// ---------------------------------------------------------------------------
//
// La revelation primaire (1er tirage RNG) est faite par `revealPrimaryIsland`
// dans phases.ts. Les candidats supplementaires (2e candidat du Cartographe,
// re-tirage du Navigateur) sont des tirages SUIVANTS du MEME flux RNG du tour
// (`roundSeed(rngSeed, round, ISLAND_SALT)`). Comme `applyAction` clone l'etat
// a chaque action (frontiere `awaiting`), on ne peut pas conserver l'objet Rng :
// on le recree et on REJOUE `_islandCandidates.length` tirages deja consommes
// pour repositionner le flux, puis on tire le suivant. C'est donc deterministe
// et reproductible a travers les `awaiting`.

/** Tire un nouveau candidat d'Ile distinct des deja-tires, de maniere deterministe. */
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

/**
 * Etape Cartographe : garantit qu'un 2e candidat distinct est tire et persiste,
 * puis renvoie la requete de choix (2 candidats). Renvoie null sans Cartographe.
 */
export function ensureCartoChoice(
  s: GameState,
): { type: 'CARTOGRAPHE_CHOOSE'; playerId: string; candidates: string[] } | null {
  const carto = s.players.find((p) => p.alive && p.character === 'cartographe');
  if (!carto) return null;
  s._islandCandidates ??= s.currentIsland ? [s.currentIsland] : [];
  if (s._islandCandidates.length < 2) {
    s._islandCandidates.push(drawCandidate(s));
  }
  return { type: 'CARTOGRAPHE_CHOOSE', playerId: carto.id, candidates: [...s._islandCandidates] };
}

/**
 * Applique l'effet de l'Ile courante (reinitialise islandMods puis effet).
 * Appelee UNE seule fois par tour, quand `_islandStage === 'APPLIED'`.
 */
export function applyRevealedIsland(s: GameState, events: GameEvent[]): void {
  s.islandMods = defaultIslandMods();
  applyIslandEffect(s, s.currentIsland!, events);
}

/** Applique le choix du Cartographe : valide l'id, pose currentIsland, passe en NAV. */
export function applyCartographe(s: GameState, playerId: string, islandId: string): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'CARTOGRAPHE_CHOOSE' || req.playerId !== playerId) {
    throw new Error('Choix Cartographe inattendu');
  }
  if (!req.candidates.includes(islandId)) throw new Error('Carte choisie hors candidats');
  s.currentIsland = islandId;
  s._islandStage = 'NAV';
  s.awaiting = null;
  return [{ type: 'ISLAND_CHOSEN', islandId, byPlayerId: playerId }];
}

/**
 * Applique la decision du Navigateur : s'il re-tire (redraw), il paie 1 or
 * (NEUTRAL, ne peut le tuer car gold>1 garanti) et tire un nouveau candidat ;
 * sinon l'Ile courante est conservee. Passe ensuite en APPLIED.
 */
export function applyNavigateur(s: GameState, playerId: string, redraw: boolean): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'NAVIGATEUR_REDRAW' || req.playerId !== playerId) {
    throw new Error('Decision Navigateur inattendue');
  }
  const nav = s.players.find((p) => p.id === playerId)!;
  const events: GameEvent[] = [];
  if (redraw) {
    if (nav.gold <= 1) throw new Error('Or insuffisant pour re-tirer (Navigateur)');
    changeGold(s, nav, -1, events, 'NEUTRAL');
    const fresh = drawCandidate(s);
    s._islandCandidates = [...(s._islandCandidates ?? []), fresh];
    s.currentIsland = fresh;
    events.push({ type: 'ISLAND_REDRAWN', islandId: fresh, byPlayerId: playerId });
  }
  s._islandStage = 'APPLIED';
  s.awaiting = null;
  return events;
}
