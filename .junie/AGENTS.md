# Last Ping: guide for coding agents

Last Ping is a booth game. Red blips flash on a map, clouds hide it, the player taps where the
reds were last. A game takes about 75 seconds and has to run all day without staff.

## Commands

- `npm run dev`: start the game with live reload
- `npm test`: unit tests (Vitest). Run after every change
- `npm run build`: type check, build, and pack `dist/last-ping.html`
- `npm run balance`: scores of simulated players for every map
- `npm run soak -- --games 20`: plays real games in Chrome and checks for leaks. Build first

## Layout

- `src/core/`: rules, scoring, maps, insights. No DOM, no clock, no `Math.random()`. Everything
  random goes through `createRng(seed)`, so a seed always gives the same game
- `src/ui/`: canvas drawing, panels, sound and the app loop
- `tests/`: one file per part of `src/core/`

## Rules

- TypeScript strict. No `any`, no new runtime dependencies
- Positions are in map metres from the top left. Only `Renderer` knows about pixels, and only
  the renderer turns the view for a side swap
- One rule for the player: tap where the reds were last. No feature may need a tutorial
- Red circles and blue triangles: colour is never the only signal
- All names, maps, sounds and drawings are original. Do not copy anything from another game
- Every screen must return to the start screen by itself when nobody touches it
- No network calls, accounts or personal data
- New behaviour in `src/core/` comes with a test. Never weaken a test to make it pass
