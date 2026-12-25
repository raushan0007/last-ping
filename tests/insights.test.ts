import { describe, expect, it } from 'vitest';
import { playThrough, SKILLS } from '../src/core/bot';
import { analyse, rankTitle } from '../src/core/insights';
import { skydock } from '../src/core/maps/skydock';
import { createRng } from '../src/core/rng';
import { Session } from '../src/core/session';
import { hit } from './helpers';

const middleOf: Record<string, { x: number; y: number }> = {
  hangar: { x: 18, y: 20 },
  tower: { x: 53, y: 13 },
  garden: { x: 86, y: 19 },
  market: { x: 14, y: 53 },
  depot: { x: 75, y: 85 },
};

const round = (off: (zone: string) => { x: number; y: number }) =>
  Object.entries(middleOf).flatMap(([zoneId, target]) => {
    const { x, y } = off(zoneId);
    const one = hit({ zoneId, target, tap: { x: target.x + x, y: target.y + y } });
    return [one, one, one];
  });

describe('analyse', () => {
  it('names the zone the player remembers worst', () => {
    const result = analyse(skydock, round((zone) => ({ x: zone === 'depot' ? 9 : 1, y: 0 })));
    expect(result.blindSpot?.zone.name).toBe('Depot');
    expect(result.blindSpot?.averageMiss).toBeCloseTo(9);
    expect(result.blindSpot?.elsewhere).toBeCloseTo(1);
    expect(result.tip).toBe('Depot is your blind spot: 9.0 m off there, 1.0 m everywhere else.');
  });

  it('does not invent a blind spot when all zones are alike', () => {
    expect(analyse(skydock, round(() => ({ x: 1, y: 1 }))).blindSpot).toBeNull();
  });

  it('rarely blames a zone when a simulated player has no weak zone', () => {
    let blamed = 0;
    for (let seed = 0; seed < 200; seed++) {
      const session = new Session(skydock, seed);
      playThrough(session, SKILLS.regular, createRng(seed + 77));
      if (analyse(skydock, session.hits).blindSpot) blamed++;
    }
    expect(blamed / 200).toBeLessThan(0.15);
  });

  it('measures a lean toward the middle', () => {
    const hits = round((zone) => {
      const target = middleOf[zone]!;
      const [dx, dy] = [50 - target.x, 50 - target.y];
      const length = Math.hypot(dx, dy);
      return { x: (dx / length) * 3, y: (dy / length) * 3 };
    });
    const result = analyse(skydock, hits);
    expect(result.pull).toBeCloseTo(3);
    expect(result.tip).toContain('lean 3.0 m toward the middle');
  });

  it('counts a red without a tap as a miss but not as a lean', () => {
    const hits = [hit({ zoneId: 'depot', target: middleOf.depot!, tap: null })];
    const result = analyse(skydock, hits);
    expect(result.averageMiss).toBe(20);
    expect(result.pull).toBe(0);
  });

  it('works for a game without any hits', () => {
    expect(analyse(skydock, [])).toMatchObject({ averageMiss: 0, deadOn: 0, blindSpot: null });
  });
});

it('has a title for every score', () => {
  expect(rankTitle(0)).toBe('Tourist');
  expect(rankTitle(99999)).toBe('All-seeing');
});
