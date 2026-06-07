// packages/engine/src/passives.ts
import type { Action, GameState, GameEvent, PassiveOffer, DeathCause, PlayerState } from './types.js';
import type { CharacterId } from '@oye/content';
import { SPECTRE_IDS } from '@oye/content';
import { changeGold } from './gold.js';
import { neighbors } from './board.js';
import { createRng, roundSeed, ANGE_SALT } from './rng.js';

const PASSIVE_ACTION_TYPES = new Set<Action['type']>([
  'PASSIVE_SKIP', 'VENGEUR_STRIKE', 'ANGE_ABYSSES_REVIVE', 'CROQUE_MORT_STRIKE',
  'MAITRE_POUDRE_SPEND', 'ASSASSIN_BRUMES_STRIKE', 'GARDIEN_ANCRE_ABSORB', 'BANQUIER_GAIN',
  'HERITAGE_BEQUEST', 'HERITAGE_SKIP',
]);

export function isPassiveAction(action: Action): boolean {
  return PASSIVE_ACTION_TYPES.has(action.type);
}

const livingHolder = (s: GameState, id: string): PlayerState | undefined =>
  s.players.find((p) => p.alive && p.id === id);

/**
 * Crochet appele a chaque mort (par 0 or ou Planche), au site de mutation.
 * Empile les offres passives declenchees par la mort et applique les effets
 * deterministes (Croque-Mort).
 */
export function onDeath(s: GameState, deadId: string, cause: DeathCause, events: GameEvent[]): void {
  // Ordre chronologique des morts (pour le « dernier mort » de l'Equipage Maudit).
  s.deathOrder ??= [];
  s.deathOrder.push(deadId);
  s.pendingInterrupts ??= [];
  const dead = s.players.find((p) => p.id === deadId);
  // Le Vengeur : empilement de l'offre de riposte (-4 or a un joueur de son choix).
  if (dead && dead.character === 'vengeur') {
    s.pendingInterrupts.push({ kind: 'VENGEUR', playerId: dead.id });
  }
  // Le Croque-Mort : sur mort par 0 or (hors Planche), chaque porteur vivant (≠ le mort)
  // peut retirer 2 or a un joueur de son choix. Empile apres le Vengeur.
  if (cause === 'ZERO_GOLD') {
    for (const cm of s.players.filter((p) => p.alive && p.character === 'croque_mort' && p.id !== deadId)) {
      s.pendingInterrupts.push({ kind: 'CROQUE_MORT', playerId: cm.id });
    }
  }
  // L'Ange des Abysses : offre de resurrection sur mort par 0 or (hors Gouverneur),
  // a chaque Ange vivant solvable (≥3 or, ≠ le mort). Empile apres le Croque-Mort.
  if (cause === 'ZERO_GOLD' && dead && dead.character !== 'gouverneur') {
    for (const ag of s.players.filter((p) => p.alive && p.character === 'ange_abysses' && p.id !== deadId && p.gold >= 3)) {
      s.pendingInterrupts.push({ kind: 'ANGE_ABYSSES', playerId: ag.id, deadId });
    }
  }
  // Heritage : un Spectre mort (Flibustier, Canonniere) legue sa Carte (apres l'Ange,
  // pour qu'une resurrection annule le besoin de legs). On legue le perso primaire
  // s'il est Spectre, ET chaque perso Spectre herite detenu.
  if (dead) {
    const spectresHeld = [dead.character, ...(dead.inheritedCharacters ?? [])].filter((c) => SPECTRE_IDS.has(c));
    for (const spChar of spectresHeld) {
      s.pendingInterrupts.push({ kind: 'HERITAGE', playerId: dead.id, character: spChar });
    }
  }
}

/**
 * Empile l'offre Banquier si un voisin immediat (gauche/droite) du Banquier a
 * gagne de l'or HORS Carte Ile. Chaque Banquier vivant voisin du gagnant (≠ lui)
 * et n'ayant pas deja opte ce tour (`cannotVote`) recoit une offre ; on evite les
 * doublons d'offre deja en file pour le meme Banquier.
 */
