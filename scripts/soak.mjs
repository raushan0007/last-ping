/**
 * Booth endurance test. Plays many games in a real browser through real pointer events,
 * including players who walk away, and checks that nothing grows, slows down or sticks.
 *
 *   npm run build && npm run soak -- --games 200 --speed 20
 *
 * Uses the installed Chrome. Set BROWSER_PATH to use another Chromium.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const option = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? fallback : Number(process.argv[at + 1]);
};
const games = option('games', 200);
const speed = option('speed', 20);

const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const { BROWSER_PATH } = process.env;
const browser = await chromium.launch({
  ...(BROWSER_PATH ? { executablePath: BROWSER_PATH } : { channel: 'chrome' }),
  args: ['--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(new URL(`?soak=${speed}`, server.resolvedUrls.local[0]).href);

// The player runs inside the page: it reads the answers, then taps the canvas like a finger.
await page.evaluate(() => {
  const app = window.lastPing;
  const canvas = document.getElementById('view');
  const stats = { started: 0, walkedAway: 0, longest: 0 };
  window.soak = stats;
  let leaveAt = Infinity;
  let seen = null;
  let wave = -1;
  let spent = 0;
  let last = performance.now();
  const tick = () => {
    const now = performance.now();
    const { session, mode } = app;
    if (mode === 'attract') {
      stats.started++;
      // Every tenth player walks away in the middle of the game.
      leaveAt = stats.started % 10 === 0 ? 4 : Infinity;
      if (leaveAt < Infinity) stats.walkedAway++;
      wave = -1;
      spent = 0;
      document.getElementById('play').click();
    } else if (mode === 'play') {
      if (seen !== session) seen = session;
      spent += (now - last) * app.options.speed;
      stats.longest = Math.max(stats.longest, spent);
      if (session.phase === 'answer' && session.waveIndex !== wave && session.waveIndex < leaveAt) {
        wave = session.waveIndex;
        for (const { last: target } of session.enemies) {
          const miss = () => (Math.random() - 0.5) * 12;
          const at = app.renderer.toScreen({ x: target.x + miss(), y: target.y + miss() }, session.swapped);
          const init = { clientX: at.x, clientY: at.y, isPrimary: true, button: 0, bubbles: true };
          canvas.dispatchEvent(new PointerEvent('pointerdown', init));
        }
      }
    } else if (mode === 'tag') {
      for (const letter of 'BOT') document.querySelector(`[data-letter="${letter}"]`).click();
      document.getElementById('save').click();
    } else {
      document.getElementById('home').click();
    }
    last = now;
    requestAnimationFrame(tick);
  };
  tick();
});

const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
const measure = async () => {
  await cdp.send('HeapProfiler.collectGarbage');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const metric = (name) => metrics.find((m) => m.name === name).value;
  const state = await page.evaluate(() => {
    const { health, board } = window.lastPing;
    const { started, walkedAway, longest } = window.soak;
    return {
      finished: health.games,
      left: health.abandoned,
      recovered: health.recovered,
      lastError: health.lastError,
      p95: health.percentile(0.95),
      scores: board.size,
      started,
      walkedAway,
      longest,
    };
  });
  return {
    ...state,
    heapMb: metric('JSHeapUsedSize') / 1048576,
    nodes: metric('Nodes'),
    listeners: metric('JSEventListeners'),
  };
};

const samples = [];
const step = Math.max(1, Math.floor(games / 10));
for (let next = step; samples.length < 10; next += step) {
  await page.waitForFunction((n) => window.lastPing.health.games >= n, next, { timeout: 600_000 });
  const sample = await measure();
  samples.push(sample);
  console.log(
    `${String(sample.finished).padStart(5)} games  heap ${sample.heapMb.toFixed(2)} MB  nodes ${sample.nodes}` +
      `  listeners ${sample.listeners}  frame p95 ${sample.p95} ms  recovered ${sample.recovered}`,
  );
}
await browser.close();
await server.close();

const first = samples[1];
const end = samples.at(-1);
const checks = [
  ['no page errors', errors.length === 0 && end.recovered === 0],
  ['every walk-away game reset itself', end.left >= end.walkedAway - 1],
  ['every finished game was stored', end.scores === end.finished],
  ['heap grew less than 2 MB', end.heapMb - first.heapMb < 2],
  ['page size stayed level', end.nodes <= first.nodes * 1.5 + 200],
  ['listeners stayed level', end.listeners <= first.listeners * 1.5 + 50],
  ['no game ran past two minutes', end.longest < 125_000],
];
for (const [name, ok] of checks) console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
mkdirSync('reports', { recursive: true });
writeFileSync('reports/soak.json', JSON.stringify({ games, speed, errors, samples }, null, 2));
if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
