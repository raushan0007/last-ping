import type { Vec } from '../src/core/geometry';
import type { GameMap } from '../src/core/map';
import { polygonFrom } from '../src/core/map';
import type { Hit, Session } from '../src/core/session';

/** Runs a session to the wanted phase without tapping. */
export function runTo(session: Session, phase: Session['phase'], wave = session.waveIndex): void {
  for (let i = 0; i < 100000; i++) {
    if (session.phase === phase && session.waveIndex === wave) return;
    session.update(20);
  }
  throw new Error(`never reached ${phase} of wave ${wave}`);
}

export function hit(partial: Partial<Hit> & { target: Vec }): Hit {
  const tap = partial.tap === undefined ? partial.target : partial.tap;
  return {
    wave: 0,
    zoneId: 'a',
    metres: tap ? Math.hypot(tap.x - partial.target.x, tap.y - partial.target.y) : 20,
    points: 0,
    fooled: false,
    swap: false,
    moving: false,
    ...partial,
    tap,
  };
}

/** Two platforms with nothing between them: must fail the map check. */
export const brokenMap: GameMap = {
  id: 'broken',
  name: 'Broken',
  size: 100,
  zones: ['A', 'B', 'C', 'D', 'E', 'F'].map((name, i) => {
    const x = (i % 3) * 33 + 2;
    const y = i < 3 ? 5 : 60;
    return { id: name, name, polygon: polygonFrom([[x, y], [x + 25, y], [x + 25, y + 25], [x, y + 25]]) };
  }),
  bridges: [],
  landmarks: [{ kind: 'tree', at: { x: 50, y: 45 }, size: 3 }],
};
