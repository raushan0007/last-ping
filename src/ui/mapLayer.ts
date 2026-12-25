import { centroid, halfTurn, type Vec } from '../core/geometry';
import type { GameMap, Landmark } from '../core/map';
import { COLOR, FONT } from './theme';

/** Room around the map square for shadows and platform sides, in map metres. */
export const LAYER_PADDING = 6;
const THICKNESS = 2.4;

/**
 * Draws the whole map once onto its own canvas. Frames then only copy that picture.
 * The turned view is a second picture, because labels, sides and shadows stay upright.
 */
export function drawMapLayer(map: GameMap, turned: boolean, pixelsPerMetre: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const side = Math.ceil((map.size + LAYER_PADDING * 2) * pixelsPerMetre);
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(pixelsPerMetre, pixelsPerMetre);
  ctx.translate(LAYER_PADDING, LAYER_PADDING);

  const view = (p: Vec) => (turned ? halfTurn(p, map.size) : p);
  const trace = (polygon: readonly Vec[], dy = 0) => {
    ctx.beginPath();
    polygon.map(view).forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y + dy) : ctx.lineTo(p.x, p.y + dy)));
    ctx.closePath();
  };
  const all = [...map.bridges, ...map.zones.map((zone) => zone.polygon)];

  ctx.save();
  ctx.filter = `blur(${1.4 * pixelsPerMetre}px)`;
  ctx.fillStyle = 'rgba(16, 36, 62, 0.22)';
  for (const polygon of all) {
    trace(polygon, 4.6);
    ctx.fill();
  }
  ctx.restore();

  ctx.lineJoin = 'round';
  ctx.fillStyle = COLOR.platformSide;
  for (let dy = THICKNESS; dy > 0; dy -= 0.2) {
    for (const polygon of all) {
      trace(polygon, dy);
      ctx.fill();
    }
  }
  for (const polygon of map.bridges) {
    trace(polygon);
    ctx.fillStyle = COLOR.bridge;
    ctx.fill();
  }
  for (const { polygon } of map.zones) {
    trace(polygon);
    ctx.fillStyle = COLOR.platform;
    ctx.fill();
  }
  for (const landmark of map.landmarks) drawLandmark(ctx, landmark, view(landmark.at));

  ctx.fillStyle = COLOR.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 3.1px ${FONT}`;
  for (const zone of map.zones) {
    const points = zone.polygon.map(view);
    const top = Math.min(...points.map((p) => p.y));
    ctx.globalAlpha = 0.62;
    ctx.fillText(zone.name, view(centroid(zone.polygon)).x, top + 3.2);
  }
  return canvas;
}

function drawLandmark(ctx: CanvasRenderingContext2D, { kind, size }: Landmark, at: Vec): void {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.strokeStyle = COLOR.detail;
  ctx.fillStyle = COLOR.detail;
  ctx.lineWidth = 0.7;
  const circle = (r: number) => {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
  };
  switch (kind) {
    case 'pad':
      circle(size);
      ctx.stroke();
      circle(size * 0.62);
      ctx.setLineDash([1.4, 1.2]);
      ctx.stroke();
      break;
    case 'ring':
      circle(size);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      circle(size * 0.3);
      ctx.fill();
      break;
    case 'tree':
      circle(size);
      ctx.fill();
      ctx.translate(-size * 0.2, -size * 0.25);
      ctx.fillStyle = '#dce9f3';
      circle(size * 0.55);
      ctx.fill();
      break;
    case 'crate':
      ctx.fillRect(-size / 2, -size / 2, size, size);
      ctx.strokeStyle = COLOR.platform;
      ctx.lineWidth = 0.35;
      ctx.beginPath();
      ctx.moveTo(-size / 2, -size / 2);
      ctx.lineTo(size / 2, size / 2);
      ctx.moveTo(size / 2, -size / 2);
      ctx.lineTo(-size / 2, size / 2);
      ctx.stroke();
      break;
    case 'stall':
      for (let i = 0; i < 4; i += 2) ctx.fillRect(-size / 2 + (i * size) / 4, -size / 2, size / 4, size);
      ctx.strokeRect(-size / 2, -size / 2, size, size);
      break;
    case 'mast':
      circle(size);
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2 + Math.PI / 4;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(angle) * size, Math.sin(angle) * size);
      }
      ctx.stroke();
      break;
    case 'crane':
      ctx.fillRect(-size, -0.7, size * 1.6, 1.4);
      ctx.fillRect(-1.6, -1.6, 3.2, 3.2);
      ctx.strokeRect(-size - 1, -1.4, 2.8, 2.8);
      break;
  }
  ctx.restore();
}