export function enqueueNeighborGainOffer(s: GameState, gainerId: string): void {
  if (s._applyingIsland) return; // gains issus d'un effet d'Ile exclus
  const [left, right] = neighbors(s, gainerId);
  s.pendingInterrupts ??= [];
  for (const b of s.players.filter((p) => p.alive && p.character === 'banquier' && p.id !== gainerId && !p.cannotVote)) {
    if (b.id !== left && b.id !== right) continue;
    // eviter les doublons d'offre deja en file pour ce Banquier
    if (s.pendingInterrupts.some((o) => o.kind === 'BANQUIER' && o.playerId === b.id)) continue;
    s.pendingInterrupts.push({ kind: 'BANQUIER', playerId: b.id, neighborId: gainerId });
  }
}

/**
 * Empile les offres des passifs reactifs a une PERTE causee par une capacite.
 * Ordre d'empilage : Gardien de l'Ancre -> Maitre de la Poudre -> Capitaine.
 * @param preGold or de la victime AVANT le coup ; `realized` la perte effective.
 */
export function enqueueAbilityLossOffers(
  s: GameState, _attackerId: string, victimId: string, preGold: number, realized: number,
): void {
  if (realized <= 0) return;
  const victim = s.players.find((p) => p.id === victimId);
  s.pendingInterrupts ??= [];
  // Gardien de l'Ancre : redirige toute la perte (en PREMIER, avant le Maitre de la Poudre)
  // pour pouvoir l'annuler avant son amplification/exploitation.
  for (const ga of s.players.filter((p) => p.alive && p.character === 'gardien_ancre' && p.id !== victimId)) {
    s.pendingInterrupts.push({ kind: 'GARDIEN_ANCRE', playerId: ga.id, victimId, amount: realized, preGold, lethal: !!victim && !victim.alive });
  }
  // Maitre de la Poudre : amplifie la perte, seulement si la victime a survecu au coup initial.
  if (victim && victim.alive) {
    for (const mp of s.players.filter((p) => p.alive && p.character === 'maitre_poudre' && p.id !== victimId && p.gold > 0)) {
      s.pendingInterrupts.push({ kind: 'MAITRE_POUDRE', playerId: mp.id, victimId });
    }
  }
  // L'Assassin des Brumes : sur une perte subie par la victime, propose de retirer 2 or
  // a ses deux voisins. Une seule fois par tour (pas de doublon d'offre en file).
  if (!s._assassinUsed) {
    for (const as of s.players.filter((p) => p.alive && p.character === 'assassin_brumes' && p.id !== victimId)) {
      if (s.pendingInterrupts.some((o) => o.kind === 'ASSASSIN_BRUMES')) break;
      s.pendingInterrupts.push({ kind: 'ASSASSIN_BRUMES', playerId: as.id, victimId });
    }
  }
}

/**
 * Revalide une offre contre l'etat courant : la cascade a pu l'invalider
 * (porteur mort, victime ressuscitee, etc.). Renvoie false => l'offre est jetee.
 */
