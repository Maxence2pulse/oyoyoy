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
