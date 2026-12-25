export interface Vec {
  readonly x: number;
  readonly y: number;
}

export function distance(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function lerp(a: Vec, b: Vec, t: number): Vec {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Half turn around the middle of a square map: the view from the other side. */
export function halfTurn(p: Vec, size: number): Vec {
  return { x: size - p.x, y: size - p.y };
}

export function centroid(polygon: readonly Vec[]): Vec {
  let area = 0;
  let x = 0;
  let y = 0;
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length]!;
    const cross = a.x * b.y - b.x * a.y;
    area += cross;
    x += (a.x + b.x) * cross;
    y += (a.y + b.y) * cross;
  });
  return { x: x / (3 * area), y: y / (3 * area) };
}

export function insidePolygon(polygon: readonly Vec[], p: Vec): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export function distanceToSegment(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared;
  return distance(p, lerp(a, b, Math.max(0, Math.min(1, t))));
}

export function distanceToEdge(polygon: readonly Vec[], p: Vec): number {
  let best = Infinity;
  polygon.forEach((a, i) => {
    best = Math.min(best, distanceToSegment(p, a, polygon[(i + 1) % polygon.length]!));
  });
  return best;
}

/** Point at `t` (0..1) along a polyline, measured by length. */
export function alongPath(path: readonly Vec[], t: number): Vec {
  if (path.length === 1) return path[0]!;
  let left = pathLength(path) * Math.max(0, Math.min(1, t));
  for (let i = 1; i < path.length; i++) {
    const step = distance(path[i - 1]!, path[i]!);
    if (left <= step && step > 0) return lerp(path[i - 1]!, path[i]!, left / step);
    left -= step;
  }
  return path[path.length - 1]!;
}

export function pathLength(path: readonly Vec[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += distance(path[i - 1]!, path[i]!);
  return total;
}

/** Keeps only the last `length` units of a polyline. */
export function pathTail(path: readonly Vec[], length: number): Vec[] {
  const total = pathLength(path);
  if (total <= length) return [...path];
  const start = alongPath(path, 1 - length / total);
  const out: Vec[] = [];
  let walked = 0;
  for (let i = path.length - 1; i > 0; i--) {
    out.unshift(path[i]!);
    walked += distance(path[i]!, path[i - 1]!);
    if (walked >= length) break;
  }
  out.unshift(start);
  return out;
}
