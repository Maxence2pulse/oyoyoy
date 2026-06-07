// sfx.ts — Gestionnaire d'effets sonores (one-shot), déclenchables impérativement.
//
// Contrairement à l'ambiance (boucle longue par phase, cf. useAmbiance), ce sont
// de courts SFX synthétisés (≈2–4 Ko) joués sur les temps forts : or gagné/perdu,
// mort, sort, vote, victoire, tap UI… On crée chaque lecteur à la 1re demande
// (lazy) puis on le réutilise (seekTo(0)+play pour rejouer). AUCUN emoji ici :
// purement audio. Volume au-dessus de l'ambiance pour bien ressortir.

import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

export type SfxName =
  | 'gold_gain'
  | 'gold_loss'
  | 'mass_gold'
  | 'death'
  | 'revive'
  | 'swap'
  | 'sleep'
  | 'protect'
  | 'bewitch'
  | 'charm'
  | 'vote'
  | 'phase'
  | 'victory'
  | 'tap';

// Map statique nom -> module (require doit être littéral pour le bundler Metro).
const SOURCES: Record<SfxName, number> = {
  gold_gain: require('../../assets/sounds/sfx/gold_gain.mp3'),
  gold_loss: require('../../assets/sounds/sfx/gold_loss.mp3'),
  mass_gold: require('../../assets/sounds/sfx/mass_gold.mp3'),
  death: require('../../assets/sounds/sfx/death.mp3'),
  revive: require('../../assets/sounds/sfx/revive.mp3'),
  swap: require('../../assets/sounds/sfx/swap.mp3'),
  sleep: require('../../assets/sounds/sfx/sleep.mp3'),
  protect: require('../../assets/sounds/sfx/protect.mp3'),
  bewitch: require('../../assets/sounds/sfx/bewitch.mp3'),
  charm: require('../../assets/sounds/sfx/charm.mp3'),
  vote: require('../../assets/sounds/sfx/vote.mp3'),
  phase: require('../../assets/sounds/sfx/phase.mp3'),
  victory: require('../../assets/sounds/sfx/victory.mp3'),
  tap: require('../../assets/sounds/sfx/tap.mp3'),
};

// Volume par effet (certains plus discrets que d'autres).
const VOLUME: Partial<Record<SfxName, number>> = {
  tap: 0.35,
  phase: 0.5,
  sleep: 0.55,
};
const DEFAULT_VOLUME = 0.7;

// Autorise le son même en mode silencieux (idempotent, déjà fait pour l'ambiance).
setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});

const players = new Map<SfxName, AudioPlayer>();
let muted = false;

function getPlayer(name: SfxName): AudioPlayer {
  let p = players.get(name);
  if (!p) {
    p = createAudioPlayer(SOURCES[name]);
    p.volume = VOLUME[name] ?? DEFAULT_VOLUME;
    players.set(name, p);
  }
  return p;
}

/** Joue un effet ponctuel (rejoue depuis le début s'il tourne déjà). */
export function playSfx(name: SfxName): void {
  if (muted) return;
  try {
    const p = getPlayer(name);
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // Lecture best-effort : un SFX raté ne doit jamais casser le jeu.
  }
}

/** Coupe/rétablit tous les SFX (option future de réglages). */
export function setSfxMuted(value: boolean): void {
  muted = value;
}
