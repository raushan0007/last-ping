import { Bot, SKILLS } from '../core/bot';
import type { Vec } from '../core/geometry';
import { Health } from '../core/health';
import { analyse, type Insights } from '../core/insights';
import { isAllowedTag, Leaderboard, type Entry } from '../core/leaderboard';
import type { GameMap } from '../core/map';
import { createRng, hashSeed } from '../core/rng';
import { accuracy } from '../core/scoring';
import { Session, type SessionEvent } from '../core/session';
import { Sound } from './audio';
import { openOperator } from './operator';
import { attractPanel, number, playPanel, resultPanel, tagPanel, type PlayPanel, type TagPanel } from './panel';
import { Renderer } from './renderer';

type Mode = 'attract' | 'play' | 'tag' | 'result';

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
const HOLD_LOGO_MS = 1500;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Ties the game rules to the screen: one loop, four modes, and a safe way back to the start. */
export class App {
  readonly health = new Health(Date.now());
  readonly board: Leaderboard;
  mode: Mode = 'attract';
  session: Session;
  private readonly renderer: Renderer;
  private readonly sound = new Sound();
  private readonly panel = $('panel');
  private readonly prompt = $('prompt');
  private readonly stage = $('stage');
  private bot: Bot | null = null;
  private ghost: Vec | null = null;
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
    this.renderer = new Renderer($<HTMLCanvasElement>('view'), options.map);
    this.session = this.newSession();
    this.listen();
    this.layout();
    this.showAttract();
    void document.fonts?.ready.then(() => this.renderer.redrawMap());
    requestAnimationFrame(this.frame);
  }

  // Modes

  showAttract(): void {
    this.setMode('attract');
    this.session = this.newSession();
    this.bot = new Bot(this.session, SKILLS.expert, createRng(Date.now()));
    this.ghost = { x: 50, y: 50 };
    this.panel.replaceChildren(...attractPanel(this.board.top(new Date()), () => this.start()));
    this.layout();
  }

  start(): void {
    this.sound.unlock();
    this.setMode('play');
    this.session = this.newSession();
    this.play = playPanel(() => this.leave());
    this.panel.replaceChildren(...this.play.nodes);
    this.layout();
  }

  private leave(): void {
    this.health.abandoned++;
    this.showAttract();
  }

  private finish(): void {
    const { session } = this;
    const now = new Date();
    this.health.games++;
    this.sound.finish();
    const onBoard = this.board.makesBoard(session.score, now);
    this.entry = this.board.add('', session.score, now);
    this.review = analyse(this.options.map, session.hits);
    if (onBoard) this.showTag();
    else this.showResult();
  }

  private showTag(): void {
    this.setMode('tag');
    this.idleMs = TAG_MS;
    this.tag = tagPanel(
      this.session.score,
      isAllowedTag,
      (name) => {
        if (this.entry) this.entry = this.board.sign(this.entry, name);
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
        this.board.rank(this.session.score, now),
        this.board.top(now),
        this.entry,
        { onAgain: () => this.start(), onHome: () => this.showAttract() },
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
    if (mode === 'attract' || mode === 'play') {
      this.review = null;
      this.entry = null;
    }
  }

  private newSession(): Session {
    const { eventSeed, map } = this.options;
    const seed = eventSeed ? hashSeed(eventSeed) : Math.floor(Math.random() * 2 ** 32);
    return new Session(map, seed, (event) => this.onEvent(event));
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
    // Fast-forward in small steps, so that a fast test plays the same rules.
    for (let left = delta * this.options.speed; left > 0; left -= 50) this.advance(Math.min(50, left));
    this.gameTime += delta;
    this.play?.update(this.session);
    this.updatePrompt();
    this.renderer.draw({
      session: this.session,
      review: this.mode === 'tag' || this.mode === 'result' ? this.review : null,
      ghost: this.ghost,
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
      else if (session.idleWaves >= IDLE_WAVES_LIMIT && session.phase === 'intro') this.leave();
      return;
    }
    this.idleMs -= ms;
    if (this.idleMs <= 0) {
      if (this.mode === 'tag') this.showResult();
      else this.showAttract();
    }
  }

  private playPings(): void {
    const { session } = this;
    if (session.phase !== 'watch') return;
    const reds = session.enemies.length;
    if (this.pings < reds && session.elapsed >= this.pings * 110) this.sound.ping(this.pings++);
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
    addEventListener('contextmenu', (event) => event.preventDefault());
    addEventListener('pointerdown', () => {
      if (this.mode === 'result') this.idleMs = RESULT_MS;
      if (this.mode === 'tag') this.idleMs = TAG_MS;
    });
    addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || $<HTMLDialogElement>('operator').open) return;
      if (this.mode === 'tag') {
        this.idleMs = TAG_MS;
        // Enter on a focused button is already a click.
        const onButton = event.key === 'Enter' && document.activeElement instanceof HTMLButtonElement;
        if (!onButton && this.tag?.key(event.key)) event.preventDefault();
      } else if (event.key === 'Escape' && this.mode === 'play') this.leave();
    });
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
    openOperator($<HTMLDialogElement>('operator'), this.health, this.board, this.options.map);
  }

  /** Any surprise ends in a fresh start screen, not a frozen booth. Scores are already saved. */
  private recover(error: unknown): void {
    this.health.recover(error);
    console.error('Last Ping recovered from', error);
    try {
      this.showAttract();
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
