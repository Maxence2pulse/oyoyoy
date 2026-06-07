// packages/engine/src/rng.ts
export interface Rng {
  /** Flottant dans [0, 1). */
  next(): number;
  /** Entier dans [0, n). */
  int(n: number): number;
  /** Lance un de a `faces` faces : entier dans [1, faces]. */
  die(faces: number): number;
  /** Retourne une copie melangee (Fisher-Yates), sans muter la source. */
  shuffle<T>(arr: readonly T[]): T[];
}

/** PRNG mulberry32 : rapide, deterministe, suffisant pour un jeu (pas crypto). */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = (): number => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number): number => Math.floor(next() * n);
  const die = (faces: number): number => int(faces) + 1;
  const shuffle = <T>(arr: readonly T[]): T[] => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = int(i + 1);
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  return { next, int, die, shuffle };
}

/** Sel pour deriver la graine du tirage d'ile (decorrele du tiebreak). */
export const ISLAND_SALT = 1000;
/** Sel pour deriver la graine du tiebreak RNG (decorrele du tirage d'ile). */
export const TIEBREAK_SALT = 7777;
/** Sel pour deriver la graine du de du Cuistot (decorrele des autres tirages). */
export const CUISTOT_SALT = 3137;
/** Sel pour deriver la graine du de de l'Ange des Abysses (resurrection). */
export const ANGE_SALT = 5051;
/** Sel pour deriver la graine du jeton Potion du Medecin (Remede/Poison). */
export const MEDECIN_SALT = 6173;

/** Derive une graine deterministe par tour a partir de la graine de base et d'un sel. */
export function roundSeed(baseSeed: number, round: number, salt: number): number {
  return baseSeed + round * salt;
}
