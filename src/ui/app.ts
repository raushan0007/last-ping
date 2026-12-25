import { Bot, SKILLS } from '../core/bot';
import { createCursor, moveCursor, type Cursor } from '../core/cursor';
import { Duel, type DuelResult } from '../core/duel';
import type { Vec } from '../core/geometry';
import { Health } from '../core/health';
import { analyse, type Insights } from '../core/insights';
import { isAllowedTag, Leaderboard, type Entry } from '../core/leaderboard';
import type { GameMap } from '../core/map';
import { createRng, hashSeed } from '../core/rng';
import { accuracy } from '../core/scoring';
import { Session, type SessionEvent } from '../core/session';
import { HARD_WAVE_PLAN, WAVE_PLAN, type Difficulty } from '../core/waves';
import { Sound } from './audio';
import { openOperator } from './operator';
import {
  attractPanel,
  duelHandoffPanel,
  duelResultPanel,
  number,
  playPanel,
  resultPanel,
  tagPanel,
  type PlayPanel,
  type TagPanel,
} from './panel';
import { Renderer } from './renderer';

type Mode = 'attract' | 'play' | 'tag' | 'result' | 'handoff';

export interface AppOptions {
  readonly map: GameMap;
  /** Same waves for every game, for a tournament. Without it each game is new. */
  readonly eventSeed: string | null;
  /** Runs game time faster. Only the soak test uses this. */
  readonly speed: number;
}

const IDLE_WAVES_LIMIT = 3;
const RESULT_MS = 30_000;
const TAG_MS = 45_000;
const DUEL_HANDOFF_MS = 15_000;
const DUEL_SPEED = 1.35; // Two full turns and the handoff fit under three minutes.
const HOLD_LOGO_MS = 1500;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Ties the game rules to the screen: one loop, clear modes, and a safe way back to the start. */
export class App {
  readonly health = new Health(Date.now());
  readonly board: Leaderboard;
  private readonly hardBoard: Leaderboard;
  private difficulty: Difficulty = 'normal';
  mode: Mode = 'attract';
  session: Session;
  private duel: Duel | null = null;
  private readonly renderer: Renderer;
  private readonly sound = new Sound();
  private readonly panel = $('panel');
  private readonly prompt = $('prompt');
  private readonly stage = $('stage');
  private bot: Bot | null = null;
  private ghost: Vec | null = null;
  private cursor: Cursor = createCursor({ x: 50, y: 50 });
  private cursorVisible = false;
  private readonly heldKeys = new Set<string>();
  private previousSouth = false;
  private navigationDirection: Vec = { x: 0, y: 0 };
  private navigationRepeatMs = 0;
  private play: PlayPanel | null = null;
  private tag: TagPanel | null = null;
  private review: Insights | null = null;
  private entry: Entry | null = null;
  /** Time left before an unattended screen returns to the start. */
  private idleMs = 0;
  private lastFrame = 0;
  private gameTime = 0;
  private pings = 0;

  constructor(private readonly options: AppOptions) {
    this.board = new Leaderboard(safeStorage());
    this.hardBoard = new Leaderboard(safeStorage(), 'hard');
    this.renderer = new Renderer($<HTMLCanvasElement>('view'), options.map);
    this.session = this.newSession();
    this.listen();
    this.layout();
    this.showAttract();
    void document.fonts?.ready.then(() => this.renderer.redrawMap());
    requestAnimationFrame(this.frame);
  }

  // Modes

  showAttract(resetDifficulty = false): void {
    if (resetDifficulty) this.difficulty = 'normal';
    this.duel = null;
    this.setMode('attract');
    this.session = this.newSession();
    this.bot = new Bot(this.session, SKILLS.expert, createRng(Date.now()));
    this.ghost = { x: 50, y: 50 };
    const now = new Date();
    this.panel.replaceChildren(
      ...attractPanel(
        this.board.top(now),
        this.hardBoard.top(now),
        this.difficulty,
        (difficulty) => {
          this.difficulty = difficulty;
          this.showAttract();
        },
        () => this.start(),
        () => this.startDuel(),
      ),
    );
    this.layout();
  }

  start(): void {
    this.duel = null;
    this.sound.unlock();
    this.setMode('play');
    this.cursor = createCursor({ x: 50, y: 50 });
    this.session = this.newSession(undefined, this.selectedPlan());
    this.play = playPanel(() => this.leave(), undefined, this.selectedPlan());
    this.panel.replaceChildren(...this.play.nodes);
    this.layout();
  }

  private startDuel(): void {
    this.duel = new Duel(this.nextSeed());
    this.startDuelTurn();
  }

