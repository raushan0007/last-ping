export type DuelPlayer = 1 | 2;

export interface DuelRound {
  readonly score: number;
  readonly averageMiss: number;
}

export interface DuelResult {
  readonly playerOne: DuelRound;
  readonly playerTwo: DuelRound;
  readonly winner: DuelPlayer | null;
}

/** Two turns on one seed; abandoned duels never produce a result. */
export class Duel {
  private firstRound: DuelRound | null = null;
  private player: DuelPlayer = 1;
  private completed: DuelResult | null = null;
  private wasAbandoned = false;

  constructor(readonly seed: number) {}

  get currentPlayer(): DuelPlayer | null {
    return this.completed || this.wasAbandoned ? null : this.player;
  }

  get result(): DuelResult | null {
    return this.completed;
  }

  get abandoned(): boolean {
    return this.wasAbandoned;
  }

  finish(score: number, averageMiss: number): DuelResult | null {
    if (this.currentPlayer === null) throw new Error('Duel has already ended');
    if (!Number.isFinite(score) || score < 0 || !Number.isFinite(averageMiss) || averageMiss < 0) {
      throw new RangeError('Duel scores and misses must be non-negative numbers');
    }

    const round = { score, averageMiss };
    if (this.player === 1) {
      this.firstRound = round;
      this.player = 2;
      return null;
    }

    const playerOne = this.firstRound!;
    this.completed = {
      playerOne,
      playerTwo: round,
      winner: playerOne.score === round.score ? null : playerOne.score > round.score ? 1 : 2,
    };
    return this.completed;
  }

  abandon(): void {
    if (!this.completed) this.wasAbandoned = true;
  }
}