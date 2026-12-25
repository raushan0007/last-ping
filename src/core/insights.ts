import type { GameMap, Zone } from './map';
import { createRng, shuffled } from './rng';
import { DEAD_ON, MISS } from './scoring';
import type { Hit } from './session';

export interface ZoneResult {
  readonly zone: Zone;
  readonly samples: number;
  readonly averageMiss: number;
}

export interface Insights {
  /** Mean distance in metres. Reds that were never tapped count as a full miss. */
  readonly averageMiss: number;
  readonly deadOn: number;
  readonly total: number;
  /** Worst zone first. This is what happened in this game, not yet a pattern. */
  readonly zones: readonly ZoneResult[];
  /** The worst zone, only when chance alone would rarely make it look this bad. */
  readonly blindSpot: (ZoneResult & { readonly elsewhere: number }) | null;
  /** Metres the taps lean toward the middle of the map, negative toward the edge, 0 when unclear. */
  readonly pull: number;
  readonly fooled: number;
  /** Extra metres missed after a side swap, or null when it is not clear. */
  readonly swapCost: number | null;
  readonly tip: string;
}

const mean = (values: readonly number[]) =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;

const metres = (value: number) => `${value.toFixed(1)} m`;

/** A spot has to be this much worse than the rest before the game calls it a blind spot. */
const BLIND_SPOT_GAP = 2;
const MIN_ZONE_SAMPLES = 2;
const SHUFFLES = 200;
/** Share of shuffled games that may look as bad as the real one. */
const CHANCE_LIMIT = 0.1;

/**
 * Permutation test. With eight zones and about three reds in each, one zone always looks
 * worst, so a plain average would call out a blind spot in nearly every game. Shuffling the
 * misses over the zones shows how large the gap gets by luck.
 */
function isMoreThanLuck(misses: readonly number[], gapOf: (misses: readonly number[]) => number): boolean {
  const actual = gapOf(misses);
  const rng = createRng(misses.length);
  let asBad = 0;
  for (let i = 0; i < SHUFFLES; i++) if (gapOf(shuffled(rng, misses)) >= actual) asBad++;
  return asBad / SHUFFLES <= CHANCE_LIMIT;
}

export function analyse(map: GameMap, hits: readonly Hit[]): Insights {
  const tapped = hits.filter((hit) => hit.tap !== null);
  const misses = hits.map((hit) => Math.min(MISS, hit.metres));
  /** How much worse one group of hits did than all others. */
  const gap = (values: readonly number[], inGroup: (hit: Hit) => boolean) =>
    mean(values.filter((_, i) => inGroup(hits[i]!))) - mean(values.filter((_, i) => !inGroup(hits[i]!)));
  const zones = map.zones
    .map((zone): ZoneResult => {
      const own = hits.filter((hit) => hit.zoneId === zone.id);
      return { zone, samples: own.length, averageMiss: mean(own.map((hit) => Math.min(MISS, hit.metres))) };
    })
    .filter((result) => result.samples > 0)
    .sort((a, b) => b.averageMiss - a.averageMiss);

  const worst = zones.find((result) => result.samples >= MIN_ZONE_SAMPLES);
  let blindSpot: Insights['blindSpot'] = null;
  if (worst) {
    const candidates = zones.filter((result) => result.samples >= MIN_ZONE_SAMPLES);
    const largestGap = (values: readonly number[]) =>
      Math.max(...candidates.map(({ zone }) => gap(values, (hit) => hit.zoneId === zone.id)));
    const elsewhere = mean(misses.filter((_, i) => hits[i]!.zoneId !== worst.zone.id));
    if (worst.averageMiss - elsewhere >= BLIND_SPOT_GAP && isMoreThanLuck(misses, largestGap)) {
      blindSpot = { ...worst, elsewhere };
    }
  }

  const middle = map.size / 2;
  const leans = tapped
    // A tap on the wrong side of the map says nothing about a small lean.
    .filter((hit) => hit.metres < MISS)
    .flatMap((hit) => {
      const dx = middle - hit.target.x;
      const dy = middle - hit.target.y;
      const length = Math.hypot(dx, dy);
      if (length < 8) return [];
      return ((hit.tap!.x - hit.target.x) * dx + (hit.tap!.y - hit.target.y) * dy) / length;
    });
  const average = mean(leans);
  const spread = Math.sqrt(mean(leans.map((lean) => (lean - average) ** 2)));
  // Two standard errors: smaller leans are noise and stay at zero.
  const pull = leans.length >= 6 && Math.abs(average) > (2 * spread) / Math.sqrt(leans.length) ? average : 0;

  const swaps = hits.filter((hit) => hit.swap).length;
  const swapGap = (values: readonly number[]) => gap(values, (hit) => hit.swap);
  const swapCost =
    swaps >= 2 && hits.length - swaps >= 5 && isMoreThanLuck(misses, swapGap) ? swapGap(misses) : null;

  const partial = {
    averageMiss: mean(misses),
    deadOn: hits.filter((hit) => hit.metres <= DEAD_ON).length,
    total: hits.length,
    zones,
    blindSpot,
    pull,
    fooled: hits.filter((hit) => hit.fooled).length,
    swapCost,
  };
  return { ...partial, tip: chooseTip(partial, tapped.length) };
}

/** One tip per game: the clearest thing the numbers show, in plain words. */
function chooseTip(result: Omit<Insights, 'tip'>, taps: number): string {
  if (taps < 6) return 'Tap every red you remember. A rough guess still scores.';
  if (result.fooled >= 2) {
    return `You tapped blue ${result.fooled} times. Lock the reds first, then look at the rest.`;
  }
  if (result.swapCost !== null && result.swapCost >= 5) {
    return `Side swaps cost you ${metres(result.swapCost)} a tap. Remember the zone name, not the screen corner.`;
  }
  if (result.blindSpot) {
    const { zone, averageMiss, elsewhere } = result.blindSpot;
    return `${zone.name} is your blind spot: ${metres(averageMiss)} off there, ${metres(elsewhere)} everywhere else.`;
  }
  if (result.pull >= 1.2) {
    return `Your taps lean ${metres(result.pull)} toward the middle. Aim a little further out.`;
  }
  if (result.pull <= -1.2) {
    return `Your taps lean ${metres(-result.pull)} toward the edge. Aim a little further in.`;
  }
  return 'No clear blind spot this time. Go faster for the speed bonus.';
}

/** Set from the simulated players in `npm run balance`. Tune them after a real event. */
const RANKS: readonly (readonly [number, string])[] = [
  [33000, 'All-seeing'],
  [25000, 'Shot caller'],
  [18000, 'Lookout'],
  [11000, 'Scout'],
  [0, 'Tourist'],
];

export function rankTitle(score: number): string {
  return RANKS.find(([from]) => score >= from)![1];
}
