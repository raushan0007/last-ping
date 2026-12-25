import { distance, type Vec } from './geometry';

/** Within this distance a tap counts as exact. */
export const DEAD_ON = 2.5;
/** From this distance on a tap is worth nothing. */
export const MISS = 20;
/** A wave is clean when every red was found at least this well. */
export const CLEAN = 8;

export const MAX_ACCURACY = 1000;
export const MAX_SPEED = 200;
const STREAK_STEP = 0.1;
const STREAK_CAP = 5;

/** 1 for an exact tap, falling to 0 at MISS. The curve rewards the last few metres. */
export function accuracy(metres: number): number {
  if (metres <= DEAD_ON) return 1;
  if (metres >= MISS) return 0;
  const t = (MISS - metres) / (MISS - DEAD_ON);
  return t ** 1.35;
}

export function multiplier(streak: number): number {
  return 1 + STREAK_STEP * Math.min(streak, STREAK_CAP);
}

/** `timeLeft` is the share of the answer time that was still on the clock at the last tap. */
export function points(metres: number, timeLeft: number, streak: number): number {
  const quality = accuracy(metres);
  const raw = quality * (MAX_ACCURACY + MAX_SPEED * Math.max(0, Math.min(1, timeLeft)));
  return Math.round((raw * multiplier(streak)) / 10) * 10;
}

/**
 * Gives every red the tap that belongs to it, so tap order never matters.
 * Tries all pairings and keeps the one with the smallest total distance (at most 5 taps).
 * Returns the tap index for each target, or null where no tap was left.
 */
export function matchTaps(targets: readonly Vec[], taps: readonly Vec[]): (number | null)[] {
  let best: (number | null)[] = targets.map(() => null);
  let bestCost = Infinity;
  const used = new Set<number>();
  const current: (number | null)[] = [];
  const skips = Math.max(0, targets.length - taps.length);

  const visit = (index: number, skipped: number, cost: number) => {
    if (cost >= bestCost) return;
    if (index === targets.length) {
      best = [...current];
      bestCost = cost;
      return;
    }
    for (let tap = 0; tap < taps.length; tap++) {
      if (used.has(tap)) continue;
      used.add(tap);
      current[index] = tap;
      visit(index + 1, skipped, cost + distance(targets[index]!, taps[tap]!));
      used.delete(tap);
    }
    if (skipped < skips) {
      current[index] = null;
      visit(index + 1, skipped + 1, cost);
    }
  };
  visit(0, 0, 0);
  return best;
}
