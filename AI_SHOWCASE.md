# How AI agents and JetBrains tools built Last Ping

## Who did what

- **Raushan** directed the project, ran Junie in WebStorm, play-tested the game and asked for Hard mode
  after playing it.
- **Claude (Anthropic), outside the IDE,** proposed the concept and wrote the first version: rules,
  drawing, tests, endurance test, the task files for Junie and these documents. It also checked the
  finished code.
- **Junie, in WebStorm,** built the four features below. Each is one commit with Junie as co-author.

## What Junie built in WebStorm

The rules for the agent are in `.junie/AGENTS.md`. The first three tasks are in `docs/junie-tasks`.

| Task | Result | Tests added | Commit |
|---|---|---|---|
| Second map | Atoll, eight districts around a lagoon, and a map choice in the booth panel | The existing map tests run on every map | `796a5d2` |
| Keyboard and gamepad | A cursor with acceleration that still moves the right way when the map is turned, and buttons that work without a mouse | `tests/cursor.test.ts` | `eaf12ab` |
| Duel | Two players on the same waves, a handoff screen, a winner or a tie | `tests/duel.test.ts` | `9441814` |
| Hard mode | Its own twelve waves and its own daily top 10. Normal scores stay untouched | Waves, game length and separate boards | `03e69f4` |

All in one day, 25 December 2026. The unit tests grew from 39 to 62.

## What worked

**Rules that a test can check.** The core has no screen and no clock, so an agent can prove its own work.
Each new map has to pass 300 generated games for fair spacing and reachable paths. On Atoll the median
scores of simulated players stay within 2% of the first map.

**One task, one file, one commit.** Each task file says what must be true at the end. The history shows
who built what.

## What did not

**Slow tests looked like failures.** Some tests play hundreds of games. On a busy laptop two or three ran
out of the default five seconds, although every result was right. With Hard mode the limit went up to 30
seconds. No test was made easier.

**A new button can break an old shortcut.** Enter and Space on the start screen press the first button.
Hard mode put its Normal and Hard buttons above Play, so the shortcut now picks Normal instead of
starting a game. The unit tests did not catch it, a run in a real browser did. The arrow keys reach Play.
