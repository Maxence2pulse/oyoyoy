// muteStore.ts — État global « son coupé » (musique d'ambiance + SFX).
//
// Store minimal hors-React (module-level + abonnés) lu via useSyncExternalStore,
// pour que le bouton mute, useAmbiance et sfx.ts partagent le MÊME état. Couper
// le son met l'ambiance à 0 et bloque les SFX (cf. setSfxMuted).

import { useSyncExternalStore } from 'react';
import { setSfxMuted } from './sfx';

let muted = false;
const listeners = new Set<() => void>();

function emit(): void {
  setSfxMuted(muted); // propage immédiatement aux SFX
  for (const l of listeners) l();
}

/** Bascule coupé/activé. */
export function toggleMute(): void {
  muted = !muted;
  emit();
}

export function isMuted(): boolean {
  return muted;
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Hook React : renvoie l'état coupé courant (re-render à chaque changement). */
export function useMuted(): boolean {
  return useSyncExternalStore(subscribe, isMuted, isMuted);
}
