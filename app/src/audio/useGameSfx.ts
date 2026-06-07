// useGameSfx.ts — Déclenche un SFX sur chaque temps fort narré + la victoire.
//
// Branché sur la file de narration (useNarration) : à chaque NOUVELLE étape
// (changement d'id), on joue l'effet correspondant à son `visual.kind`. La
// victoire est gérée à part (on la joue une seule fois quand un gagnant apparaît).

import { useEffect, useRef } from 'react';
import type { NarrationStep, NarrationVisual } from '../anim/narrate';
import { playSfx, type SfxName } from './sfx';

/** Associe un visuel de narration à son effet sonore (ou null = silencieux). */
function sfxFor(v: NarrationVisual): SfxName | null {
  switch (v.kind) {
    case 'gold':
      return v.delta > 0 ? 'gold_gain' : v.delta < 0 ? 'gold_loss' : null;
    case 'massGold':
      return 'mass_gold';
    case 'death':
      return 'death';
    case 'revive':
      return 'revive';
    case 'swap':
      return 'swap';
    case 'sleep':
      return 'sleep';
    case 'protect':
      return 'protect';
    case 'bewitch':
      return 'bewitch';
    case 'charm':
      return 'charm';
    case 'voteResult':
      return 'vote';
    case 'phase':
      return 'phase';
    case 'island':
      return 'phase';
    case 'generic':
      return null;
  }
}

export function useGameSfx(current: NarrationStep | null, hasWinner: boolean): void {
  // Évite de rejouer le SFX de l'étape courante à chaque rendu : on retient l'id.
  const lastStepId = useRef<number | null>(null);
  useEffect(() => {
    if (current === null) return;
    if (lastStepId.current === current.id) return;
    lastStepId.current = current.id;
    const name = sfxFor(current.visual);
    if (name) playSfx(name);
  }, [current]);

  // Victoire : une seule fois quand le gagnant est désigné.
  const playedVictory = useRef(false);
  useEffect(() => {
    if (hasWinner && !playedVictory.current) {
      playedVictory.current = true;
      playSfx('victory');
    }
    if (!hasWinner) playedVictory.current = false;
  }, [hasWinner]);
}
