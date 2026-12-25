# Task 2: play without a mouse or touch screen

Some booths have a gamepad or only a keyboard. Players who cannot use a mouse need this too.

## Build

1. A cursor on the map, moved by arrow keys or the left stick, placed with Space, Enter or the
   south button. It appears with the first key or stick move and hides on the next pointer move.
2. Holding a direction speeds the cursor up, so crossing the map takes under one second.
3. Directions follow the screen, also after a side swap.
4. Every button of the game can be reached and pressed the same way.

Put the movement maths in `src/core/cursor.ts` without DOM or clock, and feed it from `App`.

## Done when

- `tests/cursor.test.ts` covers speed-up, the map border and a turned view
- A full game, signing the board and starting the next game work with only a keyboard
- `npm test`, `npm run build` and `npm run soak -- --games 20` pass
