/** Prints the score spread for simulated players: `npm run balance`. */
import { playThrough, SKILLS } from '../src/core/bot';
import { analyse, rankTitle } from '../src/core/insights';
import { MAPS } from '../src/core/maps';
import { createRng } from '../src/core/rng';
import { maxGameMs, Session } from '../src/core/session';

const GAMES = 400;
console.log(`Longest possible game: ${(maxGameMs() / 1000).toFixed(1)} s`);
for (const map of MAPS) {
  for (const [name, skill] of Object.entries(SKILLS)) {
    const scores: number[] = [];
    let misses = 0;
    let blind = 0;
    let time = 0;
    for (let seed = 0; seed < GAMES; seed++) {
      const session = new Session(map, seed);
      const update = session.update.bind(session);
      session.update = (ms) => {
        time += ms;
        update(ms);
      };
      playThrough(session, skill, createRng(seed ^ 0x5bd1e995));
      scores.push(session.score);
      const insights = analyse(map, session.hits);
      misses += insights.averageMiss;
      if (insights.blindSpot) blind++;
    }
    scores.sort((a, b) => a - b);
    const at = (share: number) => scores[Math.floor(share * (GAMES - 1))]!;
    console.log(
      `${map.name} ${name.padEnd(9)} p10 ${at(0.1)}  median ${at(0.5)} (${rankTitle(at(0.5))})  p90 ${at(0.9)}` +
        `  miss ${(misses / GAMES).toFixed(1)} m  blind spot ${Math.round((100 * blind) / GAMES)}%` +
        `  length ${(time / GAMES / 1000).toFixed(0)} s`,
    );
  }
}
