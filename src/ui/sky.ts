import { createRng } from '../core/rng';
import { COLOR } from './theme';

interface Cloud {
  /** Resting place over the map, 0..1 on both axes. */
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly sprite: number;
  /** Side it comes in from: -1 left, 1 right. */
  readonly from: number;
  readonly delay: number;
}

/** Flat clouds: a few drift below the map, and a bank of them hides it between watch and tap. */
export class Sky {
  private readonly sprites: HTMLCanvasElement[];
  private readonly cover: Cloud[] = [];
  private readonly drift: Cloud[] = [];

  constructor() {
    const rng = createRng(20);
    this.sprites = Array.from({ length: 4 }, () => drawCloud(rng));
    // A loose grid covers the square without holes and still looks natural.
    for (let row = 0; row < 5; row++) {
      for (let column = 0; column < 4; column++) {
        this.cover.push({
          x: (column + 0.5 + (rng() - 0.5) * 0.3) / 4,
          y: (row + 0.6 + (rng() - 0.5) * 0.3) / 5,
          scale: 0.5 + rng() * 0.12,
          sprite: Math.floor(rng() * 4),
          from: column < 2 ? -1 : 1,
          delay: rng() * 0.3,
        });
      }
    }
    for (let i = 0; i < 7; i++) {
      this.drift.push({
        x: rng(),
        y: (i + rng()) / 7,
        scale: 0.14 + rng() * 0.2,
        sprite: i % 4,
        from: 1,
        delay: 0.4 + rng() * 0.6,
      });
    }
  }

  drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number, seconds: number): void {
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, COLOR.skyTop);
    gradient.addColorStop(1, COLOR.skyBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 0.42;
    for (const cloud of this.drift) {
      const w = Math.max(width, height) * cloud.scale;
      const span = width + w * 2;
      const x = ((cloud.x * span + seconds * 9 * cloud.delay) % span) - w;
      const sprite = this.sprites[cloud.sprite]!;
      ctx.drawImage(sprite, x, cloud.y * height - w * 0.3, w, (w * sprite.height) / sprite.width);
    }
    ctx.globalAlpha = 1;
  }

  /** `amount` 0 is a clear map, 1 a hidden one. Clouds slide in and out from the sides. */
  drawCover(
    ctx: CanvasRenderingContext2D,
    square: { x: number; y: number; side: number },
    amount: number,
    opacity: number,
    leaving: boolean,
  ): void {
    if (amount <= 0) return;
    for (const cloud of this.cover) {
      const local = Math.max(0, Math.min(1, (amount - cloud.delay * (1 - amount)) / 1));
      const eased = 1 - (1 - local) ** 3;
      const w = square.side * cloud.scale;
      const sprite = this.sprites[cloud.sprite]!;
      const h = (w * sprite.height) / sprite.width;
      const travel = (1 - eased) * square.side * 0.9 * cloud.from * (leaving ? 1.15 : 1);
      ctx.globalAlpha = Math.min(1, eased * 1.6) * opacity;
      ctx.drawImage(
        sprite,
        square.x + cloud.x * square.side - w / 2 + travel,
        square.y + cloud.y * square.side - h / 2,
        w,
        h,
      );
    }
    ctx.globalAlpha = 1;
  }
}

function drawCloud(rng: () => number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 330;
  const ctx = canvas.getContext('2d')!;
  const puffs = Array.from({ length: 7 }, (_, i) => {
    const t = i / 6;
    const r = 52 + Math.sin(t * Math.PI) * 62 + rng() * 16;
    return { x: 80 + t * 400, y: 235 - r * 0.62, r };
  });
  const shape = (dy: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (const { x, y, r } of puffs) {
      ctx.moveTo(x + r, y + dy);
      ctx.arc(x, y + dy, r, 0, Math.PI * 2);
    }
    ctx.roundRect(40, 175 + dy, 480, 95, 48);
    ctx.fill();
  };
  shape(14, '#d5e8f5');
  shape(0, COLOR.cloud);
  return canvas;
}