export function offerValid(s: GameState, offer: PassiveOffer): boolean {
  switch (offer.kind) {
    case 'VENGEUR':
      // Le Vengeur est mort ; l'offre tient s'il existe au moins une cible vivante.
      return s.players.some((p) => p.alive && p.id !== offer.playerId);
    case 'ANGE_ABYSSES': {
      const ange = s.players.find((p) => p.id === offer.playerId);
      const dead = s.players.find((p) => p.id === offer.deadId);
      // Tient si l'Ange est vivant & solvable (≥3) et que la cible est toujours morte.
      return !!ange && ange.alive && ange.gold >= 3 && !!dead && !dead.alive;
    }
    case 'CROQUE_MORT': {
      const cm = s.players.find((p) => p.id === offer.playerId);
      // Tient si le Croque-Mort vit et qu'il existe au moins une cible vivante (≠ lui).
      return !!cm && cm.alive && s.players.some((p) => p.alive && p.id !== offer.playerId);
    }
    case 'MAITRE_POUDRE': {
      const mp = s.players.find((p) => p.id === offer.playerId);
      const victim = s.players.find((p) => p.id === offer.victimId);
      // Tient si le Maitre est vivant & solvable (or > 0) et que la victime est toujours vivante.
      return !!mp && mp.alive && mp.gold > 0 && !!victim && victim.alive;
    }
    case 'ASSASSIN_BRUMES': {
      const as = s.players.find((p) => p.id === offer.playerId);
      if (!as || !as.alive || s._assassinUsed) return false;
      // Tient s'il existe au moins un voisin vivant de la victime a frapper.
      const [l, r] = neighbors(s, offer.victimId);
      return s.players.some((p) => p.alive && (p.id === l || p.id === r));
    }
    case 'GARDIEN_ANCRE': {
      const ga = s.players.find((p) => p.id === offer.playerId);
      // Tient tant que le Gardien est vivant (il peut absorber meme une perte non mortelle).
      return !!ga && ga.alive;
    }
    case 'BANQUIER': {
      const b = s.players.find((p) => p.id === offer.playerId);
      // Tient si le Banquier vit et n'a pas deja opte (vote encore disponible) ce tour.
      return !!b && b.alive && !b.cannotVote;
    }
    case 'HERITAGE': {
      const dead = s.players.find((p) => p.id === offer.playerId);
      // Tient si le mort est toujours mort (non ressuscite) et qu'il existe un receveur vivant.
      return !!dead && !dead.alive && s.players.some((p) => p.alive && p.id !== offer.playerId);
    }
    // Tous les kinds sont traites : ce defaut n'est jamais atteint (exhaustivite).
    default:
      return false;
  }
}

/** id -> CharacterId du passif (pour les events). */
function passiveCharacter(offer: PassiveOffer): CharacterId {
  switch (offer.kind) {
    case 'VENGEUR': return 'vengeur';
    case 'ANGE_ABYSSES': return 'ange_abysses';
    case 'CROQUE_MORT': return 'croque_mort';
    case 'MAITRE_POUDRE': return 'maitre_poudre';
    case 'ASSASSIN_BRUMES': return 'assassin_brumes';
    case 'GARDIEN_ANCRE': return 'gardien_ancre';
    case 'BANQUIER': return 'banquier';
    case 'HERITAGE': return offer.character;
  }
}

/**
 * Draine la file d'interruptions : jette les offres invalides, et pose
 * awaiting = PASSIVE sur la premiere offre valide. Appelee par `advance`.
 * Ne consomme PAS l'offre (c'est applyPassive qui la depile).
 */
export function drainInterrupts(s: GameState): void {
  const q = s.pendingInterrupts;
  if (!q) return;
  while (q.length > 0) {
    const offer = q[0]!;
    if (!offerValid(s, offer)) { q.shift(); continue; }
    s.awaiting = { type: 'PASSIVE', playerId: offer.playerId, offer };
    return;
  }
}

/**
 * Applique une action passive : valide qu'une offre PASSIVE est attendue de ce
 * joueur, depile l'offre en tete, applique l'effet (ou SKIP), pousse les events.
 * NE draine PAS (c'est `advance` qui re-draine apres).
 */
