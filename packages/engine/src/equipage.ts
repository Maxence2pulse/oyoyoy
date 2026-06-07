// packages/engine/src/equipage.ts
import type { Action, GameState, GameEvent } from './types.js';
import { applyGoldDelta } from './gold.js';

/** Y a-t-il au moins un joueur mort ? */
export function hasDead(s: GameState): boolean {
  return s.players.some((p) => !p.alive);
}

/** Le dernier mort encore mort (dans l'ordre des morts), ou undefined. */
export function dernierMort(s: GameState): string | undefined {
  const order = s.deathOrder ?? [];
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i]!;
    const p = s.players.find((q) => q.id === id);
    if (p && !p.alive) return id;
  }
  return undefined;
}

export function enumerateEquipageActions(s: GameState): Action[] {
  const req = s.awaiting;
  if (!req || req.type !== 'EQUIPAGE_MAUDIT_ACTION') return [];
  const me = req.playerId;
  const acts: Action[] = [{ type: 'EQUIPAGE_PASS', playerId: me }];
  const living = s.players.filter((p) => p.alive);
  // Offrande : +1 a un vivant, jamais 2x de suite au meme.
  for (const t of living) {
    if (t.id === s._equipageLastOffrande) continue;
    acts.push({ type: 'EQUIPAGE_OFFRANDE', playerId: me, targetId: t.id });
  }
  // Marque : -1 a un vivant ayant >=2 or (ne peut pas tuer).
  for (const t of living) {
    if (t.gold >= 2) acts.push({ type: 'EQUIPAGE_MARQUE', playerId: me, targetId: t.id });
  }
  // Echange Obscur : permuter 2 Cartes Personnage de vivants distincts hors Gouverneur.
  const swappable = living.filter((p) => p.character !== 'gouverneur');
  for (let i = 0; i < swappable.length; i++) {
    for (let j = i + 1; j < swappable.length; j++) {
      acts.push({ type: 'EQUIPAGE_ECHANGE', playerId: me, aId: swappable[i]!.id, bId: swappable[j]!.id });
    }
  }
  // Murmure des Profondeurs : un vivant consulte la faction d'un autre vivant != lui.
  for (const viewer of living) {
    for (const about of living.filter((p) => p.id !== viewer.id)) {
      acts.push({ type: 'EQUIPAGE_MURMURE', playerId: me, viewerId: viewer.id, aboutId: about.id });
    }
  }
  return acts;
}

export function applyEquipage(s: GameState, action: Action): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'EQUIPAGE_MAUDIT_ACTION' || req.playerId !== action.playerId) {
    throw new Error('Action Equipage Maudit inattendue');
  }
  const events: GameEvent[] = [];
  switch (action.type) {
    case 'EQUIPAGE_PASS':
      events.push({ type: 'EQUIPAGE_ACTION', action: 'PASS', playerId: action.playerId });
      break;
    case 'EQUIPAGE_OFFRANDE': {
      const t = s.players.find((p) => p.id === action.targetId);
      if (!t || !t.alive) throw new Error('Cible Offrande invalide');
      if (t.id === s._equipageLastOffrande) throw new Error('Offrande : pas deux fois de suite la meme cible');
      applyGoldDelta(s, t, +1, events, action.playerId);
      s._equipageLastOffrande = t.id;
      events.push({ type: 'EQUIPAGE_ACTION', action: 'OFFRANDE', playerId: action.playerId });
      break;
    }
    case 'EQUIPAGE_MARQUE': {
      const t = s.players.find((p) => p.id === action.targetId);
      if (!t || !t.alive) throw new Error('Cible Marque invalide');
      if (t.gold < 2) throw new Error('Marque : ne peut pas tuer (cible <2 or)');
      applyGoldDelta(s, t, -1, events, action.playerId);
      events.push({ type: 'EQUIPAGE_ACTION', action: 'MARQUE', playerId: action.playerId });
      break;
    }
    case 'EQUIPAGE_ECHANGE': {
      const a = s.players.find((p) => p.id === action.aId);
      const b = s.players.find((p) => p.id === action.bId);
      if (!a || !b || !a.alive || !b.alive || a.id === b.id) throw new Error('Echange Obscur : cibles invalides');
      if (a.character === 'gouverneur' || b.character === 'gouverneur') throw new Error('Echange Obscur : Gouverneur exclu');
      const tmp = a.character; a.character = b.character; b.character = tmp;
      events.push({ type: 'PERSONA_SWAPPED', playerA: a.id, playerB: b.id });
      events.push({ type: 'EQUIPAGE_ACTION', action: 'ECHANGE', playerId: action.playerId });
      break;
    }
    case 'EQUIPAGE_MURMURE': {
      const viewer = s.players.find((p) => p.id === action.viewerId);
      const about = s.players.find((p) => p.id === action.aboutId);
      if (!viewer || !viewer.alive) throw new Error('Murmure : viewer invalide');
      if (!about || !about.alive || about.id === viewer.id) throw new Error('Murmure : cible invalide');
      events.push({ type: 'FACTION_PEEKED', playerId: viewer.id, aboutId: about.id, faction: about.faction });
      events.push({ type: 'EQUIPAGE_ACTION', action: 'MURMURE', playerId: action.playerId });
      break;
    }
    default:
      throw new Error(`Action Equipage non geree: ${action.type}`);
  }
  s._equipageDone = true;
  s.awaiting = null;
  return events;
}
