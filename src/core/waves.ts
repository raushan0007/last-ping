import { distance, pathTail, type Vec } from './geometry';
import { findPath, isWalkable, zoneAt, type GameMap, type Zone } from './map';
import { between, shuffled, type Rng } from './rng';

export interface WaveSpec {
  /** Shown before the wave when it brings something new. */
  readonly title: string;
  readonly enemies: number;
  readonly friends: number;
  readonly moving: boolean;
  /** How long the blips are visible. */
  readonly flashMs: number;
  /** How long the clouds hide the map afterwards. */
  readonly coverMs: number;
  /** The map turns half a circle while it is hidden. */
  readonly swap: boolean;
}

export type Difficulty = 'normal' | 'hard';

const wave = (
  title: string,
  enemies: number,
  friends: number,
  flashMs: number,
  coverMs: number,
  extra: Partial<Pick<WaveSpec, 'moving' | 'swap'>> = {},
): WaveSpec => ({ title, enemies, friends, flashMs, coverMs, moving: false, swap: false, ...extra });

/** Same twelve waves for everyone, so scores on one board are comparable. */
export const WAVE_PLAN: readonly WaveSpec[] = [
  wave('One red', 1, 0, 1100, 800),
  wave('Faster', 1, 0, 700, 900),
  wave('Two reds', 2, 0, 1100, 900),
  wave('Ignore blue', 2, 1, 1100, 900),
  wave('On the move', 1, 0, 1500, 900, { moving: true }),
  wave('Three reds', 3, 0, 1200, 1000),
  wave('Two movers', 2, 0, 1600, 1000, { moving: true }),
  wave('Side swap', 1, 0, 1100, 1700, { swap: true }),
  wave('Crowd', 3, 2, 1300, 1000),
  wave('Blink', 2, 0, 450, 900),
  wave('Swap again', 2, 0, 1200, 1700, { swap: true }),
  wave('Full push', 4, 2, 1700, 1000),
];

/** Hard mode raises the crowd and pace while keeping every answer distinct and visible. */
export const HARD_WAVE_PLAN: readonly WaveSpec[] = [
  wave('Warm-up crowd', 2, 1, 900, 650, { moving: true }),
  wave('Quick look', 2, 1, 650, 700, { moving: true }),
  wave('Three reds', 3, 1, 800, 750, { moving: true }),
  wave('Busy crossing', 3, 2, 700, 750, { moving: true }),
  wave('Side swap', 2, 1, 650, 1200, { moving: true, swap: true }),
  wave('Four reds', 4, 2, 700, 800, { moving: true }),
  wave('Moving crowd', 4, 2, 600, 800, { moving: true }),
  wave('Rotate', 3, 2, 600, 1200, { moving: true, swap: true }),
  wave('Five reds', 5, 2, 650, 850, { moving: true }),
  wave('Blinking crowd', 4, 3, 400, 850, { moving: true }),
  wave('Swap again', 4, 2, 600, 1200, { moving: true, swap: true }),
  wave('Full push', 5, 3, 700, 850, { moving: true, swap: true }),
];

export interface Blip {
  readonly side: 'enemy' | 'friend';
  /** One point for a still blip, more for a moving one. The last point is the answer. */
  readonly path: readonly Vec[];
  readonly last: Vec;
  readonly zoneId: string;
}

export interface Wave {
  readonly spec: WaveSpec;
  readonly blips: readonly Blip[];
}

/** Two answers are never closer than this, so a tap always has one clear owner. */
export const MIN_SEPARATION = 11;
const EDGE_MARGIN = 2.6;

/** Builds all waves of a game. Enemies visit every zone in turn, which the coaching tip needs. */
export function createWaves(map: GameMap, rng: Rng, plan: readonly WaveSpec[] = WAVE_PLAN): Wave[] {
  let bag: Zone[] = [];
  const drawZone = () => {
    if (bag.length === 0) bag = shuffled(rng, map.zones);
    return bag.pop()!;
  };

  return plan.map((spec) => {
    const answers: Vec[] = [];
    const place = (side: Blip['side']): Blip => {
      const last = pointInZone(map, side === 'enemy' ? drawZone() : anyZone(map, rng), answers, rng);
      answers.push(last);
      const path = spec.moving ? walkTo(map, last, rng) : [last];
      return { side, path, last, zoneId: zoneAt(map, last).id };
    };
    const enemies = Array.from({ length: spec.enemies }, () => place('enemy'));
    const friends = Array.from({ length: spec.friends }, () => place('friend'));
    return { spec, blips: [...enemies, ...friends] };
  });
}

function anyZone(map: GameMap, rng: Rng): Zone {
  return map.zones[Math.floor(rng() * map.zones.length)]!;
}

function pointInZone(map: GameMap, wanted: Zone, taken: readonly Vec[], rng: Rng): Vec {
  // Try the wanted zone first, then any zone: big waves can fill a small platform.
  for (let attempt = 0; attempt < 400; attempt++) {
    const zone = attempt < 80 ? wanted : anyZone(map, rng);
    const xs = zone.polygon.map((p) => p.x);
    const ys = zone.polygon.map((p) => p.y);
    const p = {
      x: between(rng, Math.min(...xs), Math.max(...xs)),
      y: between(rng, Math.min(...ys), Math.max(...ys)),
    };
    const onZone = zoneAt(map, p).id === zone.id && isWalkable(map, p, EDGE_MARGIN);
    if (onZone && taken.every((other) => distance(other, p) >= MIN_SEPARATION)) return p;
  }
  throw new Error(`No free spot left on ${map.name}`);
}

function walkTo(map: GameMap, last: Vec, rng: Rng): Vec[] {
  for (let attempt = 0; attempt < 40; attempt++) {
    const start = pointInZone(map, anyZone(map, rng), [last], rng);
    const route = distance(start, last) > 22 ? findPath(map, start, last) : null;
    if (route) return pathTail(route, between(rng, 26, 38));
  }
  return [last];
}
