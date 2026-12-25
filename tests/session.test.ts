import { describe, expect, it } from 'vitest';
import { playThrough, SKILLS } from '../src/core/bot';
import { skydock } from '../src/core/maps/skydock';
import { createRng } from '../src/core/rng';
import { MISS } from '../src/core/scoring';
import { maxGameMs, Session, type SessionEvent } from '../src/core/session';
import { HARD_WAVE_PLAN, WAVE_PLAN } from '../src/core/waves';
import { runTo } from './helpers';

describe('Session', () => {
  it('is over in under two minutes even if nobody taps', () => {
    expect(maxGameMs()).toBeLessThan(120_000);
    const session = new Session(skydock, 1);
    for (let t = 0; t < 120_000 && session.phase !== 'done'; t += 16) session.update(16);
    expect(session.phase).toBe('done');
    expect(session.score).toBe(0);
    expect(session.idleWaves).toBe(WAVE_PLAN.length);
  });

  it('keeps the longest hard game under two minutes', () => {
    expect(maxGameMs(HARD_WAVE_PLAN)).toBeLessThan(120_000);
    const session = new Session(skydock, 12, () => {}, HARD_WAVE_PLAN);
    expect(session.waves).toHaveLength(HARD_WAVE_PLAN.length);
  });

  it('gives the same game for the same seed', () => {
    const [a, b, c] = [new Session(skydock, 5), new Session(skydock, 5), new Session(skydock, 6)];
    expect(a.waves).toEqual(b.waves);
    expect(a.waves).not.toEqual(c.waves);
  });

  it('only takes taps while the player should answer', () => {
    const session = new Session(skydock, 2);
    for (const phase of ['ready', 'intro', 'watch', 'cover', 'answer'] as const) {
      runTo(session, phase);
      expect(session.tap({ x: 1, y: 1 })).toBe(phase === 'answer');
    }
    expect(session.phase).toBe('reveal');
    expect(session.tap({ x: 1, y: 1 })).toBe(false);
  });

  it('ends the wave on the last tap and pays full for exact ones', () => {
    const session = new Session(skydock, 3);
    runTo(session, 'answer', 2);
    const [first, second] = session.enemies;
    session.tap(second!.last);
    expect(session.phase).toBe('answer');
    session.tap(first!.last);
    expect(session.phase).toBe('reveal');
    expect(session.waveHits.map((hit) => hit.metres)).toEqual([0, 0]);
    expect(session.score).toBe(2400);
    expect(session.streak).toBe(1);
  });

  it('breaks the streak and marks the tap when the player hits blue', () => {
    const session = new Session(skydock, 4);
    const plan = WAVE_PLAN.findIndex((spec) => spec.friends > 0);
    runTo(session, 'answer', plan);
    const blue = session.wave.blips.find((blip) => blip.side === 'friend')!;
    session.tap(blue.last);
    session.tap(blue.last);
    expect(session.waveHits.some((hit) => hit.fooled)).toBe(true);
    expect(session.streak).toBe(0);
  });

  it('counts reds without a tap as a full miss', () => {
    const session = new Session(skydock, 8);
    runTo(session, 'reveal', 0);
    expect(session.waveHits[0]).toMatchObject({ tap: null, metres: MISS, points: 0 });
  });

  it('turns the view on side swap waves and back on the next one', () => {
    const session = new Session(skydock, 9);
    const swaps = WAVE_PLAN.flatMap((spec, i) => (spec.swap ? [i] : []));
    runTo(session, 'answer', swaps[0]!);
    expect(session.swapped).toBe(true);
    runTo(session, 'answer', swaps[1]!);
    expect(session.swapped).toBe(false);
  });

  it('does not skip a phase after a long pause', () => {
    const session = new Session(skydock, 10);
    runTo(session, 'watch');
    session.update(60_000);
    expect(session.phase).toBe('watch');
  });

  it('reports each phase once and one end', () => {
    const events: SessionEvent[] = [];
    const session = new Session(skydock, 11, (event) => events.push(event));
    playThrough(session, SKILLS.regular, createRng(1));
    expect(events.filter((e) => e.type === 'scored')).toHaveLength(WAVE_PLAN.length);
    expect(events.filter((e) => e.type === 'done')).toEqual([{ type: 'done', score: session.score }]);
  });
});

describe('balance', () => {
  const average = (skill: keyof typeof SKILLS) => {
    let total = 0;
    for (let seed = 0; seed < 150; seed++) {
      const session = new Session(skydock, seed);
      playThrough(session, SKILLS[skill], createRng(seed + 9000));
      total += session.score;
    }
    return total / 150;
  };

  it('puts better players clearly higher', () => {
    const [newcomer, regular, expert] = [average('newcomer'), average('regular'), average('expert')];
    expect(regular).toBeGreaterThan(newcomer * 1.25);
    expect(expert).toBeGreaterThan(regular * 1.15);
  });
});
