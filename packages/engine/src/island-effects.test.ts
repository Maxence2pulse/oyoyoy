// packages/engine/src/island-effects.test.ts
import { describe, it, expect } from 'vitest';
import { applyIslandEffect, ISLAND_EFFECTS } from './island-effects.js';
import { defaultIslandMods } from './gold.js';
import type { GameState, PlayerState, GameEvent } from './types.js';

function P(id: string, gold = 5): PlayerState {
  return { id, name: id, isBot: false, faction: 'PIRATE', character: 'flibustier', gold, maxGold: 7, alive: true };
}
function gs(players: PlayerState[]): GameState {
  return { players, phase: 'DECOUVERTE', round: 2, awaiting: null, currentIsland: null, vote: null, winner: null, rngSeed: 1, log: [], islandMods: defaultIslandMods() };
}

describe('island-effects (cadre)', () => {
  it('Ile deserte n a aucun effet', () => {
    const s = gs([P('a'), P('b')]);
    const ev: GameEvent[] = [];
    applyIslandEffect(s, 'ile_deserte', ev);
    expect(s.players.map((p) => p.gold)).toEqual([5, 5]);
  });

  it('un handler existe pour chacun des 29 effets', () => {
    const ids = ['caverne_doree','ile_reconfort','coffre_tresor','corne_abondance','ile_opulence','ma_tournee','revolte_flots','attaque_serpents','volcan','totem_cupidite','crabe_geant','mauvais_oeil','tresor_maudit','scorbut','remedes_perimes','tribut_planche','oeil_pour_oeil','ile_singe','perroquet_farceur','triangle_bermudes','ile_revelations','ile_cannibales','pacte_maudit','nuit_noire','ile_deserte','ile_repit','vents_contraires','echos_abysses','kraken_affame'];
    for (const id of ids) expect(typeof ISLAND_EFFECTS[id]).toBe('function');
  });
});
