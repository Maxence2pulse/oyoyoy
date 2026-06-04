import { enumerateLegalActions, createRng } from '@oye/engine';
import type { GameState, Action } from '@oye/engine';
import type { Policy } from './policy.js';

/** Politique aleatoire deterministe : choisit uniformement parmi les actions legales. */
export class RandomPolicy implements Policy {
  private readonly rng: ReturnType<typeof createRng>;

  constructor(seed: number) {
    this.rng = createRng(seed);
  }

  decide(state: GameState, playerId: string): Action {
    const actions = enumerateLegalActions(state, playerId);
    if (actions.length === 0) {
      throw new Error(`Aucune action legale pour ${playerId} (etat incoherent)`);
    }
    return actions[this.rng.int(actions.length)]!;
  }
}