  private startDuelTurn(): void {
    const duel = this.duel;
    if (!duel || duel.currentPlayer === null) return this.showAttract();
    this.sound.unlock();
    this.setMode('play');
    this.cursor = createCursor({ x: 50, y: 50 });
    this.session = this.newSession(duel.seed, WAVE_PLAN);
    this.play = playPanel(() => this.leave(), duel.currentPlayer, WAVE_PLAN);
    this.panel.replaceChildren(...this.play.nodes);
    this.layout();
  }

  private leave(resetDifficulty = false): void {
    this.health.abandoned++;
    this.duel?.abandon();
    this.showAttract(resetDifficulty);
  }

  private finish(): void {
    const { session } = this;
    this.health.games++;
    this.sound.finish();
    this.review = analyse(this.options.map, session.hits);
    if (this.duel) {
      const result = this.duel.finish(session.score, this.review.averageMiss);
      if (result) this.showDuelResult(result);
      else this.showDuelHandoff();
      return;
    }
    const now = new Date();
    const board = this.difficulty === 'hard' ? this.hardBoard : this.board;
    const onBoard = board.makesBoard(session.score, now);
    this.entry = board.add('', session.score, now);
    if (onBoard) this.showTag();
    else this.showResult();
  }

  private showDuelHandoff(): void {
    this.setMode('handoff');
    this.idleMs = DUEL_HANDOFF_MS;
    this.panel.replaceChildren(...duelHandoffPanel(() => this.startDuelTurn(), () => this.leave()));
    this.layout();
  }

  private showDuelResult(result: DuelResult): void {
    this.setMode('result');
    this.idleMs = RESULT_MS;
    this.panel.replaceChildren(
      ...duelResultPanel(result, { onAgain: () => this.startDuel(), onHome: () => this.showAttract() }),
    );
    this.layout();
  }

  private showTag(): void {
    this.setMode('tag');
    this.idleMs = TAG_MS;
    this.tag = tagPanel(
      this.session.score,
      isAllowedTag,
      (name) => {
        if (this.entry) this.entry = (this.difficulty === 'hard' ? this.hardBoard : this.board).sign(this.entry, name);
        this.showResult();
      },
      () => this.showResult(),
    );
    this.panel.replaceChildren(...this.tag.nodes);
    this.layout();
  }

  private showResult(): void {
    this.setMode('result');
    this.idleMs = RESULT_MS;
    const now = new Date();
    this.panel.replaceChildren(
      ...resultPanel(
        this.session.score,
        this.review!,
        (this.difficulty === 'hard' ? this.hardBoard : this.board).rank(this.session.score, now),
        (this.difficulty === 'hard' ? this.hardBoard : this.board).top(now),
        this.entry,
        { onAgain: () => this.start(), onHome: () => this.showAttract() },
        this.difficulty,
      ),
    );
    this.layout();
  }

  private setMode(mode: Mode): void {
    this.mode = mode;
    document.body.dataset.mode = mode;
    this.bot = null;
    this.ghost = null;
    this.play = null;
    this.tag = null;
    this.cursorVisible = false;
    this.heldKeys.clear();
    this.navigationDirection = { x: 0, y: 0 };
    this.navigationRepeatMs = 0;
    if (mode === 'attract' || mode === 'play') {
      this.review = null;
      this.entry = null;
    }
  }

  private newSession(seed?: number, plan: typeof WAVE_PLAN = this.selectedPlan()): Session {
    const { eventSeed, map } = this.options;
    const sessionSeed = seed ?? (eventSeed ? hashSeed(eventSeed) : Math.floor(Math.random() * 2 ** 32));
    return new Session(map, sessionSeed, (event) => this.onEvent(event), plan);
  }

  private selectedPlan(): typeof WAVE_PLAN {
    return this.difficulty === 'hard' ? HARD_WAVE_PLAN : WAVE_PLAN;
  }

  private nextSeed(): number {
    const { eventSeed } = this.options;
    return eventSeed ? hashSeed(eventSeed) : Math.floor(Math.random() * 2 ** 32);
  }

  private onEvent(event: SessionEvent): void {
    if (this.mode !== 'play') return; // The demo is silent.
    if (event.type === 'tap') this.sound.tap();
    if (event.type === 'phase' && event.phase === 'watch') this.pings = 0;
    if (event.type === 'phase' && event.phase === 'cover') this.sound.clouds();
    if (event.type === 'scored') {
      event.hits.forEach((hit, i) => this.sound.result(accuracy(hit.metres), 0.1 + i * 0.12));
    }
  }

