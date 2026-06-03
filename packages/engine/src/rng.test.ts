// packages/engine/src/rng.test.ts
import { describe, it, expect } from 'vitest';
import { createRng } from './rng.js';

describe('rng', () => {
  it('est deterministe pour une meme graine', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = [a.next(), a.next(), a.next()];
    const seqB = [b.next(), b.next(), b.next()];
    expect(seqA).toEqual(seqB);
  });

  it('next() renvoie une valeur dans [0, 1)', () => {
    const r = createRng(1);
    for (let i = 0; i < 100; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('int(n) renvoie un entier dans [0, n)', () => {
    const r = createRng(7);
    for (let i = 0; i < 100; i++) {
      const v = r.int(6);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
    }
  });

  it('die(6) renvoie un entier dans [1, 6]', () => {
    const r = createRng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) seen.add(r.die(6));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('shuffle est une permutation deterministe', () => {
    const r1 = createRng(123);
    const r2 = createRng(123);
    const out1 = r1.shuffle([1, 2, 3, 4, 5]);
    const out2 = r2.shuffle([1, 2, 3, 4, 5]);
    expect(out1).toEqual(out2);
    expect([...out1].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('shuffle ne mute pas le tableau source', () => {
    const r = createRng(9);
    const src = [1, 2, 3];
    r.shuffle(src);
    expect(src).toEqual([1, 2, 3]);
  });
});
