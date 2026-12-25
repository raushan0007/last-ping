# Methodology

## The problem

A booth game has two jobs. Fans must get it at a glance, and it must survive a full day of strangers
without staff. Category 3 also rewards a game that trains something useful.

Most booth games of this kind test aim or reaction. Coaches also ask players for map awareness:
look at the minimap often, and keep what you saw. That skill has no aim trainer. It is also easy to
explain in one sentence, which makes it a good booth game.

## From skill to rule

A glance at a minimap has three parts, and each became a phase of a wave:

| In a match | In the game |
|---|---|
| A short look while something else needs you | Reds flash for 0.4 to 1.7 seconds |
| Attention goes back to the fight | Clouds cover the map and wipe the after-image |
| "Last seen at Depot" | Tap where each red was last |

The rule never changes. Difficulty comes only from what is shown: more reds, friends to ignore,
movers whose last position counts, and a side swap that turns the map. That is why no wave needs an
explanation.

## Decisions

- **Same twelve waves for everyone on a board, new positions each game.** Adaptive difficulty would make scores
  on one board unfair. Fixed positions could be learned from the queue.
- **Accuracy over speed.** Speed is worth at most a sixth of a tap, so guessing fast never wins.
- **Tap order does not matter.** The game pairs taps and reds by the smallest total distance.
- **Rules without a screen.** `src/core` knows no DOM and no clock. The demo hand, the simulated
  players, the unit tests and the endurance test all play the same code as a visitor.
- **A tip must be true.** See "Is the tip honest?" in the README.
- **Booth first.** Offline file, idle resets, error recovery and the staff panel were part of the
  first version, not added at the end.

## Evidence

- 62 unit tests, including 300 generated games per map for fair spacing and reachable paths
- Balance report with simulated players of three skill levels
- Endurance test in a real browser with memory, page size, frame time and walk-away players
- Layout checked at 390 x 844, 844 x 390, 1024 x 768, 1600 x 900 and 1080 x 1920

## Limits

- Tuned with simulated players so far. A test with real visitors comes next
- It trains recall of positions on a simple map. Whether that carries over to matches is not proven
