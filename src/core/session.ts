import { distance, type Vec } from './geometry';
import type { GameMap } from './map';
import { createRng } from './rng';
import { CLEAN, DEAD_ON, matchTaps, MISS, points } from './scoring';
import { createWaves, WAVE_PLAN, type Blip, type Wave, type WaveSpec } from './waves';

export type Phase = 'ready' | 'intro' | 'watch' | 'cover' | 'answer' | 'reveal' | 'done';

export interface Hit {
  readonly wave: number;
  readonly target: Vec;
  readonly zoneId: string;
  /** Where the player tapped, or null when the time ran out. */
  readonly tap: Vec | null;
  readonly metres: number;
  readonly points: number;
  /** The tap was on a blue blip instead. */
  readonly fooled: boolean;
  readonly swap: boolean;
  readonly moving: boolean;
}

export type SessionEvent =
  | { readonly type: 'phase'; readonly phase: Phase; readonly wave: number }
  | { readonly type: 'tap'; readonly at: Vec; readonly index: number }
  | { readonly type: 'scored'; readonly hits: readonly Hit[]; readonly clean: boolean }
  | { readonly type: 'done'; readonly score: number };

const READY_MS = 1600;
const INTRO_MS = 850;
const ANSWER_BASE_MS = 2400;
const ANSWER_PER_ENEMY_MS = 900;
/** A lost frame or a sleeping tab must not skip a phase. */
const MAX_STEP_MS = 100;

export function answerMs(spec: WaveSpec): number {
  return ANSWER_BASE_MS + ANSWER_PER_ENEMY_MS * spec.enemies;
}

export function revealMs(spec: WaveSpec): number {
  return 1300 + 200 * spec.enemies;
}

/** Longest possible game: a player who never taps. */
export function maxGameMs(plan: readonly WaveSpec[] = WAVE_PLAN): number {
  return plan.reduce(
    (sum, spec) => sum + INTRO_MS + spec.flashMs + spec.coverMs + answerMs(spec) + revealMs(spec),
    READY_MS,
  );
}

/**
 * One game, without any drawing, sound or clock of its own. The caller feeds it time
 * and taps in map metres, which keeps it easy to test and to fast-forward.
 */
export class Session {
  readonly waves: readonly Wave[];
  readonly hits: Hit[] = [];
  phase: Phase = 'ready';
  /** Milliseconds spent in the current phase. */
  elapsed = 0;
  waveIndex = 0;
  score = 0;
  streak = 0;
  bestStreak = 0;
  taps: Vec[] = [];
  /** The view is turned by 180 degrees. */
  swapped = false;
  /** Waves in a row without a single tap, so the booth can spot an abandoned game. */
  idleWaves = 0;
  private lastTapAt = 0;

  constructor(
    readonly map: GameMap,
    readonly seed: number,
    private readonly emit: (event: SessionEvent) => void = () => {},
    plan: readonly WaveSpec[] = WAVE_PLAN,
  ) {
    this.waves = createWaves(map, createRng(seed), plan);
  }

  get wave(): Wave {
    return this.waves[Math.min(this.waveIndex, this.waves.length - 1)]!;
  }

  get enemies(): readonly Blip[] {
    return this.wave.blips.filter((blip) => blip.side === 'enemy');
  }

  /** Hits of the wave that is being revealed. */
  get waveHits(): readonly Hit[] {
    return this.hits.filter((hit) => hit.wave === this.waveIndex);
  }

  get duration(): number {
    const { spec } = this.wave;
    switch (this.phase) {
      case 'ready':
        return READY_MS;
      case 'intro':
        return INTRO_MS;
      case 'watch':
        return spec.flashMs;
      case 'cover':
        return spec.coverMs;
      case 'answer':
        return answerMs(spec);
      case 'reveal':
        return revealMs(spec);
      case 'done':
        return Infinity;
    }
  }

  get progress(): number {
    return this.phase === 'done' ? 1 : Math.min(1, this.elapsed / this.duration);
  }

  update(deltaMs: number): void {
    if (this.phase === 'done') return;
    this.elapsed += Math.max(0, Math.min(MAX_STEP_MS, deltaMs));
    if (this.elapsed >= this.duration) this.advance();
  }

  /** Returns false when the tap does not count, for example while the clouds are in. */
  tap(at: Vec): boolean {
    if (this.phase !== 'answer' || this.taps.length >= this.wave.spec.enemies) return false;
    this.taps.push(at);
    this.lastTapAt = this.elapsed;
    this.emit({ type: 'tap', at, index: this.taps.length - 1 });
    if (this.taps.length === this.wave.spec.enemies) this.advance();
    return true;
  }

  private advance(): void {
    switch (this.phase) {
      case 'ready':
        return this.enter('intro');
      case 'intro':
        return this.enter('watch');
      case 'watch':
        if (this.wave.spec.swap) this.swapped = !this.swapped;
        return this.enter('cover');
      case 'cover':
        this.taps = [];
        return this.enter('answer');
      case 'answer':
        this.scoreWave();
        return this.enter('reveal');
      case 'reveal':
        this.taps = [];
        if (this.waveIndex + 1 < this.waves.length) {
          this.waveIndex++;
          return this.enter('intro');
        }
        this.enter('done');
        return this.emit({ type: 'done', score: this.score });
      case 'done':
        return;
    }
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.elapsed = 0;
    this.emit({ type: 'phase', phase, wave: this.waveIndex });
  }

  private scoreWave(): void {
    const { spec, blips } = this.wave;
    const enemies = this.enemies;
    const friends = blips.filter((blip) => blip.side === 'friend');
    const match = matchTaps(enemies.map((blip) => blip.last), this.taps);
    const timeLeft = 1 - this.lastTapAt / answerMs(spec);

    const hits = enemies.map((blip, i): Hit => {
      const tapIndex = match[i];
      const tap = tapIndex == null ? null : this.taps[tapIndex]!;
      const metres = tap ? distance(tap, blip.last) : MISS;
      return {
        wave: this.waveIndex,
        target: blip.last,
        zoneId: blip.zoneId,
        tap,
        metres,
        points: tap ? points(metres, timeLeft, this.streak) : 0,
        fooled: tap !== null && metres > CLEAN && friends.some((f) => distance(f.last, tap) <= DEAD_ON * 2),
        swap: spec.swap,
        moving: spec.moving,
      };
    });

    this.hits.push(...hits);
    this.score += hits.reduce((sum, hit) => sum + hit.points, 0);
    const clean = hits.every((hit) => hit.metres <= CLEAN);
    this.streak = clean ? this.streak + 1 : 0;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    this.idleWaves = this.taps.length === 0 ? this.idleWaves + 1 : 0;
    this.emit({ type: 'scored', hits, clean });
  }
}
