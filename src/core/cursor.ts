import type { Vec } from './geometry';

export interface Cursor {
  readonly position: Vec;
  readonly velocity: Vec;
}

const ACCELERATION = 1400;
const MAX_SPEED = 160;
const STEP_SECONDS = 1 / 120;

export function createCursor(position: Vec): Cursor {
  return { position: { ...position }, velocity: { x: 0, y: 0 } };
}

/** Moves a cursor in screen directions, inverting them when the map is turned. */
export function moveCursor(cursor: Cursor, direction: Vec, deltaMs: number, mapSize: number, turned = false): Cursor {
  const magnitude = Math.hypot(direction.x, direction.y);
  const scale = magnitude > 1 ? 1 / magnitude : 1;
  const turn = turned ? -1 : 1;
  const target = magnitude === 0
    ? { x: 0, y: 0 }
    : { x: direction.x * scale * turn * MAX_SPEED, y: direction.y * scale * turn * MAX_SPEED };
  const remaining = Number.isFinite(deltaMs) ? Math.max(0, deltaMs / 1000) : 0;
  let position = cursor.position;
  let velocity = cursor.velocity;

  for (let elapsed = 0; elapsed < remaining;) {
    const seconds = Math.min(STEP_SECONDS, remaining - elapsed);
    const difference = { x: target.x - velocity.x, y: target.y - velocity.y };
    const differenceLength = Math.hypot(difference.x, difference.y);
    const change = Math.min(differenceLength, ACCELERATION * seconds);
    const nextVelocity = differenceLength === 0
      ? velocity
      : {
          x: velocity.x + (difference.x / differenceLength) * change,
          y: velocity.y + (difference.y / differenceLength) * change,
        };
    const next = {
      x: position.x + ((velocity.x + nextVelocity.x) / 2) * seconds,
      y: position.y + ((velocity.y + nextVelocity.y) / 2) * seconds,
    };
    const x = Math.max(0, Math.min(mapSize, next.x));
    const y = Math.max(0, Math.min(mapSize, next.y));
    const hitX = x !== next.x && Math.sign(nextVelocity.x) === Math.sign(next.x - position.x);
    const hitY = y !== next.y && Math.sign(nextVelocity.y) === Math.sign(next.y - position.y);
    position = { x, y };
    velocity = {
      x: hitX ? 0 : nextVelocity.x,
      y: hitY ? 0 : nextVelocity.y,
    };
    elapsed += seconds;
  }

  return { position, velocity };
}