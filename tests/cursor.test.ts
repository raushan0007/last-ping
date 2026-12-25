import { describe, expect, it } from 'vitest';
import { createCursor, moveCursor } from '../src/core/cursor';

describe('cursor movement', () => {
  it('accelerates while a direction is held', () => {
    const start = createCursor({ x: 50, y: 50 });
    const first = moveCursor(start, { x: 1, y: 0 }, 100, 100);
    const second = moveCursor(first, { x: 1, y: 0 }, 100, 100);

    expect(first.velocity.x).toBeGreaterThan(0);
    expect(second.velocity.x).toBeGreaterThan(first.velocity.x);
    expect(second.position.x - first.position.x).toBeGreaterThan(first.position.x - start.position.x);
  });

  it('crosses the full map in under one second at top speed', () => {
    const start = createCursor({ x: 0, y: 50 });
    const end = moveCursor(start, { x: 1, y: 0 }, 750, 100);

    expect(end.position.x).toBe(100);
  });

  it('stays inside the map border', () => {
    const start = createCursor({ x: 98, y: 2 });
    const end = moveCursor(start, { x: 1, y: -1 }, 1000, 100);

    expect(end.position.x).toBe(100);
    expect(end.position.y).toBeGreaterThanOrEqual(0);
    expect(end.position.y).toBeLessThanOrEqual(100);
  });

  it('moves right on screen toward decreasing map x when the view is turned', () => {
    const start = createCursor({ x: 50, y: 50 });
    const end = moveCursor(start, { x: 1, y: 0 }, 100, 100, true);

    expect(end.position.x).toBeLessThan(start.position.x);
    expect(end.position.y).toBe(start.position.y);
  });
});