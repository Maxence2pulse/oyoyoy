// useAmbiance.ts — Joue une boucle sonore d'ambiance selon la phase affichée.
//
// Les clips (≈60 s, mono) sont issus des ambiances officielles, ré-encodées pour
// l'app. On garde un lecteur par ambiance et on joue celui de la phase courante
// (les autres en pause). PLANCHE réutilise l'ambiance de Navigation (jour).

import { useEffect } from 'react';
import { useAudioPlayer, setAudioModeAsync } from 'expo-audio';
import type { Phase } from '@oye/engine';
import { useMuted } from '../audio/muteStore';

const VOLUME = 0.35; // ambiance discrète, sous la narration

// Autorise la lecture même en mode silencieux (ambiance de fond).
setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});

export function useAmbiance(phase: Phase | null): void {
  const decouverte = useAudioPlayer(require('../../assets/sounds/decouverte.mp3'));
  const navigation = useAudioPlayer(require('../../assets/sounds/navigation.mp3'));
  const nuit = useAudioPlayer(require('../../assets/sounds/nuit.mp3'));
  const muted = useMuted();

  useEffect(() => {
    const players = [decouverte, navigation, nuit];
    const byPhase: Partial<Record<Phase, typeof decouverte>> = {
      DECOUVERTE: decouverte,
      NAVIGATION: navigation,
      NUIT: nuit,
      PLANCHE: navigation,
    };
    const active = phase ? byPhase[phase] ?? null : null;
    for (const p of players) {
      p.loop = true;
      // Mute : on coupe le volume mais on laisse jouer (rétabli sans coupure).
      p.volume = muted ? 0 : VOLUME;
      if (p === active) {
        if (!p.playing) p.play();
      } else if (p.playing) {
        p.pause();
      }
    }
    // Réagit au changement de phase ET de l'état mute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, muted]);
}
