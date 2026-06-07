// packages/engine/src/phases.ts
import { ISLANDS, DAY_CALL_ORDER, NIGHT_CALL_ORDER } from '@oye/content';
import { createRng, roundSeed, ISLAND_SALT, CUISTOT_SALT, MEDECIN_SALT } from './rng.js';
import { deriveWinner } from './victory.js';
import { openVote, resolveVoteIfReady } from './voting.js';
import { defaultIslandMods } from './gold.js';
import { drainInterrupts } from './passives.js';
import { hasDead, dernierMort } from './equipage.js';
import {
  applyNavigationStartGains,
  scanNavigationWindows,
  ensureCartoChoice,
  applyRevealedIsland,
} from './phase-passives.js';
import type { GameState, GameEvent, ActionRequest } from './types.js';
import type { CharacterId } from '@oye/content';

/**
 * Fait progresser l'etat jusqu'au prochain point d'attente d'action (awaiting != null),
 * une fin de partie (phase TERMINE), ou le debut d'un nouveau tour pret a etre traverse.
 * Idempotent vis-a-vis des actions : ne consomme jamais d'action joueur, il les attend.
 */
export function advance(state: GameState): GameState {
  const s = clone(state);

  // Boucle jusqu'a un point d'attente ou la fin.
  // Garde-fou anti-boucle infinie.
  const MAX_ADVANCE_STEPS = 1000;
  for (let guard = 0; guard < MAX_ADVANCE_STEPS; guard++) {
    if (s.phase === 'TERMINE' || s.awaiting) return s;

    // Resoudre les interruptions de passifs avant toute progression / victoire.
    if (s.pendingInterrupts && s.pendingInterrupts.length > 0) {
      drainInterrupts(s);
      if (s.awaiting) return s;
    }

    const winner = deriveWinner(s.players);
    if (winner) {
      s.winner = winner;
      s.phase = 'TERMINE';
      s.log.push({ type: 'GAME_OVER', winner });
      return s;
    }

    switch (s.phase) {
      case 'DECOUVERTE': {
        // Revelation interactive de la Carte Ile (effet differe). Sous-machine :
        //   reveal (candidat primaire, SANS effet) -> CARTO (Cartographe choisit
        //   1 parmi 2) -> NAV (Navigateur re-tire payant) -> APPLIED (effet) ->
        //   gains de debut de Navigation -> NAVIGATION.
        // La revelation est faite a l'ouverture du tour (startNextRound pour les
        // tours >=2, ce cas pour le tour 1 via currentIsland===null), afin
        // qu'advance s'arrete sur la Decouverte pour que les joueurs voient la
        // carte avant la Navigation.
        if (s.currentIsland === null) revealPrimaryIsland(s);
        s._islandStage ??= 'CARTO';
        // Etape Cartographe : tire un 2e candidat et laisse choisir.
        if (s._islandStage === 'CARTO') {
          const carto = s.players.find((p) => p.alive && p.character === 'cartographe');
          if (carto) {
            const req = ensureCartoChoice(s); // tire le 2e candidat si besoin
            if (req) { s.awaiting = req; return s; }
          }
          s._islandStage = 'NAV';
        }
        // Etape Navigateur : re-tirage payant AVANT l'application de l'effet.
        if (s._islandStage === 'NAV') {
          const nav = s.players.find((p) => p.alive && p.character === 'navigateur');
          if (nav && nav.gold > 1) { s.awaiting = { type: 'NAVIGATEUR_REDRAW', playerId: nav.id }; return s; }
          s._islandStage = 'APPLIED';
        }
        // Effet applique UNE fois les decisions prises. Jamais re-applique : une
        // fois en 'APPLIED', on appelle applyRevealedIsland puis enter(NAVIGATION)
        // dans la meme passe, donc DECOUVERTE n'est plus re-traversee ce tour. Les
        // re-entrees d'advance apres un awaiting CARTO/NAV reprennent a l'etape
        // courante (return avant d'atteindre APPLIED), sans re-reveler ni re-appliquer.
        if (s._islandStage === 'APPLIED') {
          applyRevealedIsland(s, s.log); // effet de s.currentIsland
          s._islandStage = 'DONE';
        }
        // Une Carte Ile interactive (Megalodon : choix du Capitaine) a pu poser une
        // attente : on s'arrete jusqu'a sa resolution, sans re-appliquer l'effet
        // (l'etape 'DONE' empeche la re-application a la reprise d'advance).
        if (s.awaiting) return s;
        // Gains de debut de Navigation (Mendiante) — sautes si la Navigation
        // n'a pas lieu ce tour (Vents contraires, connu APRES l'effet).
        if (!s.islandMods?.skipNavigation) applyNavigationStartGains(s, s.log);
        enter(s, 'NAVIGATION');
        break;
      }
      case 'NAVIGATION': {
        if (s.islandMods?.skipNavigation) { s._callIndex = 0; s._naviIndex = undefined; enter(s, 'NUIT'); break; }
        // Fenetres de passifs (Moine, Marchand) AVANT l'appel du Jour. Le scan
        // des fenetres (_naviIndex) est independant du scan d'appel (_callIndex).
        // scanNavigationWindows renvoie null une fois les fenetres epuisees.
        const win = scanNavigationWindows(s);
        if (win) { s.awaiting = win; return s; }
        const next = scanCallOrder(s, DAY_CALL_ORDER);
        if (next) { s.awaiting = next; return s; }
        s._callIndex = 0;
        s._naviIndex = undefined;
        enter(s, 'NUIT');
        break;
      }
      case 'NUIT': {
        const next = scanCallOrder(s, NIGHT_CALL_ORDER);
        if (next) { s.awaiting = next; return s; }
        s._callIndex = undefined;
        // Tour 1 : pas de Phase Planche. Ile du Repit : Planche sautee ce tour.
        if (s.round === 1 || s.islandMods?.skipPlanche) {
          startNextRound(s);
          return s; // un nouveau tour est un point d'arret (ile tiree, awaiting null)
        }
        enter(s, 'PLANCHE');
        break;
      }
      case 'PLANCHE': {
        if (!s.vote) {
          openVote(s); // pose awaiting = VOTE_DECLARE du premier votant potentiel
          return s;
        }
        if (resolveVoteIfReady(s)) {
          s._plancheCount = (s._plancheCount ?? 0) + 1;
          // Le Kraken est affame : enchainer une 2e Planche (sans re-tirer de Carte Ile).
          if (s.islandMods?.doublePlanche && s._plancheCount < 2) {
            s.vote = null;
            s._declined = [];
            s._planche_done = false;
            s._planche_tie = undefined;
            openVote(s);
            return s;
          }
          // Equipage Maudit : apres la Planche, le dernier mort joue une action mineure.
          // Une seule fois par tour (_equipageDone), apres la 2e Planche si Kraken.
          if (!s._equipageDone && hasDead(s)) {
            const last = dernierMort(s);
            if (last) { s.awaiting = { type: 'EQUIPAGE_MAUDIT_ACTION', playerId: last }; return s; }
          }
          startNextRound(s);
          return s; // un nouveau tour est un point d'arret (ile tiree, awaiting null)
        }
        return s; // en attente d'actions de vote
      }
    }
  }
  throw new Error('advance: boucle non convergente (bug)');
}

