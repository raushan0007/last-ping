# Task 1: a second map

Add a second original map, so returning fans get something new and the booth can switch maps.

## Build

1. Create `src/core/maps/<id>.ts` in the style of `skydock.ts`: 100 x 100 metres, 7 to 9 zones,
   bridges between them, landmarks that help memory. The shape must differ clearly from Skydock,
   for example a ring around an empty middle.
2. Add it to `MAPS` in `src/core/maps/index.ts`.
3. Add a map choice to the booth panel (`src/ui/operator.ts`). Store the choice in
   `localStorage`, and reload the page with the new map. `?map=<id>` still wins.

## Done when

- `npm test` passes. `tests/maps.test.ts` picks up the new map by itself and checks routes,
  spacing and 300 seeds
- `npm run balance` shows medians within 15% of Skydock for all three players
- On a 390 px wide screen no zone name covers a landmark
