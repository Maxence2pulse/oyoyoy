// packages/engine/src/abilities.ts
import type { Action, GameState, GameEvent, PlayerState } from './types.js';
import { lastTargetOf, setLastTarget, contiguousTriosExcluding, pecheurImmuneFrom, nightAudience } from './board.js';
import { changeGold } from './gold.js';
import { enqueueAbilityLossOffers } from './passives.js';
import { isVotableTarget } from './voting.js';
import { DAY_CALL_ORDER, NIGHT_CALL_ORDER } from '@oye/content';

function isActiveCharacter(c: string): boolean {
  return (DAY_CALL_ORDER as readonly string[]).includes(c) || (NIGHT_CALL_ORDER as readonly string[]).includes(c);
}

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

  if (action.type !== 'ABILITY_SKIP') {
    const actor = s.players.find((p) => p.id === action.playerId)!;
    const mods = s.islandMods;
    if (mods?.scorbutThreshold != null && actor.gold < mods.scorbutThreshold) {
      throw new Error('Scorbut : capacite indisponible (or insuffisant)');
    }
    if (mods && mods.abilityGoldCost > 0) {
      if (actor.gold <= mods.abilityGoldCost) throw new Error('Pacte Maudit : or insuffisant pour utiliser la capacite');
      changeGold(s, actor, -mods.abilityGoldCost, events, 'NEUTRAL');
    }
  }

  switch (action.type) {
    case 'ABILITY_SKIP':
      events.push({ type: 'ABILITY_SKIPPED', playerId: action.playerId, character: action.character });
      if (action.character === 'cuistot') s.cuistotRoll = undefined;
      if (action.character === 'medecin') s.medecinPotion = undefined;
      break;
    case 'CHARMEUR_SLEEP': {
      const target = requireTargetable(s, action.playerId, action.targetId);
      if (target.id === action.playerId) throw new Error('Le Charmeur ne peut pas s endormir lui-meme');
      if (lastTargetOf(s, 'charmeur') === target.id) throw new Error('Pas deux fois de suite la meme cible (Charmeur)');
      target.asleep = true;
      setLastTarget(s, 'charmeur', target.id);
      events.push({ type: 'CHARACTER_SLEPT', targetId: target.id, byPlayerId: action.playerId });
      break;
    }
    case 'GOUVERNEUR_ACTION': {
      if (s.islandMods?.gouverneurAmiralDisabled) throw new Error('Mutinerie : le Gouverneur ne peut pas agir ce tour');
      const used = s.governorActionsUsed ?? [];
      if (used.includes(action.card)) throw new Error('Carte Action deja jouee ce cycle (Gouverneur)');
      switch (action.card) {
        case 'SOUSTRAIRE': {
          if (!action.targetId) throw new Error('SOUSTRAIRE requiert une cible');
          const target = requireTargetable(s, action.playerId, action.targetId);
          if (target.id === action.playerId) throw new Error('Le Gouverneur ne se soustrait pas a lui-meme');
          damage(s, action.playerId, target, 2, events);
          break;
        }
        case 'OFFRIR': {
          if (!action.targetId) throw new Error('OFFRIR requiert une cible');
          const target = requireAliveTarget(s, action.targetId); // peut etre lui-meme
          changeGold(s, target, +2, events, 'GAIN', action.playerId);
          break;
        }
        case 'ECHANGER': {
          if (!action.aId || !action.bId) throw new Error('ECHANGER requiert deux joueurs');
          const a = requireAliveTarget(s, action.aId);
          const b = requireAliveTarget(s, action.bId);
          if (a.id === b.id) throw new Error('ECHANGER requiert deux joueurs distincts');
          if (a.character === 'gouverneur' || b.character === 'gouverneur') throw new Error('Le Gouverneur ne peut pas etre echange');
          const tmp = a.character; a.character = b.character; b.character = tmp;
          events.push({ type: 'PERSONA_SWAPPED', playerA: a.id, playerB: b.id });
          break;
        }
      }
      // Marquer la carte jouee ; quand les 3 sont jouees, le cycle se reinitialise.
      const next = [...used, action.card];
      s.governorActionsUsed = next.length >= 3 ? [] : next;
      break;
    }
    case 'FLIBUSTIER_SHOOT': {
      const target = requireTargetable(s, action.playerId, action.targetId);
      if (target.id === action.playerId) throw new Error('Le Flibustier ne se tire pas dessus');
      damage(s, action.playerId, target, 3, events);
      break;
    }
    case 'MEDECIN_HEAL': {
      // Jeton Potion (tire a l'appel) : Remede = +N a un joueur ; Poison = -N a un
      // joueur. Magnitude = 3, plafonnee a medecinCap (Breuvages frelates = 1).
      const potion = s.medecinPotion ?? 'REMEDE';
      const mag = s.islandMods?.medecinCap ?? 3;
      if (potion === 'POISON') {
        const target = requireTargetable(s, action.playerId, action.targetId); // Pecheur voisin immunise
        damage(s, action.playerId, target, mag, events);
      } else {
        const target = requireAliveTarget(s, action.targetId); // soin : pas de garde Pecheur
        changeGold(s, target, +mag, events, 'GAIN', action.playerId);
      }
      s.medecinPotion = undefined;
      break;
    }
    case 'CANONNIERE_FIRE': {
      const valid = contiguousTriosExcluding(s, action.playerId).some(
        (trio) => trio.length === action.targetIds.length && trio.every((id, i) => id === action.targetIds[i]),
      );
      if (!valid) throw new Error('Trio invalide (doit etre 3 sieges contigus vivants, hors Canonniere)');
      for (const id of action.targetIds) {
        if (pecheurImmuneFrom(s, action.playerId, id)) throw new Error('Cible protegee par le Pecheur (voisin immunise)');
      }
      // Le joueur du centre perd 2 or, ses deux voisins perdent 1 or (livret).
      action.targetIds.forEach((id, i) => {
        const amount = i === 1 ? 2 : 1;
        damage(s, action.playerId, s.players.find((p) => p.id === id)!, amount, events);
      });
      break;
    }
    case 'SINGE_SWAP': {
      const target = requireTargetable(s, action.playerId, action.targetId);
      if (target.id === action.playerId) throw new Error('Le Singe ne s echange pas avec lui-meme');
      if (target.character === 'gouverneur') throw new Error('Le Singe ne peut pas echanger avec le Gouverneur');
      if (lastTargetOf(s, 'singe') === target.id) throw new Error('Pas deux nuits de suite le meme joueur (Singe)');
      const me = s.players.find((p) => p.id === action.playerId)!;
      const tmp = me.character; me.character = target.character; target.character = tmp;
      setLastTarget(s, 'singe', target.id);
      events.push({ type: 'PERSONA_SWAPPED', playerA: me.id, playerB: target.id });
      break;
    }
    case 'ORACLE_INSPECT': {
      const target = requireTargetable(s, action.playerId, action.targetId);
      if (target.id === action.playerId) throw new Error('L Oracle ne se consulte pas elle-meme');
      events.push({ type: 'ORACLE_RESULT', playerId: action.playerId, aboutId: target.id, faction: target.faction });
      break;
    }
    case 'VOLEUSE_STEAL': {
      const victim = requireTargetable(s, action.playerId, action.fromId);
      if (victim.id === action.playerId) throw new Error('La Voleuse ne se vole pas elle-meme');
      const stolen = Math.min(2, victim.gold);
      const entries = Object.entries(action.allocations);
      const total = entries.reduce((sum, [, n]) => sum + n, 0);
      if (entries.some(([, n]) => n < 0 || !Number.isInteger(n))) throw new Error('Redistribution invalide');
      if (total !== stolen) throw new Error(`La redistribution (${total}) doit egaler le montant vole (${stolen})`);
      changeGold(s, victim, -stolen, events, 'NEUTRAL', action.playerId);
      for (const [pid, n] of entries) {
        if (n === 0) continue;
        changeGold(s, requireAliveTarget(s, pid), +n, events, 'NEUTRAL', action.playerId);
      }
      break;
    }
    case 'CUISTOT_DISTRIBUTE': {
      if (s.islandMods?.cuistotDisabled) throw new Error('Famine : le Cuistot ne peut pas cuisiner ce tour');
      const roll = s.cuistotRoll ?? 0;
      const poison = s.islandMods?.cuistotPoison ?? false; // Nourriture avariee : le plat fait perdre de l'or
      const entries = Object.entries(action.allocations);
      const total = entries.reduce((sum, [, n]) => sum + n, 0);
      if (entries.some(([, n]) => n < 0 || !Number.isInteger(n))) throw new Error('Repartition Cuistot invalide (entiers >= 0)');
      if (total > roll) throw new Error(`Repartition Cuistot > de (${total} > ${roll})`);
      for (const [pid, n] of entries) {
        if (n === 0) continue;
        const t = requireAliveTarget(s, pid);
        if (poison) changeGold(s, t, -n, events, 'LOSS', action.playerId);
        else changeGold(s, t, +n, events, 'GAIN');
      }
      s.cuistotRoll = undefined;
      break;
    }
    case 'CACHE_SANG_PROTECT': {
      const target = requireTargetable(s, action.playerId, action.targetId);
      if (target.id === action.playerId) throw new Error('Le Cache-Sang ne se protege pas lui-meme');
      if (lastTargetOf(s, 'cache_sang') === target.id) throw new Error('Pas deux fois de suite la meme cible (Cache-Sang)');
      target.protectedBy = action.playerId;
      setLastTarget(s, 'cache_sang', target.id);
      events.push({ type: 'PROTECTED', targetId: target.id, byPlayerId: action.playerId, audience: nightAudience(s, [action.playerId, target.id]) });
      break;
    }
    case 'SIRENE_CHARM': {
      const target = requireTargetable(s, action.playerId, action.targetId);
      if (target.id === action.playerId) throw new Error('La Sirene ne s envoute pas elle-meme');
      if (lastTargetOf(s, 'sirene') === target.id) throw new Error('Pas deux fois de suite la meme cible (Sirene)');
      if (!isVotableTarget(s, target.id, action.voteTargetId)) throw new Error('Cible de vote imposee invalide');
      target.forcedVoteTarget = action.voteTargetId;
      setLastTarget(s, 'sirene', target.id);
      events.push({ type: 'CHARMED', targetId: target.id, voteTargetId: action.voteTargetId, byPlayerId: action.playerId, audience: nightAudience(s, [action.playerId, target.id]) });
      break;
    }
    case 'SORCIERE_BEWITCH': {
      const target = requireTargetable(s, action.playerId, action.targetId);
      if (target.id === action.playerId) throw new Error('La Sorciere ne s ensorcelle pas elle-meme');
      if (lastTargetOf(s, 'sorciere') === target.id) throw new Error('Pas deux fois de suite la meme cible (Sorciere)');
      target.cannotVote = true;
      target.asleep = true;
      setLastTarget(s, 'sorciere', target.id);
      events.push({ type: 'BEWITCHED', targetId: target.id, byPlayerId: action.playerId, audience: nightAudience(s, [action.playerId, target.id]) });
      if (isActiveCharacter(target.character)) {
        // La Sorciere agit a la place de la cible : requete enchainee, sans clore l'appel.
        s.awaiting = { type: 'ABILITY', playerId: target.id, character: target.character, controller: action.playerId };
        return events; // PAS de finishAbilityCall : la chaine cloturera
      }
      break;
    }
  }

  // Secret de la Nuit : les actions des personnages de nuit (Oracle/Sirène/Cache-Sang/
  // Sorcière) sont cachées des non-concernés. CHARMED/PROTECTED/BEWITCHED ont déjà leur
  // audience (acteur+cible+somnambules) ; on couvre ici le reste (ABILITY_SKIPPED, coût
  // du Pacte Maudit). ORACLE_RESULT garde sa confidentialité propre (destinataire seul).
  if ((NIGHT_CALL_ORDER as readonly string[]).includes(action.character)) {
    const aud = nightAudience(s, [action.playerId]);
    for (const e of events) {
      if (e.audience === undefined && e.type !== 'ORACLE_RESULT') e.audience = aud;
    }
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
  const me = req.playerId;
  const actions: Action[] = [{ type: 'ABILITY_SKIP', playerId: me, character: req.character }];
  // Garde Amiral : un voisin immediat ne peut pas le cibler (capacites ET votes).
  const aliveOthers = s.players.filter((p) => p.alive && p.id !== me && !pecheurImmuneFrom(s, me, p.id));

  const actor = s.players.find((p) => p.id === me);
  const mods = s.islandMods;
  const blockedByScorbut = mods?.scorbutThreshold != null && actor != null && actor.gold < mods.scorbutThreshold;
  const blockedByCost = mods != null && mods.abilityGoldCost > 0 && actor != null && actor.gold <= mods.abilityGoldCost;
  if (blockedByScorbut || blockedByCost) return actions; // seulement ABILITY_SKIP
  // Mutinerie : le Gouverneur ne peut pas agir. Famine : le Cuistot ne peut pas cuisiner.
  if (mods?.gouverneurAmiralDisabled && req.character === 'gouverneur') return actions;
  if (mods?.cuistotDisabled && req.character === 'cuistot') return actions;

  switch (req.character) {
    case 'charmeur':
      for (const t of aliveOthers) {
        if (lastTargetOf(s, 'charmeur') === t.id) continue;
        actions.push({ type: 'CHARMEUR_SLEEP', playerId: me, character: 'charmeur', targetId: t.id });
      }
      break;
    case 'gouverneur': {
      const used = s.governorActionsUsed ?? [];
      const alive = s.players.filter((p) => p.alive);
      if (!used.includes('SOUSTRAIRE')) {
        for (const t of aliveOthers) actions.push({ type: 'GOUVERNEUR_ACTION', playerId: me, character: 'gouverneur', card: 'SOUSTRAIRE', targetId: t.id });
      }
      if (!used.includes('OFFRIR')) {
        for (const t of alive) actions.push({ type: 'GOUVERNEUR_ACTION', playerId: me, character: 'gouverneur', card: 'OFFRIR', targetId: t.id });
      }
      if (!used.includes('ECHANGER')) {
        const swappable = alive.filter((p) => p.character !== 'gouverneur');
        for (let i = 0; i < swappable.length; i++) {
          for (let j = i + 1; j < swappable.length; j++) {
            actions.push({ type: 'GOUVERNEUR_ACTION', playerId: me, character: 'gouverneur', card: 'ECHANGER', aId: swappable[i]!.id, bId: swappable[j]!.id });
          }
        }
      }
      break;
    }
    case 'flibustier':
      for (const t of aliveOthers) actions.push({ type: 'FLIBUSTIER_SHOOT', playerId: me, character: 'flibustier', targetId: t.id });
      break;
    case 'medecin': {
      // Poison : un voisin Amiral est immunise ; Remede (soin) : aucune garde.
      const potion = s.medecinPotion ?? 'REMEDE';
      for (const t of s.players.filter((p) => p.alive)) {
        if (potion === 'POISON' && pecheurImmuneFrom(s, me, t.id)) continue;
        actions.push({ type: 'MEDECIN_HEAL', playerId: me, character: 'medecin', targetId: t.id });
      }
      break;
    }
    case 'canonniere':
      for (const trio of contiguousTriosExcluding(s, me)) {
        if (trio.some((id) => pecheurImmuneFrom(s, me, id))) continue; // garde Pecheur : pas de trio touchant le Pecheur voisin
        actions.push({ type: 'CANONNIERE_FIRE', playerId: me, character: 'canonniere', targetIds: trio });
      }
      break;
    case 'cuistot': {
      const roll = s.cuistotRoll ?? 0;
      actions.push({ type: 'CUISTOT_DISTRIBUTE', playerId: me, character: 'cuistot', allocations: { [me]: roll } });
      break;
    }
    case 'voleuse': {
      const victim = aliveOthers[0];
      if (victim) {
        const stolen = Math.min(2, victim.gold);
        actions.push({ type: 'VOLEUSE_STEAL', playerId: me, character: 'voleuse', fromId: victim.id, allocations: stolen > 0 ? { [me]: stolen } : {} });
      }
      break;
    }
    case 'oracle':
      for (const t of aliveOthers) actions.push({ type: 'ORACLE_INSPECT', playerId: me, character: 'oracle', targetId: t.id });
      break;
    case 'singe':
      for (const t of aliveOthers) {
        if (t.character === 'gouverneur') continue;
        if (lastTargetOf(s, 'singe') === t.id) continue;
        actions.push({ type: 'SINGE_SWAP', playerId: me, character: 'singe', targetId: t.id });
      }
      break;
    case 'cache_sang':
      for (const t of aliveOthers) {
        if (lastTargetOf(s, 'cache_sang') === t.id) continue;
        actions.push({ type: 'CACHE_SANG_PROTECT', playerId: me, character: 'cache_sang', targetId: t.id });
      }
      break;
    case 'sorciere':
      for (const t of aliveOthers) {
        if (lastTargetOf(s, 'sorciere') === t.id) continue;
        actions.push({ type: 'SORCIERE_BEWITCH', playerId: me, character: 'sorciere', targetId: t.id });
      }
      break;
    case 'sirene': {
      const victims = aliveOthers.filter((t) => t.character !== 'gouverneur' && lastTargetOf(s, 'sirene') !== t.id);
      for (const victim of victims) {
        const voteTargets = s.players.filter((p) => isVotableTarget(s, victim.id, p.id));
        const v = voteTargets[0];
        if (v) actions.push({ type: 'SIRENE_CHARM', playerId: me, character: 'sirene', targetId: victim.id, voteTargetId: v.id });
      }
      break;
    }
  }
  return actions;
}

