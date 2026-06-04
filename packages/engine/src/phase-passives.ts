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
const NAVI_WINDOW_ORDER = ['moine', 'marchand'] as const; // marchand branche en Task 6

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
    if (charId === 'marchand') return { type: 'MARCHAND_OFFER', playerId: holder.id };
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
    changeGold(s, target, +action.amount, events, 'NEUTRAL');
    events.push({ type: 'PASSIVE_TRIGGERED', passive: 'moine', playerId: moine.id });
  }
  finishNavigationWindow(s);
  return events;
}

// ---------------------------------------------------------------------------
// Marchand : echange de Carte Personnage negocie (fenetre Navigation)
// ---------------------------------------------------------------------------
//
// Deux etapes : (a) le Marchand designe une cible + un montant offert, ou passe
// (MARCHAND_OFFER) ; (b) la cible accepte/refuse (MARCHAND_RESPOND, posee a la
// CIBLE). Si accepte : transfert d'or NEUTRAL (Marchand -> cible) + echange des
// Cartes Personnage. L'echange a lieu AVANT le scan du Jour (`_callIndex` encore
// a 0), donc le Marchand portant la nouvelle carte est appele normalement ce tour.
// Le Gouverneur n'est pas echangeable (comme pour le Singe).

/**
 * Enumere les actions du Marchand : passer, ou proposer un echange a chaque cible
 * vivante != lui et != Gouverneur. Une action representative par cible (montant
 * min(1, son or)) ; `applyMarchandOffer` accepte tout montant valide 0..son or.
 */
export function enumerateMarchandOffer(s: GameState): Action[] {
  const req = s.awaiting;
  if (!req || req.type !== 'MARCHAND_OFFER') return [];
  const me = req.playerId;
  const m = s.players.find((p) => p.id === me);
  const acts: Action[] = [{ type: 'MARCHAND_SKIP', playerId: me }];
  if (!m) return acts;
  for (const t of s.players.filter((p) => p.alive && p.id !== me && p.character !== 'gouverneur')) {
    acts.push({ type: 'MARCHAND_PROPOSE', playerId: me, targetId: t.id, amount: Math.min(1, m.gold) });
  }
  return acts;
}

/** Enumere la reponse de la cible : accepter ou refuser l'echange. */
export function enumerateMarchandRespond(s: GameState): Action[] {
  const req = s.awaiting;
  if (!req || req.type !== 'MARCHAND_RESPOND') return [];
  return [
    { type: 'MARCHAND_ANSWER', playerId: req.playerId, accept: true },
    { type: 'MARCHAND_ANSWER', playerId: req.playerId, accept: false },
  ];
}

/**
 * Applique l'offre du Marchand : SKIP cloture la fenetre ; PROPOSE valide la cible
 * (vivante, != lui, != Gouverneur) et le montant (0..son or), enregistre l'offre
 * et pose la requete MARCHAND_RESPOND a la CIBLE.
 */
export function applyMarchandOffer(s: GameState, action: Action): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'MARCHAND_OFFER' || req.playerId !== action.playerId) throw new Error('Offre Marchand inattendue');
  if (action.type === 'MARCHAND_SKIP') { finishNavigationWindow(s); return []; }
  if (action.type !== 'MARCHAND_PROPOSE') throw new Error('Action Marchand invalide');
  const m = s.players.find((p) => p.id === action.playerId)!;
  const target = s.players.find((p) => p.id === action.targetId);
  if (!target || !target.alive || target.id === m.id) throw new Error('Cible d echange invalide (Marchand)');
  if (target.character === 'gouverneur') throw new Error('Le Gouverneur ne s echange pas');
  if (!Number.isInteger(action.amount) || action.amount < 0 || action.amount > m.gold) throw new Error('Montant invalide (Marchand)');
  s._marchandOffer = { marchandId: m.id, targetId: target.id, amount: action.amount };
  s.awaiting = { type: 'MARCHAND_RESPOND', playerId: target.id, fromId: m.id, amount: action.amount };
  return [];
}

/**
 * Applique la reponse de la cible : si elle accepte, transfert d'or NEUTRAL puis
 * echange des Cartes Personnage (PERSONA_TRADED) ; sinon TRADE_REFUSED, aucun
 * echange. Dans les deux cas, clot la fenetre Marchand en avancant `_naviIndex`
 * (la fenetre etait indexee sur le Marchand, pas sur la cible qui repond).
 */
export function applyMarchandAnswer(s: GameState, action: Action): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'MARCHAND_RESPOND' || req.playerId !== action.playerId) throw new Error('Reponse Marchand inattendue');
  if (action.type !== 'MARCHAND_ANSWER') throw new Error('Action de reponse invalide');
  const offer = s._marchandOffer!;
  const m = s.players.find((p) => p.id === offer.marchandId)!;
  const target = s.players.find((p) => p.id === offer.targetId)!;
  const events: GameEvent[] = [];
  if (action.accept) {
    if (offer.amount > 0) {
      changeGold(s, m, -offer.amount, events, 'NEUTRAL');
      changeGold(s, target, +offer.amount, events, 'NEUTRAL');
    }
    const tmp = m.character; m.character = target.character; target.character = tmp;
    events.push({ type: 'PERSONA_TRADED', marchandId: m.id, targetId: target.id, amount: offer.amount });
  } else {
    events.push({ type: 'TRADE_REFUSED', marchandId: m.id, targetId: target.id });
  }
  delete s._marchandOffer;
  // La fenetre Marchand est close ; on rend la main a la machine de Navigation.
  // `_naviIndex` pointe sur 'marchand' : avancer apres la fenetre.
  s.awaiting = null;
  s._naviIndex = (s._naviIndex ?? 0) + 1;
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
