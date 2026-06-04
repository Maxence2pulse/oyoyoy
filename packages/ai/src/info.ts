// packages/ai/src/info.ts
import type { GameState } from '@oye/engine';
import type { Faction } from '@oye/content';

/**
 * Faction de `aboutId` LEGITIMEMENT connue de `playerId`, ou null.
 * Sources legales :
 *   1. Soi-meme : toujours connu.
 *   2. Joueur mort : faction revelee a la mort (§2.5), visible de tous.
 *   3. Info privee recue dans le journal :
 *        - ORACLE_RESULT  { playerId, aboutId, faction } adresse a `playerId`
 *        - FACTION_PEEKED { playerId, aboutId, faction } adresse a `playerId`
 * N'expose JAMAIS la faction cachee d'un vivant non observe (equite #32).
 * Note : PERSONA_PEEKED revele un PERSONNAGE, pas une faction — ignoré ici.
 */
export function factionKnownTo(
  state: GameState,
  playerId: string,
  aboutId: string,
): Faction | null {
  const about = state.players.find((p) => p.id === aboutId);
  if (!about) return null;

  // Cas 1 : soi-meme
  if (aboutId === playerId) return about.faction;

  // Cas 2 : joueur mort (faction revelee publiquement)
  if (!about.alive) return about.faction;

  // Cas 3 : info privee recue — scan du journal en sens inverse
  // (le plus recent en premier ; les factions ne changent pas, donc ordre sans effet)
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i]!;
    if (
      (e.type === 'ORACLE_RESULT' || e.type === 'FACTION_PEEKED') &&
      e.playerId === playerId &&
      e.aboutId === aboutId
    ) {
      return e.faction;
    }
  }

  return null;
}

/** Relation perçue de `aboutId` vis-à-vis de `playerId`, selon l'info légitimement connue. */
export type Relation = 'ALLY' | 'ENEMY' | 'UNKNOWN';

/**
 * Classifie `aboutId` du point de vue de `playerId` :
 *   - 'ALLY'    : même faction connue (ou soi-même).
 *   - 'ENEMY'   : faction connue différente.
 *   - 'UNKNOWN' : faction inconnue.
 */
export function classify(
  state: GameState,
  playerId: string,
  aboutId: string,
): Relation {
  // Soi-meme est toujours un allie
  if (aboutId === playerId) return 'ALLY';

  const me = state.players.find((p) => p.id === playerId);
  const known = factionKnownTo(state, playerId, aboutId);

  if (!me || known === null) return 'UNKNOWN';
  return known === me.faction ? 'ALLY' : 'ENEMY';
}