  // Loop

  private readonly frame = (): void => {
    // The clock, not the frame timestamp: a struggling machine can report smooth timestamps.
    const now = performance.now();
    requestAnimationFrame(this.frame);
    const delta = this.lastFrame ? now - this.lastFrame : 0;
    this.lastFrame = now;
    try {
      this.health.frame(delta);
      this.step(Math.min(delta, 100));
    } catch (error) {
      this.recover(error);
    }
  };

  private step(delta: number): void {
    this.updateControls(delta);
    // Fast-forward in small steps, so that a fast test plays the same rules.
    const speed = this.options.speed * (this.duel ? DUEL_SPEED : 1);
    for (let left = delta * speed; left > 0; left -= 50) this.advance(Math.min(50, left));
    this.gameTime += delta;
    this.play?.update(this.session);
    this.updatePrompt();
    this.renderer.draw({
      session: this.session,
      review: this.mode === 'tag' || this.mode === 'result' ? this.review : null,
      ghost: this.ghost,
      cursor: this.mode === 'play' && this.cursorVisible ? this.cursor.position : null,
      seconds: this.gameTime / 1000,
    });
  }

  private advance(ms: number): void {
    const { session } = this;
    if (this.mode === 'attract') {
      this.bot?.update((at) => session.tap(at));
      this.moveGhost(ms);
      session.update(ms);
      if (session.phase === 'done') this.showAttract();
      return;
    }
    if (this.mode === 'play') {
      session.update(ms);
      this.playPings();
      if (session.phase === 'done') this.finish();
      else if (session.idleWaves >= IDLE_WAVES_LIMIT && session.phase === 'intro') this.leave(true);
      return;
    }
    if (this.mode === 'handoff') {
      this.idleMs -= ms;
      if (this.idleMs <= 0) this.leave(true);
      return;
    }
    this.idleMs -= ms;
    if (this.idleMs <= 0) {
      if (this.mode === 'tag') this.showResult();
      else this.showAttract(true);
    }
  }

  private playPings(): void {
    const { session } = this;
    if (session.phase !== 'watch') return;
    const reds = session.enemies.length;
    if (this.pings < reds && session.elapsed >= this.pings * 110) this.sound.ping(this.pings++);
  }

  private updateControls(delta: number): void {
    const gamepad = Array.from(navigator.getGamepads()).find((pad) => pad?.connected) ?? null;
    const axis = (index: number) => {
      const value = gamepad?.axes[index] ?? 0;
      return Math.abs(value) >= 0.25 ? value : 0;
    };
    const button = (index: number) => gamepad?.buttons[index]?.pressed ?? false;
    const direction = {
      x:
        (this.heldKeys.has('ArrowRight') ? 1 : 0) -
        (this.heldKeys.has('ArrowLeft') ? 1 : 0) +
        axis(0),
      y:
        (this.heldKeys.has('ArrowDown') ? 1 : 0) -
        (this.heldKeys.has('ArrowUp') ? 1 : 0) +
        axis(1),
    };
    const dpad = {
      x: (button(15) ? 1 : 0) - (button(14) ? 1 : 0),
      y: (button(13) ? 1 : 0) - (button(12) ? 1 : 0),
    };
    const south = button(0);
    if (south && !this.previousSouth) {
      if (this.mode === 'result') this.idleMs = RESULT_MS;
      if (this.mode === 'tag') this.idleMs = TAG_MS;
      if (this.mode === 'handoff') this.idleMs = DUEL_HANDOFF_MS;
      this.activateFocusedControl();
    }
    this.previousSouth = south;

    if (this.mode === 'play') {
      if (direction.x !== 0 || direction.y !== 0) this.cursorVisible = true;
      this.cursor = moveCursor(this.cursor, direction, delta, this.options.map.size, this.session.swapped);
      this.navigateWhileHeld(dpad, delta);
      return;
    }
    this.navigateWhileHeld({ x: direction.x + dpad.x, y: direction.y + dpad.y }, delta);
  }

  private navigateWhileHeld(direction: Vec, delta: number): void {
    const next = { x: Math.sign(direction.x), y: Math.sign(direction.y) };
    if (next.x === 0 && next.y === 0) {
      this.navigationDirection = next;
      this.navigationRepeatMs = 0;
      return;
    }
    if (this.mode === 'result') this.idleMs = RESULT_MS;
    if (this.mode === 'tag') this.idleMs = TAG_MS;
    if (this.mode === 'handoff') this.idleMs = DUEL_HANDOFF_MS;
    const changed = next.x !== this.navigationDirection.x || next.y !== this.navigationDirection.y;
    this.navigationRepeatMs -= delta;
    if (changed || this.navigationRepeatMs <= 0) {
      this.focusInDirection(next);
      this.navigationRepeatMs = changed ? 350 : 150;
    }
    this.navigationDirection = next;
  }

