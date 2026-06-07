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
   * Repli : PREFERE une action concrete (qui agit) plutot qu'une action
   * « passe / decline ». On ne se rabat sur le pass que si toutes les actions
   * legales sont du type passe. Bris d'egalite arbitraire via `rng`
   * (deterministe par graine).
   */
  private fallback(actions: Action[]): Action {
    const isPassLike = (a: Action): boolean =>
      a.type === 'ABILITY_SKIP' ||
      a.type === 'PASSIVE_SKIP' ||
      a.type === 'EQUIPAGE_PASS' ||
      a.type === 'MOINE_SKIP' ||
      a.type === 'MARIONNETTISTE_SKIP' ||
      a.type === 'AMIRAL_SKIP' ||
      a.type === 'HERITAGE_SKIP' ||
      a.type === 'DEMOISELLE_DECLINE' ||
      (a.type === 'VOTE_DECLARE' && a.willVote === false) ||
      (a.type === 'NAVIGATEUR_DECISION' && a.redraw === false);
    const acting = actions.filter((a) => !isPassLike(a));
    const pool = acting.length > 0 ? acting : actions;
    return pool[this.rng.int(pool.length)]!;
  }

  /** Heuristique principale : renvoie l'action choisie, ou null pour deleguer au repli. */
  private pick(state: GameState, me: string, actions: Action[]): Action | null {
    const isEnemy = (id: string): boolean => classify(state, me, id) === 'ENEMY';
    const isAlly = (id: string): boolean => classify(state, me, id) === 'ALLY';
    const isUnknown = (id: string): boolean => classify(state, me, id) === 'UNKNOWN';
    /** Allie CONNU (meme faction connue, ou soi). Un inconnu n'est PAS un allie. */
    const isKnownAlly = (id: string): boolean => isAlly(id);
    /** Cible offensive acceptable : ni soi, ni allie connu (ennemi ou inconnu). */
    const isHostileTarget = (id: string): boolean => id !== me && !isKnownAlly(id);
    const gold = (id: string): number => state.players.find((p) => p.id === id)?.gold ?? 0;
    /** Tri stable : or decroissant, puis id croissant (deterministe). */
    const byGoldDesc = (a: { targetId: string }, b: { targetId: string }): number =>
      gold(b.targetId) - gold(a.targetId) || a.targetId.localeCompare(b.targetId);
    const byGoldAsc = (a: { targetId: string }, b: { targetId: string }): number =>
      gold(a.targetId) - gold(b.targetId) || a.targetId.localeCompare(b.targetId);
    /**
     * Choisit une cible offensive parmi `list` : l'ennemi CONNU le plus riche en
     * priorite ; a defaut, la cible hostile (non-soi, non-allie-connu = inconnu)
     * la plus riche. Renvoie null s'il n'existe aucune cible hostile.
     */
    const pickHostile = <T extends { targetId: string }>(list: T[]): T | null => {
      const enemy = list.filter((a) => isEnemy(a.targetId)).sort(byGoldDesc)[0];
      if (enemy) return enemy;
      return list.filter((a) => isHostileTarget(a.targetId)).sort(byGoldDesc)[0] ?? null;
    };

    // 1) Capacites offensives : viser l'ennemi connu le plus riche ; a defaut,
    //    agir sur la cible la plus riche non-soi/non-allie-connu (inconnu inclus).
    const flib = actions.filter(
      (a): a is Extract<Action, { type: 'FLIBUSTIER_SHOOT' }> => a.type === 'FLIBUSTIER_SHOOT',
    );
    if (flib.length) {
      return pickHostile(flib);
    }

    const gov = actions.filter(
      (a): a is Extract<Action, { type: 'GOUVERNEUR_ACTION' }> => a.type === 'GOUVERNEUR_ACTION',
    );
    if (gov.length) {
      // Soustraire 2 a l'ennemi connu le plus riche ; sinon s'offrir 2 or a soi-meme.
      const soustraireEnemy = gov
        .filter((a) => a.card === 'SOUSTRAIRE' && a.targetId !== undefined && isEnemy(a.targetId))
        .sort((x, y) => gold(y.targetId!) - gold(x.targetId!) || x.targetId!.localeCompare(y.targetId!))[0];
      const offrirSelf = gov.find((a) => a.card === 'OFFRIR' && a.targetId === me);
      const anyOffrir = gov.find((a) => a.card === 'OFFRIR');
      return soustraireEnemy ?? offrirSelf ?? anyOffrir ?? null;
    }

    const charmeur = actions.filter(
      (a): a is Extract<Action, { type: 'CHARMEUR_SLEEP' }> => a.type === 'CHARMEUR_SLEEP',
    );
    if (charmeur.length) {
      // Endormir la cible hostile (ennemi connu, sinon inconnu) la plus riche.
      return pickHostile(charmeur);
    }

    const sorciere = actions.filter(
      (a): a is Extract<Action, { type: 'SORCIERE_BEWITCH' }> => a.type === 'SORCIERE_BEWITCH',
    );
    if (sorciere.length) {
      return pickHostile(sorciere);
    }

    const singe = actions.filter(
      (a): a is Extract<Action, { type: 'SINGE_SWAP' }> => a.type === 'SINGE_SWAP',
    );
    if (singe.length) {
      // Echanger son personnage : viser l'adversaire le plus riche (position
      // probablement meilleure). N'importe quelle cible non-soi est legale ici.
      return (
        pickHostile(singe) ??
        singe.filter((a) => a.targetId !== me).sort(byGoldDesc)[0] ??
        singe[0] ??
        null
      );
    }

    const sirene = actions.filter(
      (a): a is Extract<Action, { type: 'SIRENE_CHARM' }> => a.type === 'SIRENE_CHARM',
    );
    if (sirene.length) {
      // Charmer la cible hostile (non-allie) la plus riche. Le voteTargetId est
      // impose par le moteur ; departage : preferer une option dont la cible
      // votee est un ennemi connu, sinon la plus riche.
      const hostile = sirene.filter((a) => isHostileTarget(a.targetId));
      const pool = hostile.length > 0 ? hostile : sirene.filter((a) => a.targetId !== me);
      const withEnemyVote = pool
        .filter((a) => isEnemy(a.voteTargetId))
        .sort((x, y) => gold(y.targetId) - gold(x.targetId) || x.targetId.localeCompare(y.targetId))[0];
      return (
        withEnemyVote ??
        pool.sort((x, y) => gold(y.targetId) - gold(x.targetId) || x.targetId.localeCompare(y.targetId))[0] ??
        null
      );
    }

    const cano = actions.filter(
      (a): a is Extract<Action, { type: 'CANONNIERE_FIRE' }> => a.type === 'CANONNIERE_FIRE',
    );
    if (cano.length) {
      // Trio maximisant (ennemis connus + inconnus touches - allies connus
      // touches) ; tire des score >= 1 (donc aussi sur des inconnus si rien de connu).
      const best = cano
        .map((a) => ({
          a,
          score:
            a.targetIds.filter((id) => isHostileTarget(id)).length -
            a.targetIds.filter((id) => isKnownAlly(id)).length,
        }))
        .sort((x, y) => y.score - x.score)[0];
      return best && best.score >= 1 ? best.a : null;
    }

    const vol = actions.filter(
      (a): a is Extract<Action, { type: 'VOLEUSE_STEAL' }> => a.type === 'VOLEUSE_STEAL',
    );
    if (vol.length) {
      // Voler l'ennemi connu le plus riche ; a defaut la cible hostile (inconnu)
      // la plus riche. Ne jamais voler un allie connu.
      const enemy = vol
        .filter((a) => isEnemy(a.fromId))
        .sort((x, y) => gold(y.fromId) - gold(x.fromId) || x.fromId.localeCompare(y.fromId))[0];
      if (enemy) return enemy;
      return (
        vol
          .filter((a) => a.fromId !== me && !isKnownAlly(a.fromId))
          .sort((x, y) => gold(y.fromId) - gold(x.fromId) || x.fromId.localeCompare(y.fromId))[0] ?? null
      );
    }

    const cuistot = actions.filter(
      (a): a is Extract<Action, { type: 'CUISTOT_DISTRIBUTE' }> => a.type === 'CUISTOT_DISTRIBUTE',
    );
    if (cuistot.length) {
      // Distribuer le de d'or a soi (et/ou allies connus). On choisit l'option
      // legale qui donne le plus a soi ; a defaut, le plus au camp (soi+allies).
      const scoreSelf = (a: Extract<Action, { type: 'CUISTOT_DISTRIBUTE' }>): number =>
        a.allocations[me] ?? 0;
      const scoreCamp = (a: Extract<Action, { type: 'CUISTOT_DISTRIBUTE' }>): number =>
        Object.entries(a.allocations).reduce(
          (acc, [id, amt]) => (id === me || isKnownAlly(id) ? acc + amt : acc),
          0,
        );
      return (
        cuistot
          .slice()
          .sort((x, y) => scoreSelf(y) - scoreSelf(x) || scoreCamp(y) - scoreCamp(x))[0] ?? null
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
      if (hasEnemyTarget) return declareYes;
      // Sans ennemi connu : ne pas payer pour voter -> decline EXPLICITE (le repli
      // prefere desormais agir, on ne peut donc plus s'y reposer pour decliner).
      const declareNo = actions.find(
        (a): a is Extract<Action, { type: 'VOTE_DECLARE' }> =>
          a.type === 'VOTE_DECLARE' && a.willVote === false,
      );
      return declareNo ?? null;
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
      (a): a is Extract<Action, { type: 'ANGE_ABYSSES_REVIVE' }> => a.type === 'ANGE_ABYSSES_REVIVE',
    );
    if (angeRevive && isAlly(angeRevive.deadId)) return angeRevive;

    // Le Croque-Mort retire 2 or : frapper l'ennemi connu le plus riche, sinon le plus riche.
    const croqueStrike = actions.filter(
      (a): a is Extract<Action, { type: 'CROQUE_MORT_STRIKE' }> => a.type === 'CROQUE_MORT_STRIKE',
    );
    if (croqueStrike.length) {
      return (
        croqueStrike.filter((a) => isEnemy(a.targetId)).sort(byGoldDesc)[0] ??
        croqueStrike.sort(byGoldDesc)[0] ??
        null
      );
    }

    const pvStrike = actions.filter(
      (a): a is Extract<Action, { type: 'VENGEUR_STRIKE' }> =>
        a.type === 'VENGEUR_STRIKE',
    );
    if (pvStrike.length) {
      // Frapper l'ennemi connu le plus riche ; a defaut, le plus riche tout court.
      return (
        pvStrike.filter((a) => isEnemy(a.targetId)).sort(byGoldDesc)[0] ??
        pvStrike.sort(byGoldDesc)[0] ??
        null
      );
    }

    // Assassin des Brumes : frappe offensive (les voisins de la victime) -> accepter.
    const assassin = actions.find(
      (a): a is Extract<Action, { type: 'ASSASSIN_BRUMES_STRIKE' }> => a.type === 'ASSASSIN_BRUMES_STRIKE',
    );
    if (assassin) return assassin;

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
