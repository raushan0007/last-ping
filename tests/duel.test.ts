import { describe, expect, it } from 'vitest';
import { Duel } from '../src/core/duel';
import { Session } from '../src/core/session';
import { skydock } from '../src/core/maps/skydock';

describe('duel', () => {
  it('gives both players identical waves from the same seed', () => {
    const duel = new Duel(481516);
    const playerOne = new Session(skydock, duel.seed);
    duel.finish(1000, 4.2);
    const playerTwo = new Session(skydock, duel.seed);

    expect(playerTwo.waves).toEqual(playerOne.waves);
  });

  it('declares the player with the higher score the winner', () => {
    const duel = new Duel(7);

    expect(duel.finish(1200, 3.1)).toBeNull();
    expect(duel.currentPlayer).toBe(2);
    expect(duel.finish(900, 6.4)).toEqual({
      playerOne: { score: 1200, averageMiss: 3.1 },
      playerTwo: { score: 900, averageMiss: 6.4 },
      winner: 1,
    });
  });

  it('reports equal scores as a tie', () => {
    const duel = new Duel(9);
    duel.finish(2500, 3.4);

    expect(duel.finish(2500, 2.1)?.winner).toBeNull();
  });

  it.each([1, 2] as const)('does not produce a result when player %i leaves early', (leaveOnTurn) => {
    const duel = new Duel(11);
    if (leaveOnTurn === 2) duel.finish(1400, 4.8);

    duel.abandon();

    expect(duel.abandoned).toBe(true);
    expect(duel.currentPlayer).toBeNull();
    expect(duel.result).toBeNull();
    expect(() => duel.finish(500, 7)).toThrow('Duel has already ended');
  });

  it('rejects invalid round measurements', () => {
    const duel = new Duel(13);

    expect(() => duel.finish(-1, 2)).toThrow(RangeError);
    expect(() => duel.finish(1, Number.NaN)).toThrow(RangeError);
  });
});