# Task 3: duel for two players

Two friends at the booth want to know who is better. They take turns on the same waves.

## Build

1. A second button on the start screen: "Duel".
2. Player one plays a game. A short screen says "Now player two". Player two gets the same seed.
3. The result shows both scores, both average misses and the winner. A tie is a tie.
4. Duel games are not signed on the board, because player two may have watched the waves.
   A duel left halfway returns to the start screen like any other game.

Keep the turn logic in `src/core/duel.ts` without DOM.

## Done when

- `tests/duel.test.ts` covers same waves for both, the winner, a tie and leaving halfway
- A duel takes under three minutes
- `npm test`, `npm run build` and `npm run soak -- --games 20` pass
