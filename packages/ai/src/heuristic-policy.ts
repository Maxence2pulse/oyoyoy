import { enumerateLegalActions, createRng } from '@oye/engine';
import type { GameState, Action } from '@oye/engine';
import type { Policy } from './policy.js';
import { classify } from './info.js';

/**
 * Politique a base de regles, n'utilisant que l'info LEGITIME (`classify` /
 * `factionKnownTo`) plus l'etat PUBLIC (or, vivant, ile, votes). Deterministe :
 * les choix sont departages par tri (or, ordre de table) ; la graine `rng` ne
 * sert qu'au bris d'egalite reellement arbitraire dans le repli (pour eviter des
 * bots 100 % previsibles), de sorte qu'une meme graine produit toujours les
 * memes choix (#34).
 *
 * Equite (#32) : ne lit JAMAIS `player.faction` d'un vivant directement — toute
 * deduction de faction passe par `classify` (encapsule dans info.ts).
 */
export class HeuristicPolicy implements Policy {
  private readonly rng: ReturnType<typeof createRng>;

  constructor(seed: number) {
    this.rng = createRng(seed);
  }

  decide(state: GameState, playerId: string): Action {
    const actions = enumerateLegalActions(state, playerId);
    if (actions.length === 0) {
      throw new Error(`Aucune action legale pour ${playerId}`);
    }
    const picked = this.pick(state, playerId, actions);
    return picked ?? this.fallback(actions);
  }

  /**
   * Repli : prefere une action « passe / decline » s'il en existe (pour ne pas
   * sur-agir) ; sinon prend une action au hasard via `rng` (bris d'egalite
   * arbitraire mais deterministe par graine).
   */
  private fallback(actions: Action[]): Action {
    const passLike = actions.filter(
      (a) =>
        a.type === 'ABILITY_SKIP' ||
        a.type === 'PASSIVE_SKIP' ||
        a.type === 'EQUIPAGE_PASS' ||
        a.type === 'MOINE_SKIP' ||
        a.type === 'MARCHAND_SKIP' ||
        a.type === 'HERITAGE_SKIP' ||
        a.type === 'DEMOISELLE_DECLINE' ||
        (a.type === 'VOTE_DECLARE' && a.willVote === false) ||
        (a.type === 'NAVIGATEUR_DECISION' && a.redraw === false),
    );
    const pool = passLike.length > 0 ? passLike : actions;
    return pool[this.rng.int(pool.length)]!;
  }