/** Inflige une perte d'or a une cible. Gere Oeil pour oeil (riposte sur l'attaquant). */
function damage(s: GameState, attackerId: string, target: PlayerState, amount: number, events: GameEvent[]): void {
  const preGold = target.gold;
  changeGold(s, target, -amount, events, 'LOSS', attackerId);
  const realized = preGold - target.gold;
  if (s.islandMods?.retaliateOnLoss) {
    const attacker = s.players.find((p) => p.id === attackerId);
    if (attacker && attacker.alive && attacker.id !== target.id) changeGold(s, attacker, -1, events, 'LOSS');
  }
  // Empile les offres des passifs reactifs a une perte par capacite (Gardien -> Maitre -> Capitaine).
  enqueueAbilityLossOffers(s, attackerId, target.id, preGold, realized);
}

function requireAliveTarget(s: GameState, targetId: string): PlayerState {
  const t = s.players.find((p) => p.id === targetId);
  if (!t || !t.alive) throw new Error(`Cible invalide ou morte: ${targetId}`);
  return t;
}

/**
 * Comme `requireAliveTarget` mais rejette aussi une cible Amiral immunisee
 * vis-a-vis de l'acteur (un de ses deux voisins immediats). Defense en profondeur
 * pour rester coherent avec la garde de `enumerateAbilityActions`.
 */
function requireTargetable(s: GameState, actorId: string, targetId: string): PlayerState {
  const t = requireAliveTarget(s, targetId);
  if (pecheurImmuneFrom(s, actorId, targetId)) throw new Error('Cible protegee par le Pecheur (voisin immunise)');
  return t;
}
