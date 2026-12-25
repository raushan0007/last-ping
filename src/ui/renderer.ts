import { alongPath, halfTurn, type Vec } from '../core/geometry';
import type { GameMap } from '../core/map';
import { CLEAN, DEAD_ON } from '../core/scoring';
import type { Hit, Session } from '../core/session';
import type { Insights } from '../core/insights';
import { drawMapLayer, LAYER_PADDING } from './mapLayer';
import { Sky } from './sky';
import { COLOR, FONT } from './theme';

interface Square {
  x: number;
  y: number;
  side: number;
}

export interface Scene {
  readonly session: Session | null;
  /** Set on the result screen: draws every tap of the game. */
  readonly review: Insights | null;
  /** Pointer of the demo player. */
  readonly ghost: Vec | null;
  /** Keyboard or gamepad cursor, in map metres. */
  readonly cursor: Vec | null;
  readonly seconds: number;
}

const COVER_IN = 0.45;
const COVER_OUT_MS = 380;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sky = new Sky();
  private layers: [HTMLCanvasElement, HTMLCanvasElement] | null = null;
  private square: Square = { x: 0, y: 0, side: 100 };
  private width = 0;
  private height = 0;
  private dpr = 1;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly map: GameMap,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  /** Fits the map into `stage`, the free part of the layout. */
  resize(stage: DOMRect): void {
    this.width = innerWidth;
    this.height = innerHeight;
    // A 4K booth screen gains nothing from more than 2x, and weak laptops lose frames.
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    const padded = Math.min(stage.width, stage.height);
    const side = Math.max(120, padded / (1 + LAYER_PADDING / 100));
    this.square = {
      x: stage.x + (stage.width - side) / 2,
      y: stage.y + (stage.height - side) / 2,
      side,
    };
    this.redrawMap();
  }

  redrawMap(): void {
    const scale = (this.square.side / this.map.size) * this.dpr;
    this.layers = [drawMapLayer(this.map, false, scale), drawMapLayer(this.map, true, scale)];
  }

  /** Screen position to map metres, or null outside the map. */
  toMap(clientX: number, clientY: number, turned: boolean): Vec | null {
    const p = {
      x: ((clientX - this.square.x) / this.square.side) * this.map.size,
      y: ((clientY - this.square.y) / this.square.side) * this.map.size,
    };
    const slack = 3;
    if (p.x < -slack || p.y < -slack || p.x > this.map.size + slack || p.y > this.map.size + slack) return null;
    return turned ? halfTurn(p, this.map.size) : p;
  }

  toScreen(p: Vec, turned: boolean): Vec {
    const q = turned ? halfTurn(p, this.map.size) : p;
    const scale = this.square.side / this.map.size;
    return { x: this.square.x + q.x * scale, y: this.square.y + q.y * scale };
  }

  draw({ session, review, ghost, cursor, seconds }: Scene): void {
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.sky.drawBackground(ctx, this.width, this.height, this.calm.matches ? 0 : seconds);

    const swapping = session?.phase === 'cover' && session.wave.spec.swap;
    const turned = review ? false : (session?.swapped ?? false);
    this.drawMap(turned, swapping ? clamp01((session!.progress - 0.3) / 0.45) : null);

    if (review && session) {
      this.drawReview(session.hits, review);
      return;
    }
    if (!session) return;

    if (session.phase === 'watch') this.drawBlips(session);
    if (session.phase === 'answer' || session.phase === 'reveal') {
      session.taps.forEach((tap) => this.drawTap(tap, turned));
    }
    if (session.phase === 'reveal') this.drawReveal(session);
    this.drawClouds(session);
    if (cursor) this.drawCursor(this.toScreen(cursor, turned));
    if (ghost && session.phase === 'answer') this.drawGhost(this.toScreen(ghost, turned));
  }

  private get scale(): number {
    return this.square.side / this.map.size;
  }

  /** `turn` runs 0 to 1 while the map turns to its new side, otherwise null. */
  private drawMap(turned: boolean, turn: number | null): void {
    const { ctx, square } = this;
    if (!this.layers) return;
    const pad = LAYER_PADDING * this.scale;
    const paint = (layer: HTMLCanvasElement) =>
      ctx.drawImage(layer, square.x - pad, square.y - pad, square.side + pad * 2, square.side + pad * 2);
    const now = this.layers[turned ? 1 : 0];
    if (turn === null || turn >= 1) return paint(now);

    const before = this.layers[turned ? 0 : 1];
    if (this.calm.matches) return paint(turn < 0.5 ? before : now);
    ctx.save();
    ctx.translate(square.x + square.side / 2, square.y + square.side / 2);
    ctx.rotate(Math.PI * easeInOut(turn));
    ctx.translate(-square.x - square.side / 2, -square.y - square.side / 2);
    paint(before);
    ctx.restore();
  }

  private drawBlips(session: Session): void {
    const t = session.progress;
    for (const blip of session.wave.blips) {
      const at = this.toScreen(alongPath(blip.path, t), session.swapped);
      this.drawBlip(at, blip.side, session.elapsed);
    }
  }

  private drawBlip(at: Vec, side: 'enemy' | 'friend', elapsed: number): void {
    const { ctx, scale } = this;
    const pop = clamp01(elapsed / 120);
    const r = scale * 2.1 * (0.6 + 0.4 * pop);
    const colour = COLOR[side];
    ctx.save();
    ctx.translate(at.x, at.y);
    const wave = (elapsed % 700) / 700;
    ctx.globalAlpha = 1 - wave;
    ctx.strokeStyle = colour;
    ctx.lineWidth = scale * 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, r + wave * scale * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = colour;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = scale * 0.7;
    ctx.beginPath();
    // Shape and colour both tell the sides apart, for players who cannot see red and blue.
    if (side === 'enemy') ctx.arc(0, 0, r, 0, Math.PI * 2);
    else {
      ctx.moveTo(0, -r * 1.25);
      ctx.lineTo(r * 1.2, r * 0.9);
      ctx.lineTo(-r * 1.2, r * 0.9);
      ctx.closePath();
    }
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  private drawTap(tap: Vec, turned: boolean): void {
    const { ctx, scale } = this;
    const at = this.toScreen(tap, turned);
    ctx.strokeStyle = COLOR.tap;
    ctx.lineWidth = Math.max(2, scale * 0.6);
    ctx.beginPath();
    ctx.arc(at.x, at.y, scale * 2.6, 0, Math.PI * 2);
    ctx.moveTo(at.x - scale * 3.8, at.y);
    ctx.lineTo(at.x - scale * 1.2, at.y);
    ctx.moveTo(at.x + scale * 1.2, at.y);
    ctx.lineTo(at.x + scale * 3.8, at.y);
    ctx.stroke();
  }

  private drawCursor(at: Vec): void {
    const { ctx, scale } = this;
    ctx.save();
    ctx.strokeStyle = COLOR.ink;
    ctx.fillStyle = COLOR.gold;
    ctx.lineWidth = Math.max(2, scale * 0.65);
    ctx.beginPath();
    ctx.arc(at.x, at.y, scale * 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(at.x - scale * 4.2, at.y);
    ctx.lineTo(at.x - scale * 1.8, at.y);
    ctx.moveTo(at.x + scale * 1.8, at.y);
    ctx.lineTo(at.x + scale * 4.2, at.y);
    ctx.moveTo(at.x, at.y - scale * 4.2);
    ctx.lineTo(at.x, at.y - scale * 1.8);
    ctx.moveTo(at.x, at.y + scale * 1.8);
    ctx.lineTo(at.x, at.y + scale * 4.2);
    ctx.stroke();
    ctx.restore();
  }

  private drawReveal(session: Session): void {
    const { ctx, scale } = this;
    const turned = session.swapped;
    for (const blip of session.wave.blips) {
      if (blip.side === 'friend') this.drawBlip(this.toScreen(blip.last, turned), 'friend', 9999);
    }
    const grow = easeInOut(clamp01(session.elapsed / 260));
    for (const hit of session.waveHits) {
      const target = this.toScreen(hit.target, turned);
      if (hit.tap) {
        const tap = this.toScreen(hit.tap, turned);
        ctx.strokeStyle = COLOR.enemy;
        ctx.lineWidth = Math.max(2, scale * 0.6);
        ctx.beginPath();
        ctx.moveTo(tap.x, tap.y);
        ctx.lineTo(tap.x + (target.x - tap.x) * grow, tap.y + (target.y - tap.y) * grow);
        ctx.stroke();
      }
      this.drawBlip(target, 'enemy', 9999);
      this.drawVerdict(hit, target);
    }
  }

  private drawVerdict(hit: Hit, target: Vec): void {
    const { ctx, scale } = this;
    const text = !hit.tap
      ? 'Missed'
      : hit.metres <= DEAD_ON
        ? 'Dead on'
        : hit.fooled
          ? 'That was blue'
          : `${hit.metres.toFixed(1)} m off`;
    const size = Math.max(13, scale * 3.1);
    ctx.font = `750 ${size}px ${FONT}`;
    const width = ctx.measureText(text).width + size;
    const height = size * 1.55;
    const x = Math.max(4, Math.min(this.width - width - 4, target.x - width / 2));
    const above = target.y - scale * 4.4 - height;
    const y = above < this.square.y - scale * 4 ? target.y + scale * 4.4 : above;
    ctx.fillStyle = hit.metres <= DEAD_ON ? COLOR.gold : COLOR.ink;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, height / 2);
    ctx.fill();
    ctx.fillStyle = hit.metres <= DEAD_ON ? COLOR.ink : '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + width / 2, y + height * 0.54);
  }

  private drawClouds(session: Session): void {
    const { phase, progress, elapsed } = session;
    const swap = session.wave.spec.swap;
    let amount = 0;
    let leaving = false;
    if (phase === 'cover') {
      const comeIn = swap ? 0.22 : COVER_IN;
      amount = clamp01(progress / comeIn);
    } else if (phase === 'answer' && elapsed < COVER_OUT_MS) {
      amount = 1 - elapsed / COVER_OUT_MS;
      leaving = true;
    }
    // During a side swap the turning map shows through, so the turn is never a surprise.
    const opacity = swap && phase === 'cover' && progress > 0.22 && progress < 0.85 ? 0.3 : 1;
    if (this.calm.matches) {
      if (amount > 0) this.sky.drawCover(this.ctx, this.square, 1, amount * opacity, leaving);
      return;
    }
    this.sky.drawCover(this.ctx, this.square, amount, opacity, leaving);
  }

  /** The demo player's hand, so nobody mistakes the demo for a running game. */
  private drawGhost(at: Vec): void {
    const { ctx, scale } = this;
    const s = Math.max(1, scale * 0.24);
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(s, s);
    ctx.beginPath();
    for (const [i, [x, y]] of (
      [[0, 0], [0, 25], [6, 19.5], [10.5, 29], [15, 27], [10.7, 17.8], [18.5, 17.5]] as const
    ).entries()) {
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = COLOR.ink;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  private drawReview(hits: readonly Hit[], insights: Insights): void {
    const { ctx, scale } = this;
    const worst = insights.zones[0]?.zone;
    if (worst) {
      ctx.beginPath();
      worst.polygon.forEach((p, i) => {
        const q = this.toScreen(p, false);
        if (i === 0) ctx.moveTo(q.x, q.y);
        else ctx.lineTo(q.x, q.y);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 200, 61, 0.42)';
      ctx.fill();
      ctx.strokeStyle = COLOR.gold;
      ctx.lineWidth = scale * 0.7;
      ctx.stroke();
    }
    for (const hit of hits) {
      const target = this.toScreen(hit.target, false);
      const close = hit.metres <= CLEAN;
      if (hit.tap) {
        const tap = this.toScreen(hit.tap, false);
        ctx.strokeStyle = COLOR.ink;
        ctx.globalAlpha = close ? 0.55 : 0.9;
        ctx.lineWidth = Math.max(1.5, scale * 0.35);
        ctx.beginPath();
        ctx.moveTo(target.x, target.y);
        ctx.lineTo(tap.x, tap.y);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = COLOR.ink;
        ctx.beginPath();
        ctx.arc(tap.x, tap.y, scale * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = hit.tap ? COLOR.enemy : '#fff';
      ctx.strokeStyle = hit.tap ? '#fff' : COLOR.enemy;
      ctx.lineWidth = Math.max(1.5, scale * 0.45);
      ctx.beginPath();
      ctx.arc(target.x, target.y, scale * 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}
