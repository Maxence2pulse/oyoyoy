// sea.ts — Constantes & helpers partagés pour la mer (Sky + AnimatedWaves).

/** Position de l'horizon en fraction de la hauteur d'écran. */
export const HORIZON_FRAC = 0.6;

/**
 * Tracé d'une vague qui remplit vers le bas, sur une largeur `W` et une hauteur
 * `H`, avec une crête d'amplitude `amp` et `bumps` ondulations.
 */
export function wavePath(W: number, H: number, amp: number, bumps: number): string {
  const step = W / bumps;
  let d = `M0 ${amp}`;
  for (let i = 0; i < bumps; i++) {
    const x1 = i * step + step / 2;
    const x2 = (i + 1) * step;
    d += ` Q ${x1} ${i % 2 === 0 ? 0 : amp * 2} ${x2} ${amp}`;
  }
  d += ` V ${H} H0 Z`;
  return d;
}
