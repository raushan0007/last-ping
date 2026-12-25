# Last Ping

**Red blips flash. Tap where you last saw them.**

Last Ping is a 75-second map awareness game for an event booth. Aim trainers are everywhere. This
one trains the other half of a team shooter or a MOBA: glancing at the map, holding it in your
head, and still knowing where everyone was a second later.

![A wave with two reds to remember and one blue to ignore](docs/images/watch.png)

Entry for the Cloud9 x JetBrains Sky's The Limit Hackathon 2026, category 3, Event Mini Game.
Last Ping is not owned or endorsed by Cloud9, JetBrains or any game publisher. All names, maps,
drawings and sounds are original.

## Play

- **Online:** https://raushan0007.github.io/last-ping/
- **At a booth, without Wi-Fi:** run `npm run build` and double-click `dist/last-ping.html`.
  The whole game is that one 174 kB file.
- **From source:** Node 22 or newer, then `npm install` and `npm run dev`.

Mouse, touch, keyboard or gamepad, any screen from a phone to a portrait kiosk. With the keyboard, the
arrow keys move the cursor and the buttons, and Space or Enter places a tap or presses a button.

## How a game goes

1. **Watch.** Reds flash on the map for about a second. Some move. Blue triangles are friends.
2. **Hold it.** Clouds roll over the map, so the after-image is gone and only memory is left.
3. **Tap.** One tap for every red, in any order. Close is good, dead on is better.
4. **See it.** Lines show how far off each tap was.

Twelve waves add one idea at a time: more reds, blues to ignore, movers, a half-second blink. On a
**side swap** the map turns half a circle while you hold, like changing sides in a match.

**Hard** shows up to five moving reds and flashes as short as 0.4 seconds, with its own top 10.
**Duel** gives two people the same waves one after the other and then names the winner. There are two
maps, Skydock and Atoll. Staff choose one in the booth panel, or add `?map=atoll` to the address.

The result screen shows every tap of the game on one map and gives one coaching tip, such as
"Depot is your blind spot: 9.4 m off there, 3.1 m everywhere else."

![Result screen with all taps and a tip](docs/images/result.png)

## Made for a booth

| Need | How it works |
|---|---|
| No tutorial | A demo hand plays the real game on the start screen until someone presses Play |
| A queue that moves | A Normal game takes 70 to 85 seconds and can never run past 110, a Hard one never past 120 |
| Clean reset | Every screen returns to the start by itself. A player who walks away is noticed after three waves without a tap |
| A reason to come back | Top 10 of the day with three-letter tags and a filter for rude ones |
| No Wi-Fi, no accounts | One file. Scores stay on the machine: three letters, a number and a time |
| Staff control | Hold the red dot at the top left for 1.5 seconds: games played, frame time, recovered errors, map choice, CSV export for each board, full screen, guarded reset |
| Errors | Any error is counted and leads to a fresh start screen. Scores are already saved |
| Tournaments | `?seed=finals` gives every player the same waves |
| Colour blindness, motion | Reds are circles and blues are triangles. The reduced-motion setting replaces sliding and turning with fades and cuts |

### Endurance test

`npm run build && npm run soak -- --games 300 --speed 40` plays real games in Chrome through pointer
events, at 40 times speed, with every tenth player walking away.

Result of the first version on 25 December 2026, headless Chromium 158, 1280 x 720, no graphics card:

| | After 30 games | After 300 games |
|---|---|---|
| Memory after clean-up | 2.0 MB | 2.3 MB |
| Page elements | 90 | 90 |
| Frame time, 95% under | 17 ms | 17 ms |
| Errors | 0 | 0 |

33 players walked away in between, and every time the start screen came back by itself.
Finished games were all stored. Together that is about six hours of play. The current version, with Hard
mode, Duel and Atoll, passed the same checks over 100 games of Normal mode on the same day.

## Is the tip honest?

With eight zones and three reds in each, one zone always looks worst by luck. A plain average called
a "blind spot" in 9 of 10 games of a simulated player who had none. So Last Ping shuffles the misses
over the zones 200 times and only names a blind spot when luck gives such a gap in at most 1 of 10
shuffles. A test in `tests/insights.test.ts` keeps false alarms under 15%.

`npm run balance` plays 400 games each with three simulated players, to check that better memory
means a better score:

| Simulated player | Median, Skydock | Median, Atoll | Average miss | Game length |
|---|---|---|---|---|
| Newcomer | 14,730 | 14,560 | 9.7 m | 83 s |
| Regular | 24,550 | 24,640 | 5.7 m | 76 s |
| Expert | 37,170 | 37,180 | 2.8 m | 70 s |

These are models, not people. The rank titles need a second look after a real event.

## Code

```
src/core/   rules, scoring, maps, insights. No DOM and no clock, same seed gives the same game
src/ui/     canvas, panels, sound, app loop
tests/      62 unit tests
scripts/    balance report, endurance test, single-file build
```

TypeScript and Vite, no runtime dependencies. Sounds are synthesised and the map is drawn in code,
so there are no asset files apart from the font (Archivo, SIL Open Font License, see
`public/FONT-LICENSE.txt`).

`npm test` runs the unit tests. The workflow in `.github/workflows` can run them and
publish the game to GitHub Pages.

## How it was built

See [docs/METHODOLOGY.md](docs/METHODOLOGY.md) for the approach and
[AI_SHOWCASE.md](AI_SHOWCASE.md) for the work with JetBrains tools and AI agents.

## Licence

[MIT](LICENSE)