export function applyPassive(s: GameState, action: Action): GameEvent[] {
  const req = s.awaiting;
  if (!req || req.type !== 'PASSIVE') throw new Error('Aucune capacite passive attendue');
  if (action.playerId !== req.playerId) throw new Error(`Action passive inattendue de ${action.playerId}`);
  const offer = req.offer;
  const events: GameEvent[] = [];
  s.awaiting = null;
  s.pendingInterrupts?.shift(); // retire l'offre en tete (celle qu'on a proposee)

  if (action.type === 'PASSIVE_SKIP') {
    events.push({ type: 'PASSIVE_SKIPPED', passive: passiveCharacter(offer), playerId: offer.playerId });
    return events;
  }

  switch (action.type) {
    case 'VENGEUR_STRIKE': {
      const target = s.players.find((p) => p.id === action.targetId);
      if (!target || !target.alive) throw new Error('Cible invalide (Vengeur)');
      changeGold(s, target, -4, events, 'LOSS', offer.playerId);
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'vengeur', playerId: offer.playerId });
      return events;
    }
    case 'ANGE_ABYSSES_REVIVE': {
      const ange = s.players.find((p) => p.id === offer.playerId)!;
      // deadId lu sur l'Action (type-narrowing propre, vs offer.deadId).
      const dead = s.players.find((p) => p.id === action.deadId);
      if (!dead || dead.alive) throw new Error('Cible deja vivante (Ange des Abysses)');
      if (ange.gold < 3) throw new Error('Or insuffisant (Ange des Abysses)');
      // Resurrection : le ressuscite renait avec autant d'or qu'un jet de de (1-6),
      // plafonne a son maximum. Determinisme : graine par tour + compteur de jets.
      const rollIndex = s._angeRollCount ?? 0;
      s._angeRollCount = rollIndex + 1;
      const roll = createRng(roundSeed(s.rngSeed, s.round, ANGE_SALT) + rollIndex).die(6);
      const revived = Math.min(roll, dead.maxGold);
      dead.alive = true;
      dead.gold = revived;
      events.push({ type: 'PLAYER_REVIVED', playerId: dead.id, byPlayerId: ange.id, gold: revived });
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'ange_abysses', playerId: ange.id });
      changeGold(s, ange, -3, events, 'LOSS'); // peut tuer l'Ange (cascade)
      return events;
    }
    case 'CROQUE_MORT_STRIKE': {
      const cm = s.players.find((p) => p.id === offer.playerId)!;
      const target = s.players.find((p) => p.id === action.targetId);
      if (!target || !target.alive) throw new Error('Cible invalide (Croque-Mort)');
      changeGold(s, target, -2, events, 'LOSS', cm.id); // peut tuer la cible (cascade)
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'croque_mort', playerId: cm.id });
      return events;
    }
    case 'MAITRE_POUDRE_SPEND': {
      const mp = s.players.find((p) => p.id === offer.playerId)!;
      const victim = s.players.find((p) => p.id === action.victimId);
      const k = action.amount;
      if (!Number.isInteger(k) || k < 1 || k > 3) throw new Error('Montant invalide (Maitre de la Poudre)');
      if (mp.gold < k) throw new Error('Or insuffisant (Maitre de la Poudre)');
      if (!victim || !victim.alive) throw new Error('Cible invalide (Maitre de la Poudre)');
      changeGold(s, mp, -k, events, 'NEUTRAL');   // depense du Maitre (non aggravee par l'Ile)
      changeGold(s, victim, -k, events, 'LOSS', mp.id);  // perte infligee a la victime (peut la tuer)
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'maitre_poudre', playerId: mp.id });
      return events;
    }
    case 'ASSASSIN_BRUMES_STRIKE': {
      const as = s.players.find((p) => p.id === offer.playerId)!;
      const [l, r] = neighbors(s, action.victimId);
      s._assassinUsed = true; // 1x/tour, pose avant les pertes
      for (const nid of [l, r]) {
        const n = s.players.find((p) => p.alive && p.id === nid);
        if (n) changeGold(s, n, -2, events, 'LOSS', as.id); // perte directe (peut tuer, cascade des morts)
      }
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'assassin_brumes', playerId: as.id });
      return events;
    }
    case 'GARDIEN_ANCRE_ABSORB': {
      const ga = s.players.find((p) => p.id === offer.playerId)!;
      // amount/preGold ne sont portes que par l'OFFRE (l'Action ne porte que victimId).
      const o = offer as Extract<PassiveOffer, { kind: 'GARDIEN_ANCRE' }>;
      const victim = s.players.find((p) => p.id === o.victimId)!;
      // Restaurer la victime a son or d'avant le coup (ressusciter si le coup l'a tuee).
      // Redirection deliberee : on ecrit l'or directement (ce n'est pas un nouveau gain).
      if (!victim.alive) {
        victim.alive = true;
        victim.gold = o.preGold;
        events.push({ type: 'PLAYER_REVIVED', playerId: victim.id, byPlayerId: ga.id, gold: o.preGold });
      } else {
        const restore = o.preGold - victim.gold;
        if (restore > 0) {
          victim.gold = o.preGold;
          events.push({ type: 'GOLD_CHANGED', playerId: victim.id, delta: restore, gold: victim.gold, byPlayerId: ga.id });
        }
      }
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'gardien_ancre', playerId: ga.id });
      changeGold(s, ga, -o.amount, events, 'LOSS'); // le Gardien encaisse (peut le tuer -> cascade)
      return events;
    }
    case 'BANQUIER_GAIN': {
      const b = s.players.find((p) => p.id === offer.playerId)!;
      b.cannotVote = true;                 // poser AVANT le gain (evite l'auto-re-declenchement via le hook)
      changeGold(s, b, +1, events, 'GAIN');
      events.push({ type: 'PASSIVE_TRIGGERED', passive: 'banquier', playerId: b.id });
      return events;
    }
    case 'HERITAGE_SKIP':
      // Capacite perdue : rien (l'offre est depilee par le socle applyPassive).
      return events;
    case 'HERITAGE_BEQUEST': {
      const receiver = s.players.find((p) => p.id === action.receiverId);
      if (!receiver || !receiver.alive) throw new Error('Receveur invalide (Heritage)');
      if (receiver.id === offer.playerId) throw new Error('Le mort ne se legue pas a lui-meme');
      receiver.inheritedCharacters ??= [];
      if (!receiver.inheritedCharacters.includes(action.character)) receiver.inheritedCharacters.push(action.character);
      events.push({ type: 'HERITAGE_BEQUEATHED', fromId: offer.playerId, toId: receiver.id, character: action.character });
      return events;
    }
    default:
      throw new Error(`Action passive non geree: ${action.type}`);
  }
}

