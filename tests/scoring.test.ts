import { describe, expect, it } from 'vitest';
import { distance } from '../src/core/geometry';
import { createRng } from '../src/core/rng';
import { accuracy, matchTaps, multiplier, points } from '../src/core/scoring';

describe('scoring', () => {
  it('pays full for an exact tap and nothing for a miss', () => {
    expect(accuracy(0)).toBe(1);
    expect(accuracy(2.5)).toBe(1);
    expect(accuracy(20)).toBe(0);
    expect(accuracy(60)).toBe(0);
  });

  it('never pays more for a worse tap', () => {
    for (let m = 0; m < 25; m += 0.25) expect(accuracy(m)).toBeGreaterThanOrEqual(accuracy(m + 0.25));
  });

  it('makes speed worth less than accuracy', () => {
    expect(points(2, 0, 0)).toBeGreaterThan(points(8, 1, 0));
  });

  it('caps the streak', () => {
    expect(multiplier(0)).toBe(1);
    expect(multiplier(5)).toBe(1.5);
    expect(multiplier(50)).toBe(1.5);
  });
});

describe('matchTaps', () => {
  const targets = [
    { x: 10, y: 10 },
    { x: 80, y: 80 },
    { x: 10, y: 80 },
  ];

  it('does not care about tap order', () => {
    const taps = [{ x: 79, y: 81 }, { x: 11, y: 79 }, { x: 9, y: 12 }];
    expect(matchTaps(targets, taps)).toEqual([2, 0, 1]);
  });

  it('leaves the far target empty when a tap is missing', () => {
    expect(matchTaps(targets, [{ x: 12, y: 78 }])).toEqual([null, null, 0]);
    expect(matchTaps(targets, [])).toEqual([null, null, null]);
  });

  it('finds the smallest total distance', () => {
    const rng = createRng(7);
    const point = () => ({ x: rng() * 100, y: rng() * 100 });
    for (let round = 0; round < 200; round++) {
      const t = [point(), point(), point()];
      const p = [point(), point(), point()];
      const total = (order: readonly (number | null)[]) =>
        order.reduce<number>((sum, tap, i) => sum + distance(t[i]!, p[tap!]!), 0);
      const best = Math.min(
        ...[[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map(total),
      );
      expect(total(matchTaps(t, p))).toBeCloseTo(best, 6);
    }
  });
});
