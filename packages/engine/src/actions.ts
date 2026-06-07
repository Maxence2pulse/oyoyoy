// packages/engine/src/actions.ts
import { declareVote, castVote, governorTiebreak, isVotableTarget, applyDemoiselleSteal, applyDemoiselleDecline, applyAmiralRemove, applyAmiralSkip, currentVoters } from './voting.js';
import { applyAbility, isAbilityAction, enumerateAbilityActions } from './abilities.js';
import { applyPassive, isPassiveAction, enumeratePassiveActions } from './passives.js';
import { applyMoine, enumerateMoineActions, applyCartographe, applyNavigateur, applyMarionnettiste, enumerateMarionnettiste } from './phase-passives.js';
import { applyMegalodon, isMegalodonAction } from './island-effects.js';
import { applyEquipage, enumerateEquipageActions } from './equipage.js';
import { advance } from './phases.js';
import type { Action, ApplyResult, GameEvent, GameState } from './types.js';

/**
 * Applique une action joueur a l'etat (immutable : retourne un nouvel etat).
 * Valide que l'action correspond a l'attente courante, puis fait avancer la machine.
 */
export function applyAction(state: GameState, action: Action): ApplyResult {
  const s = structuredClone(state);
  const events: GameEvent[] = [];

  if (isPassiveAction(action)) {
    events.push(...applyPassive(s, action));
  } else if (isPhasePassiveAction(action)) {
    if (action.type === 'MARIONNETTISTE_SKIP' || action.type === 'MARIONNETTISTE_SWAP') {
      events.push(...applyMarionnettiste(s, action));
    } else {
      events.push(...applyMoine(s, action));
    }
  } else if (isAbilityAction(action)) {
    events.push(...applyAbility(s, action));
  } else if (isEquipageAction(action)) {
    events.push(...applyEquipage(s, action));
  } else if (isMegalodonAction(action)) {
    events.push(...applyMegalodon(s, action));
  } else {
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
      case 'AMIRAL_REMOVE':
        events.push(...applyAmiralRemove(s, action.playerId, action.voterId));
        break;
      case 'AMIRAL_SKIP':
        events.push(...applyAmiralSkip(s, action.playerId));
        break;
      case 'DEMOISELLE_STEAL_ACTION':
        events.push(...applyDemoiselleSteal(s, action.playerId, action.fromId));
        break;
      case 'DEMOISELLE_DECLINE':
        events.push(...applyDemoiselleDecline(s, action.playerId));
        break;
      case 'CARTOGRAPHE_PICK':
        events.push(...applyCartographe(s, action.playerId, action.islandId));
        break;
      case 'NAVIGATEUR_DECISION':
        events.push(...applyNavigateur(s, action.playerId, action.redraw));
        break;
    }
  }

  s.log.push(...events);
  const advanced = advance(s);
  return { state: advanced, events };
}

/** Vrai pour les actions des fenetres de passifs de phase (Moine ; futurs Marchand...). */
function isPhasePassiveAction(action: Action): boolean {
  return (
    action.type === 'MOINE_SKIP' ||
    action.type === 'MOINE_GIVE_ACTION' ||
    action.type === 'MARIONNETTISTE_SKIP' ||
    action.type === 'MARIONNETTISTE_SWAP'
  );
}

/** Vrai pour les actions de l'Equipage Maudit (Plan 3d). */
function isEquipageAction(action: Action): boolean {
  return (
    action.type === 'EQUIPAGE_PASS' ||
    action.type === 'EQUIPAGE_OFFRANDE' ||
    action.type === 'EQUIPAGE_MARQUE' ||
    action.type === 'EQUIPAGE_ECHANGE' ||
    action.type === 'EQUIPAGE_MURMURE'
  );
}

/** Enumere les actions legales d'un joueur donne dans l'etat courant (pour l'IA et les tests). */
export function enumerateLegalActions(state: GameState, playerId: string): Action[] {
  const a = state.awaiting;
  if (!a || a.playerId !== playerId) return [];
  if (a.type === 'ABILITY') return enumerateAbilityActions(state);
  if (a.type === 'PASSIVE') return enumeratePassiveActions(state);
  if (a.type === 'MOINE_GIVE') return enumerateMoineActions(state);
  if (a.type === 'MARIONNETTISTE_OFFER') return enumerateMarionnettiste(state);
  if (a.type === 'EQUIPAGE_MAUDIT_ACTION') return enumerateEquipageActions(state);
  if (a.type === 'MEGALODON_CHOICE') {
    return [
      { type: 'MEGALODON_REVEAL', playerId: a.playerId },
      { type: 'MEGALODON_LOSE', playerId: a.playerId },
    ];
  }
  if (a.type === 'AMIRAL_VETO') {
    const me = a.playerId;
    const acts: Action[] = [{ type: 'AMIRAL_SKIP', playerId: me }];
    for (const voterId of currentVoters(state)) acts.push({ type: 'AMIRAL_REMOVE', playerId: me, voterId });
    return acts;
  }

  switch (a.type) {
    case 'VOTE_DECLARE': {
      const voteCost = state.vote?.cost ?? 1;
      const voter = state.players.find((p) => p.id === playerId);
      // Voter exige : assez d'or ET au moins une cible votable. Sans cible
      // (ex. fin de partie : il ne reste que le Gouverneur, immunise a la
      // Planche), declarer willVote menerait a un VOTE_TARGET sans option
      // legale (blocage). On ne propose alors que le refus.
      const hasTarget = state.players.some((p) => isVotableTarget(state, playerId, p.id));
      const canVote = voter !== undefined && voter.gold > voteCost && hasTarget;
      const actions: Action[] = [];
      if (canVote) actions.push({ type: 'VOTE_DECLARE', playerId, willVote: true });
      actions.push({ type: 'VOTE_DECLARE', playerId, willVote: false });
      return actions;
    }
    case 'VOTE_TARGET':
      return state.players
        .filter((p) => isVotableTarget(state, playerId, p.id))
        .map((p) => ({ type: 'VOTE_TARGET' as const, playerId, targetId: p.id }));
    case 'GOUVERNEUR_TIEBREAK': {
      const tie = state._planche_tie ?? [];
      return tie.map((targetId) => ({ type: 'GOUVERNEUR_TIEBREAK', playerId, targetId }));
    }
    case 'DEMOISELLE_STEAL': {
      const me = a.playerId;
      const acts: Action[] = [{ type: 'DEMOISELLE_DECLINE', playerId: me }];
      for (const v of state.players.filter((p) => p.alive && p.id !== me && p.gold >= 2)) {
        acts.push({ type: 'DEMOISELLE_STEAL_ACTION', playerId: me, fromId: v.id });
      }
      return acts;
    }
    case 'CARTOGRAPHE_CHOOSE':
      return a.candidates.map((islandId) => ({ type: 'CARTOGRAPHE_PICK' as const, playerId: a.playerId, islandId }));
    case 'NAVIGATEUR_REDRAW':
      return [
        { type: 'NAVIGATEUR_DECISION', playerId: a.playerId, redraw: false },
        { type: 'NAVIGATEUR_DECISION', playerId: a.playerId, redraw: true },
      ];
  }
}