  private focusInDirection(direction: Vec): void {
    const dialog = $<HTMLDialogElement>('operator');
    const controls = dialog.open
      ? Array.from(dialog.querySelectorAll<HTMLElement>('button, select'))
      : [...Array.from(this.panel.querySelectorAll<HTMLElement>('button')), $('mute'), $('logo')];
    const available = controls.filter(
      (control) => control.getClientRects().length > 0 && !(control instanceof HTMLButtonElement && control.disabled),
    );
    if (available.length === 0) return;
    const current = available.indexOf(document.activeElement as HTMLElement);
    if (current < 0) {
      available[0]!.focus();
      return;
    }
    const from = available[current]!.getBoundingClientRect();
    const origin = { x: from.left + from.width / 2, y: from.top + from.height / 2 };
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const candidate of available) {
      if (candidate === available[current]) continue;
      const rect = candidate.getBoundingClientRect();
      const dx = rect.left + rect.width / 2 - origin.x;
      const dy = rect.top + rect.height / 2 - origin.y;
      const forward = dx * direction.x + dy * direction.y;
      if (forward <= 0) continue;
      const across = Math.abs(dx * direction.y - dy * direction.x);
      const score = forward + across * 1.5;
      if (score < bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
    if (best) best.focus();
    else {
      const wrap = available.reduce((farthest, candidate) => {
        const rect = candidate.getBoundingClientRect();
        const currentRect = farthest.getBoundingClientRect();
        const projection = (rect.left + rect.width / 2) * direction.x + (rect.top + rect.height / 2) * direction.y;
        const farthestProjection =
          (currentRect.left + currentRect.width / 2) * direction.x +
          (currentRect.top + currentRect.height / 2) * direction.y;
        return projection < farthestProjection ? candidate : farthest;
      }, available[0]!);
      wrap.focus();
    }
  }

  private activateFocusedControl(): void {
    const active = document.activeElement;
    if (active instanceof HTMLButtonElement && !active.disabled) {
      active.click();
      return;
    }
    if (active instanceof HTMLSelectElement) return;
    if (this.mode === 'play') {
      this.placeCursor();
      return;
    }
    const first = this.panel.querySelector<HTMLButtonElement>('button:not(:disabled)');
    if (first) {
      first.focus();
      first.click();
    }
  }

  private placeCursor(): void {
    if (this.mode === 'play' && this.session.phase === 'answer' && this.cursorVisible) {
      this.session.tap(this.cursor.position);
    }
  }

  private moveGhost(ms: number): void {
    const target = this.bot?.next;
    if (!target || !this.ghost) return;
    const pull = 1 - Math.exp(-ms / 110);
    this.ghost = {
      x: this.ghost.x + (target.x - this.ghost.x) * pull,
      y: this.ghost.y + (target.y - this.ghost.y) * pull,
    };
  }

  private updatePrompt(): void {
    const text = this.promptText();
    if (this.prompt.textContent !== text) {
      this.prompt.textContent = text;
      this.prompt.dataset.phase = this.session.phase;
    }
    const answering = this.session.phase === 'answer' && this.mode !== 'result' && this.mode !== 'tag';
    this.prompt.style.setProperty('--left', answering ? String(1 - this.session.progress) : '0');
  }

  private promptText(): string {
    if (this.mode === 'result' || this.mode === 'tag') return '';
    const { session } = this;
    const { spec } = session.wave;
    switch (session.phase) {
      case 'ready':
        return this.mode === 'attract' ? 'Demo' : 'Get ready';
      case 'intro':
        return spec.title;
      case 'watch':
        return spec.enemies > 1 ? 'Watch the reds' : 'Watch the red';
      case 'cover':
        return spec.swap ? 'Side swap: the map turns' : 'Hold it';
      case 'answer': {
        const left = spec.enemies - session.taps.length;
        if (spec.enemies === 1) return 'Tap where it was';
        return session.taps.length === 0 ? `Tap ${left} reds` : `${left} more`;
      }
      case 'reveal': {
        const earned = session.waveHits.reduce((sum, hit) => sum + hit.points, 0);
        return earned > 0 ? `+${number.format(earned)}` : 'No points';
      }
      case 'done':
        return '';
    }
  }

  // Input and recovery

  private listen(): void {
    const canvas = $('view');
    canvas.addEventListener('pointerdown', (event) => {
      // One finger, main button: a palm on a touch screen must not spend the taps.
      if (!event.isPrimary || event.button !== 0) return;
      if (this.mode === 'attract') return this.start();
      if (this.mode !== 'play') return;
      const at = this.renderer.toMap(event.clientX, event.clientY, this.session.swapped);
      if (at) this.session.tap(at);
    });
    addEventListener('pointermove', () => {
      this.cursorVisible = false;
    });
    addEventListener('contextmenu', (event) => event.preventDefault());
    addEventListener('pointerdown', () => {
      if (this.mode === 'result') this.idleMs = RESULT_MS;
      if (this.mode === 'tag') this.idleMs = TAG_MS;
      if (this.mode === 'handoff') this.idleMs = DUEL_HANDOFF_MS;
    });
    addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || $<HTMLDialogElement>('operator').open) return;
      if (event.key.startsWith('Arrow')) {
        this.heldKeys.add(event.key);
        if (this.mode === 'play') this.cursorVisible = true;
        if (this.mode === 'result') this.idleMs = RESULT_MS;
        if (this.mode === 'tag') this.idleMs = TAG_MS;
        if (this.mode === 'handoff') this.idleMs = DUEL_HANDOFF_MS;
        event.preventDefault();
        return;
      }
      if (event.key === 'Escape' && (this.mode === 'play' || this.mode === 'handoff')) {
        this.leave();
        return;
      }
      if (this.mode === 'tag') {
        this.idleMs = TAG_MS;
        // Enter on a focused button is already a click.
        const onButton = event.key === 'Enter' && document.activeElement instanceof HTMLButtonElement;
        if (!onButton && this.tag?.key(event.key)) event.preventDefault();
        return;
      }
      if (event.key === ' ' || event.key === 'Enter') {
        const active = document.activeElement;
        if (active instanceof HTMLButtonElement || active instanceof HTMLSelectElement) return;
        event.preventDefault();
        if (this.mode === 'play') this.placeCursor();
        else this.panel.querySelector<HTMLButtonElement>('button:not(:disabled)')?.click();
      }
    });
    addEventListener('keyup', (event) => this.heldKeys.delete(event.key));
    addEventListener('blur', () => this.heldKeys.clear());
    addEventListener('resize', () => this.layout());
    addEventListener('error', (event) => this.recover(event.error ?? event.message));
    addEventListener('unhandledrejection', (event) => this.recover(event.reason));

    const mute = $<HTMLButtonElement>('mute');
    mute.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.muted = !this.sound.muted;
      mute.textContent = this.sound.muted ? 'Sound off' : 'Sound on';
      mute.ariaPressed = String(this.sound.muted);
    });

    const logo = $('logo');
    logo.addEventListener('click', (event) => {
      if (event.detail === 0) this.openOperator();
    });
    let hold = 0;
    const release = () => clearTimeout(hold);
    logo.addEventListener('pointerdown', () => {
      release();
      hold = window.setTimeout(() => this.openOperator(), HOLD_LOGO_MS);
    });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel']) logo.addEventListener(type, release);

    keepAwake();
  }

  private openOperator(): void {
    if (this.mode !== 'attract') this.showAttract();
    openOperator($<HTMLDialogElement>('operator'), this.health, this.board, this.hardBoard, this.options.map);
  }

  /** Any surprise ends in a fresh start screen, not a frozen booth. Scores are already saved. */
  private recover(error: unknown): void {
    this.health.recover(error);
    console.error('Last Ping recovered from', error);
    try {
      this.showAttract(true);
    } catch {
      location.reload();
    }
  }

  private layout(): void {
    // The prompt has its own strip above the map in every mode, so the map never jumps.
    const box = this.stage.getBoundingClientRect();
    const strip = Math.min(box.height * 0.12, parseFloat(getComputedStyle(this.prompt).fontSize) * 2.3);
    this.renderer.resize(new DOMRect(box.x, box.y + strip, box.width, box.height - strip));
  }
}

function safeStorage(): Storage | { getItem(): null; setItem(): void } {
  try {
    localStorage.getItem('last-ping.probe');
    return localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {} };
  }
}

/** Stops the booth screen from dimming. The lock is lost whenever the tab is hidden. */
function keepAwake(): void {
  const request = () => {
    if (document.visibilityState === 'visible') void navigator.wakeLock?.request('screen').catch(() => {});
  };
  document.addEventListener('visibilitychange', request);
  request();
}