  /** Heuristique principale : renvoie l'action choisie, ou null pour deleguer au repli. */
  private pick(state: GameState, me: string, actions: Action[]): Action | null {
    const isEnemy = (id: string): boolean => classify(state, me, id) === 'ENEMY';
    const isAlly = (id: string): boolean => classify(state, me, id) === 'ALLY';
    const isUnknown = (id: string): boolean => classify(state, me, id) === 'UNKNOWN';
    const gold = (id: string): number => state.players.find((p) => p.id === id)?.gold ?? 0;
    /** Tri stable : or decroissant, puis id croissant (deterministe). */
    const byGoldDesc = (a: { targetId: string }, b: { targetId: string }): number =>
      gold(b.targetId) - gold(a.targetId) || a.targetId.localeCompare(b.targetId);
    const byGoldAsc = (a: { targetId: string }, b: { targetId: string }): number =>
      gold(a.targetId) - gold(b.targetId) || a.targetId.localeCompare(b.targetId);

    // 1) Capacites offensives : viser l'ennemi connu le plus riche ; a defaut, ne
    //    pas tirer un allie/inconnu -> repli (SKIP).
    const flib = actions.filter(
      (a): a is Extract<Action, { type: 'FLIBUSTIER_SHOOT' }> => a.type === 'FLIBUSTIER_SHOOT',
    );
    if (flib.length) {
      return flib.filter((a) => isEnemy(a.targetId)).sort(byGoldDesc)[0] ?? null;
    }

    const gov = actions.filter(
      (a): a is Extract<Action, { type: 'GOUVERNEUR_ACTION' }> => a.type === 'GOUVERNEUR_ACTION',
    );
    if (gov.length) {
      const drainEnemy = gov
        .filter((a) => a.mode === 'DRAIN' && a.targetId !== undefined && isEnemy(a.targetId))
        .sort((x, y) => gold(y.targetId!) - gold(x.targetId!) || x.targetId!.localeCompare(y.targetId!))[0];
      const gain = gov.find((a) => a.mode === 'GAIN');
      // Pas d'ennemi a drainer -> prendre le +1 GAIN (toujours profitable).
      return drainEnemy ?? gain ?? null;
    }

    const cano = actions.filter(
      (a): a is Extract<Action, { type: 'CANONNIERE_FIRE' }> => a.type === 'CANONNIERE_FIRE',
    );
    if (cano.length) {
      // Trio maximisant (ennemis connus touches - allies connus touches) ; sinon repli.
      const best = cano
        .map((a) => ({
          a,
          score: a.targetIds.filter(isEnemy).length - a.targetIds.filter(isAlly).length,
        }))
        .sort((x, y) => y.score - x.score)[0];
      return best && best.score > 0 ? best.a : null;
    }

    const vol = actions.filter(
      (a): a is Extract<Action, { type: 'VOLEUSE_STEAL' }> => a.type === 'VOLEUSE_STEAL',
    );
    if (vol.length) {
      // Voler l'ennemi connu le plus riche ; sinon repli (ne pas voler allie/inconnu).
      return (
        vol
          .filter((a) => isEnemy(a.fromId))
          .sort((x, y) => gold(y.fromId) - gold(x.fromId) || x.fromId.localeCompare(y.fromId))[0] ??
        null
      );
    }

    // 2) Soin : allie (ou soi) le plus bas en or.
    const heal = actions.filter(
      (a): a is Extract<Action, { type: 'MEDECIN_HEAL' }> => a.type === 'MEDECIN_HEAL',
    );
    if (heal.length) {
      const allies = heal.filter((a) => a.targetId === me || isAlly(a.targetId));
      return allies.sort(byGoldAsc)[0] ?? heal.find((a) => a.targetId === me) ?? null;
    }

    // 3) Oracle : inspecter un inconnu en priorite (gain d'info maximal).
    const oracle = actions.filter(
      (a): a is Extract<Action, { type: 'ORACLE_INSPECT' }> => a.type === 'ORACLE_INSPECT',
    );
    if (oracle.length) {
      return oracle.find((a) => isUnknown(a.targetId)) ?? oracle[0] ?? null;
    }

    // 4) Cache-Sang : proteger un allie connu (ou soi si propose) ; sinon repli.
    const protect = actions.filter(
      (a): a is Extract<Action, { type: 'CACHE_SANG_PROTECT' }> => a.type === 'CACHE_SANG_PROTECT',
    );
    if (protect.length) {
      return protect.find((a) => a.targetId === me || isAlly(a.targetId)) ?? null;
    }

    // 5) Vote : declarer vouloir voter s'il existe une cible votable ennemie connue.
    const declareYes = actions.find(
      (a): a is Extract<Action, { type: 'VOTE_DECLARE' }> =>
        a.type === 'VOTE_DECLARE' && a.willVote === true,
    );
    if (declareYes) {
      const hasEnemyTarget = state.players.some((p) => p.alive && isEnemy(p.id));
      return hasEnemyTarget ? declareYes : null; // sinon repli -> decline
    }

    const voteTargets = actions.filter(
      (a): a is Extract<Action, { type: 'VOTE_TARGET' }> => a.type === 'VOTE_TARGET',
    );
    if (voteTargets.length) {
      return (
        voteTargets.filter((a) => isEnemy(a.targetId)).sort(byGoldDesc)[0] ??
        voteTargets[0] ??
        null
      );
    }

    const tiebreak = actions.filter(
      (a): a is Extract<Action, { type: 'GOUVERNEUR_TIEBREAK' }> => a.type === 'GOUVERNEUR_TIEBREAK',
    );
    if (tiebreak.length) {
      return tiebreak.find((a) => isEnemy(a.targetId)) ?? tiebreak[0] ?? null;
    }

    // 6) Offres passives reactives.
    const angeRevive = actions.find(
      (a): a is Extract<Action, { type: 'ANGE_GARDIEN_REVIVE' }> => a.type === 'ANGE_GARDIEN_REVIVE',
    );
    if (angeRevive && isAlly(angeRevive.deadId)) return angeRevive;

    const capTake = actions.find(
      (a): a is Extract<Action, { type: 'CAPITAINE_TAKE' }> => a.type === 'CAPITAINE_TAKE',
    );
    if (capTake) return capTake; // prendre de l'or au tueur est toujours bon

    const pvStrike = actions.filter(
      (a): a is Extract<Action, { type: 'PIRATE_VENGEUR_STRIKE' }> =>
        a.type === 'PIRATE_VENGEUR_STRIKE',
    );
    if (pvStrike.length) {
      // Frapper l'ennemi connu le plus riche ; a defaut, le plus riche tout court.
      return (
        pvStrike.filter((a) => isEnemy(a.targetId)).sort(byGoldDesc)[0] ??
        pvStrike.sort(byGoldDesc)[0] ??
        null
      );
    }

    const banquier = actions.find(
      (a): a is Extract<Action, { type: 'BANQUIER_GAIN' }> => a.type === 'BANQUIER_GAIN',
    );
    if (banquier) return banquier; // +1 or : acceptable par defaut

    // 7) Equipage Maudit (mort) : Marque a un ennemi connu, sinon Offrande a un allie connu.
    const marque = actions.filter(
      (a): a is Extract<Action, { type: 'EQUIPAGE_MARQUE' }> => a.type === 'EQUIPAGE_MARQUE',
    );
    const enemyMarque = marque.filter((a) => isEnemy(a.targetId)).sort(byGoldDesc)[0];
    if (enemyMarque) return enemyMarque;

    const offrande = actions.filter(
      (a): a is Extract<Action, { type: 'EQUIPAGE_OFFRANDE' }> => a.type === 'EQUIPAGE_OFFRANDE',
    );
    const allyOffrande = offrande.filter((a) => isAlly(a.targetId)).sort(byGoldAsc)[0];
    if (allyOffrande) return allyOffrande;

    // 8) Heritage : leguer a un allie vivant si possible ; sinon repli (SKIP).
    const bequest = actions.filter(
      (a): a is Extract<Action, { type: 'HERITAGE_BEQUEST' }> => a.type === 'HERITAGE_BEQUEST',
    );
    if (bequest.length) {
      return bequest.find((a) => isAlly(a.receiverId)) ?? null;
    }

    return null; // deleguer au repli
  }
}