function enter(s: GameState, phase: GameState['phase']): void {
  s.phase = phase;
  s.log.push({ type: 'PHASE_ENTERED', phase, round: s.round });
}

/**
 * Parcourt l'ordre d'appel a partir de `s._callIndex` et renvoie la requete ABILITY
 * pour le premier personnage dont le porteur est vivant et non endormi.
 * Saute les personnages absents, morts ou endormis (en avancant _callIndex).
 * Renvoie null quand l'ordre est epuise.
 */
function scanCallOrder(s: GameState, order: readonly CharacterId[]): ActionRequest | null {
  s._callIndex ??= 0;
  while (s._callIndex < order.length) {
    const charId = order[s._callIndex]!;
    // Le porteur est le vivant dont le perso PRIMAIRE ou HERITE (Heritage Maudit)
    // correspond ; ainsi le perso offensif defunt est appele via son receveur.
    const holder = s.players.find((p) => p.alive && (p.character === charId || (p.inheritedCharacters?.includes(charId) ?? false)));
    if (!holder || holder.asleep) { s._callIndex++; continue; }
    if (charId === 'cuistot' && s.cuistotRoll === undefined) {
      const rng = createRng(roundSeed(s.rngSeed, s.round, CUISTOT_SALT));
      s.cuistotRoll = rng.die(6);
      s.log.push({ type: 'CUISTOT_ROLLED', playerId: holder.id, roll: s.cuistotRoll });
    }
    if (charId === 'medecin' && s.medecinPotion === undefined) {
      const rng = createRng(roundSeed(s.rngSeed, s.round, MEDECIN_SALT));
      s.medecinPotion = rng.int(2) === 0 ? 'REMEDE' : 'POISON';
      s.log.push({ type: 'MEDECIN_POTION', playerId: holder.id, potion: s.medecinPotion });
    }
    return { type: 'ABILITY', playerId: holder.id, character: charId };
  }
  return null;
}

