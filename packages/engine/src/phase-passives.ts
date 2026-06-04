// packages/engine/src/phase-passives.ts
import type { GameState, GameEvent, ActionRequest, Action } from './types.js';
import { changeGold } from './gold.js';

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
    // 'marchand' : branche en Task 6 (placeholder : passer pour l'instant)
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