/** Enumere les actions legales pour l'offre PASSIVE courante (toujours SKIP + options). */
export function enumeratePassiveActions(s: GameState): Action[] {
  const req = s.awaiting;
  if (!req || req.type !== 'PASSIVE') return [];
  const me = req.playerId;
  const offer = req.offer;
  const actions: Action[] = [{ type: 'PASSIVE_SKIP', playerId: me }];
  if (offer.kind === 'VENGEUR') {
    for (const t of s.players.filter((p) => p.alive && p.id !== me)) {
      actions.push({ type: 'VENGEUR_STRIKE', playerId: me, targetId: t.id });
    }
  }
  if (offer.kind === 'ANGE_ABYSSES') {
    actions.push({ type: 'ANGE_ABYSSES_REVIVE', playerId: me, deadId: offer.deadId });
  }
  if (offer.kind === 'CROQUE_MORT') {
    for (const t of s.players.filter((p) => p.alive && p.id !== me)) {
      actions.push({ type: 'CROQUE_MORT_STRIKE', playerId: me, targetId: t.id });
    }
  }
  if (offer.kind === 'MAITRE_POUDRE') {
    const mp = s.players.find((p) => p.id === me);
    const maxK = Math.min(3, mp?.gold ?? 0);
    for (let k = 1; k <= maxK; k++) {
      actions.push({ type: 'MAITRE_POUDRE_SPEND', playerId: me, victimId: offer.victimId, amount: k });
    }
  }
  if (offer.kind === 'ASSASSIN_BRUMES') {
    actions.push({ type: 'ASSASSIN_BRUMES_STRIKE', playerId: me, victimId: offer.victimId });
  }
  if (offer.kind === 'GARDIEN_ANCRE') {
    actions.push({ type: 'GARDIEN_ANCRE_ABSORB', playerId: me, victimId: offer.victimId });
  }
  if (offer.kind === 'BANQUIER') {
    actions.push({ type: 'BANQUIER_GAIN', playerId: me });
  }
  if (offer.kind === 'HERITAGE') {
    // Le mort (me) choisit le receveur parmi les vivants (≠ lui), ou passe (legs perdu).
    actions.push({ type: 'HERITAGE_SKIP', playerId: me, character: offer.character });
    for (const r of s.players.filter((p) => p.alive && p.id !== me)) {
      actions.push({ type: 'HERITAGE_BEQUEST', playerId: me, character: offer.character, receiverId: r.id });
    }
  }
  return actions;
}

export { livingHolder };
