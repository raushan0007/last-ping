/** Numbers a booth operator needs to trust the machine: speed, games and recovered errors. */
export class Health {
  readonly startedAt: number;
  games = 0;
  abandoned = 0;
  recovered = 0;
  lastError = '';
  /** Frame times in 1 ms buckets, so memory use never grows. */
  private readonly frames = new Uint32Array(101);
  private frameCount = 0;

  constructor(now: number) {
    this.startedAt = now;
  }

  frame(ms: number): void {
    // A hidden tab stops drawing. That gap is not a slow frame.
    if (ms <= 0 || ms > 1000) return;
    this.frames[Math.min(100, Math.round(ms))]!++;
    this.frameCount++;
  }

  /** Frame time that `share` of all frames stayed under. */
  percentile(share: number): number {
    const wanted = this.frameCount * share;
    let seen = 0;
    for (let ms = 0; ms < this.frames.length; ms++) {
      seen += this.frames[ms]!;
      if (seen >= wanted) return ms;
    }
    return 100;
  }

  recover(error: unknown): void {
    this.recovered++;
    this.lastError = error instanceof Error ? error.message : String(error);
  }

  uptime(now: number): string {
    const minutes = Math.floor((now - this.startedAt) / 60000);
    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  }
}
