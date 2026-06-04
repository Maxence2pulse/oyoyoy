// packages/engine/src/phase-passives.ts
import type { GameState, GameEvent } from './types.js';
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