// L'ile du tour est tiree a l'ouverture du tour (startNextRound pour les tours >=2,
// et le cas DECOUVERTE pour le tour 1 via la garde currentIsland===null), afin
// qu'advance s'arrete sur la Decouverte pour que les joueurs voient la carte avant
// la Navigation.
function startNextRound(s: GameState): void {
  s.round += 1;
  // Boussole : passe au prochain joueur VIVANT a gauche (index decroissant).
  if (s.captainSeat !== undefined) {
    const n = s.players.length;
    let seat = s.captainSeat;
    for (let k = 0; k < n; k++) {
      seat = (seat - 1 + n) % n;
      if (s.players[seat]!.alive) break;
    }
    s.captainSeat = seat;
  }
  s.currentIsland = null;
  s.vote = null;
  s._declined = [];
  s._planche_done = false;
  s._planche_tie = undefined;
  s._plancheCount = 0;
  s._equipageDone = false; // l'Equipage Maudit ne joue qu'une fois par tour
  s._callIndex = 0;
  s._naviIndex = undefined;
  s._islandStage = undefined;
  s._islandCandidates = undefined;
  s.cuistotRoll = undefined;
  s.medecinPotion = undefined;
  s._assassinUsed = false;
  s._amiralUsed = false;
  s.pendingInterrupts = [];
  for (const p of s.players) {
    p.asleep = false;
    p.cannotVote = false;
    p.forcedVoteTarget = null;
    p.protectedBy = null;
  }
  s._protectionUsed = false;
  s.islandMods = defaultIslandMods();
  enter(s, 'DECOUVERTE');
  // Le nouveau tour revele immediatement sa Carte Ile (candidat primaire, SANS
  // effet : l'effet est differe apres les decisions Cartographe/Navigateur).
  revealPrimaryIsland(s);
}

/**
 * Tire le candidat primaire (1er tirage RNG du tour, INCHANGE par rapport a
 * l'ancien drawIsland) et pose currentIsland SANS appliquer l'effet. Initialise
 * la sous-machine de revelation interactive (`_islandStage='CARTO'`).
 */
function revealPrimaryIsland(s: GameState): void {
  const rng = createRng(roundSeed(s.rngSeed, s.round, ISLAND_SALT));
  const idx = rng.int(ISLANDS.length);
  const island = ISLANDS[idx]!;
  s.currentIsland = island.id;
  s._islandCandidates = [island.id];
  s.islandMods = defaultIslandMods();
  s._islandStage = 'CARTO';
  s.log.push({ type: 'ISLAND_DRAWN', islandId: island.id });
}

function clone(state: GameState): GameState {
  return structuredClone(state);
}

export type { GameEvent };
