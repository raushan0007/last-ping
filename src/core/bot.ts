import type { Vec } from './geometry';
import { gaussian, type Rng } from './rng';
import type { Session } from './session';

/** A simulated player, used by the attract demo, the balance report and the soak test. */
export interface Skill {
  /** Spread of the remembered position in metres, per axis, for a single red. */
  readonly spread: number;
  /** Extra spread for every further red in the wave. */
  readonly load: number;
  /** Chance to forget a red and guess somewhere on the map. */
  readonly forget: number;
  /** Milliseconds before the first tap, and between taps. */
  readonly think: number;
}

export const SKILLS = {
  newcomer: { spread: 4.5, load: 1.6, forget: 0.12, think: 1000 },
  regular: { spread: 2.8, load: 0.9, forget: 0.04, think: 700 },
  expert: { spread: 1.5, load: 0.4, forget: 0.01, think: 450 },
} satisfies Record<string, Skill>;

export function plannedTaps(session: Session, skill: Skill, rng: Rng): Vec[] {
  const { size } = session.map;
  const clamp = (v: number) => Math.max(0, Math.min(size, v));
  const spread = skill.spread + skill.load * (session.enemies.length - 1);
  return session.enemies.map(({ last }) =>
    rng() < skill.forget
      ? { x: rng() * size, y: rng() * size }
      : { x: clamp(last.x + gaussian(rng) * spread), y: clamp(last.y + gaussian(rng) * spread) },
  );
}

/** Feeds taps to a session at a human pace. Call once per frame. */
export class Bot {
  private plan: Vec[] = [];
  private plannedWave = -1;

  constructor(
    private readonly session: Session,
    private readonly skill: Skill,
    private readonly rng: Rng,
  ) {}

  /** The next tap, for drawing a pointer that travels there. */
  get next(): Vec | null {
    return this.session.phase === 'answer' ? (this.plan[this.session.taps.length] ?? null) : null;
  }

  update(tap: (at: Vec) => void): void {
    const { session } = this;
    if (session.phase !== 'answer') return;
    if (this.plannedWave !== session.waveIndex) {
      this.plannedWave = session.waveIndex;
      this.plan = plannedTaps(session, this.skill, this.rng);
    }
    const due = this.skill.think * (session.taps.length + 1);
    const target = this.next;
    if (target && session.elapsed >= due) tap(target);
  }
}

/** Plays a whole game at once, without waiting. */
export function playThrough(session: Session, skill: Skill, rng: Rng, stepMs = 50): void {
  const bot = new Bot(session, skill, rng);
  while (session.phase !== 'done') {
    bot.update((at) => session.tap(at));
    session.update(stepMs);
  }
}
