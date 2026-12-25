import { centroid, distance, distanceToEdge, insidePolygon, type Vec } from './geometry';

export type LandmarkKind = 'pad' | 'tree' | 'crate' | 'stall' | 'mast' | 'crane' | 'ring';

export interface Zone {
  readonly id: string;
  /** Short callout shown on the map and used in the coaching tip. */
  readonly name: string;
  readonly polygon: readonly Vec[];
}

export interface Landmark {
  readonly kind: LandmarkKind;
  readonly at: Vec;
  readonly size: number;
}

/** A map is square, `size` metres wide, with (0, 0) at the top left. */
export interface GameMap {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  readonly zones: readonly Zone[];
  readonly bridges: readonly (readonly Vec[])[];
  readonly landmarks: readonly Landmark[];
}

/** Cell size of the walkable grid used for paths and for checking a map. */
const CELL = 2;

export function polygonFrom(points: readonly (readonly [number, number])[]): Vec[] {
  return points.map(([x, y]) => ({ x, y }));
}

export function isWalkable(map: GameMap, p: Vec, margin = 0): boolean {
  const fits = (polygon: readonly Vec[]) =>
    insidePolygon(polygon, p) && (margin === 0 || distanceToEdge(polygon, p) >= margin);
  return map.zones.some((zone) => fits(zone.polygon)) || map.bridges.some(fits);
}

/** The zone a point is in. Points on bridges or in the sky go to the nearest zone. */
export function zoneAt(map: GameMap, p: Vec): Zone {
  let best = map.zones[0]!;
  let bestDistance = Infinity;
  for (const zone of map.zones) {
    if (insidePolygon(zone.polygon, p)) return zone;
    const d = distanceToEdge(zone.polygon, p);
    if (d < bestDistance) {
      best = zone;
      bestDistance = d;
    }
  }
  return best;
}

/** Shortest walkable route between two points (A* on a grid), or null. */
export function findPath(map: GameMap, from: Vec, to: Vec): Vec[] | null {
  const n = Math.floor(map.size / CELL);
  const cell = (v: number) => Math.max(0, Math.min(n - 1, Math.floor(v / CELL)));
  const middle = (index: number): Vec => ({
    x: ((index % n) + 0.5) * CELL,
    y: (Math.floor(index / n) + 0.5) * CELL,
  });
  const start = cell(from.y) * n + cell(from.x);
  const goal = cell(to.y) * n + cell(to.x);
  const cost = new Map<number, number>([[start, 0]]);
  const cameFrom = new Map<number, number>();
  const open = new Set<number>([start]);
  const estimate = (index: number) => distance(middle(index), middle(goal));

  while (open.size > 0) {
    let current = -1;
    let lowest = Infinity;
    for (const index of open) {
      const f = cost.get(index)! + estimate(index);
      if (f < lowest) {
        lowest = f;
        current = index;
      }
    }
    if (current === goal) {
      const cells: number[] = [goal];
      while (cells[0] !== start) cells.unshift(cameFrom.get(cells[0]!)!);
      const route = cells.slice(1, -1).map(middle);
      return smooth(map, [from, ...route, to]);
    }
    open.delete(current);
    const cx = current % n;
    const cy = Math.floor(current / n);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if ((dx === 0 && dy === 0) || x < 0 || y < 0 || x >= n || y >= n) continue;
        const next = y * n + x;
        if (next !== goal && !isWalkable(map, middle(next), 0.8)) continue;
        const through = cost.get(current)! + Math.hypot(dx, dy) * CELL;
        if (through < (cost.get(next) ?? Infinity)) {
          cost.set(next, through);
          cameFrom.set(next, current);
          open.add(next);
        }
      }
    }
  }
  return null;
}

function clearLine(map: GameMap, a: Vec, b: Vec): boolean {
  const steps = Math.ceil(distance(a, b));
  for (let i = 1; i < steps; i++) {
    const p = { x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps };
    if (!isWalkable(map, p, 0.6)) return false;
  }
  return true;
}

/** Drops grid corners that a straight walk can skip. */
function smooth(map: GameMap, path: readonly Vec[]): Vec[] {
  const out = [path[0]!];
  let i = 0;
  while (i < path.length - 1) {
    let j = path.length - 1;
    while (j > i + 1 && !clearLine(map, path[i]!, path[j]!)) j--;
    out.push(path[j]!);
    i = j;
  }
  return out;
}

/**
 * Lists everything that would make a map unfair or unplayable. An empty list means
 * the map is ready to ship. `tests/maps.test.ts` runs this on every map in the game.
 */
export function validateMap(map: GameMap): string[] {
  const problems: string[] = [];
  if (map.zones.length < 6) problems.push('needs at least 6 zones for a useful coaching tip');
  const names = new Set(map.zones.map((zone) => zone.name.toLowerCase()));
  if (names.size !== map.zones.length) problems.push('zone names must be different');

  for (const zone of map.zones) {
    if (zone.name.length > 8) problems.push(`${zone.name}: a callout is 8 letters or fewer`);
    if (zone.polygon.length < 3) problems.push(`${zone.name}: polygon needs 3 points`);
    const middle = centroid(zone.polygon);
    if (!insidePolygon(zone.polygon, middle)) problems.push(`${zone.name}: middle is outside`);
    else if (distanceToEdge(zone.polygon, middle) < 6) problems.push(`${zone.name}: too thin`);
  }
  for (const polygon of [...map.zones.map((zone) => zone.polygon), ...map.bridges]) {
    if (polygon.some((p) => p.x < 0 || p.y < 0 || p.x > map.size || p.y > map.size)) {
      problems.push('a polygon leaves the map');
    }
  }
  for (const landmark of map.landmarks) {
    if (!isWalkable(map, landmark.at)) {
      problems.push(`a ${landmark.kind} at ${landmark.at.x}, ${landmark.at.y} floats in the sky`);
    }
  }
  if (problems.length === 0) {
    const first = centroid(map.zones[0]!.polygon);
    for (const zone of map.zones.slice(1)) {
      if (!findPath(map, first, centroid(zone.polygon))) problems.push(`${zone.name}: no way in`);
    }
  }
  return problems;
}
