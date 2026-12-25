import type { Difficulty } from './waves';

export interface Entry {
  readonly name: string;
  readonly score: number;
  /** Local time of the game, ISO 8601. */
  readonly at: string;
}

export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const BOARD_KEYS: Record<Difficulty, string> = {
  normal: 'last-ping.board.v1',
  hard: 'last-ping.board.hard.v1',
} as const;
export type BoardMode = keyof typeof BOARD_KEYS;
/** Enough for a very busy week, small enough for any browser's storage. */
const MAX_SCORES = 5000;
const BOARD_SIZE = 10;

/** Three-letter tags that do not belong on a public screen. */
const BLOCKED = new Set([
  'ASS', 'CNT', 'COC', 'COK', 'CUM', 'DIK', 'FAG', 'FCK', 'FGT', 'FKU', 'FUC', 'FUK', 'FUX', 'HOE',
  'KKK', 'KNT', 'KYS', 'NGA', 'NGR', 'NIG', 'NAZ', 'PIS', 'SEX', 'SHT', 'SLT', 'SUK', 'VAG', 'XXX',
]);

export function cleanTag(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
}

export function isAllowedTag(tag: string): boolean {
  return /^[A-Z0-9]{3}$/.test(tag) && !BLOCKED.has(tag);
}

function dayOf(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Scores live on the booth machine only. No account, no network, no personal data:
 * a score is three letters, a number and a time.
 */
export class Leaderboard {
  private entries: Entry[];
  private readonly key: string;

  constructor(private readonly store: Store, mode: BoardMode = 'normal') {
    this.key = BOARD_KEYS[mode];
    this.entries = this.load();
  }

  get size(): number {
    return this.entries.length;
  }

  /** Records a finished game. Without a tag it only counts for the rank. */
  add(name: string, score: number, at: Date): Entry {
    const entry: Entry = { name: isAllowedTag(name) ? name : '', score, at: at.toISOString() };
    this.entries.push(entry);
    if (this.entries.length > MAX_SCORES) this.entries.splice(0, this.entries.length - MAX_SCORES);
    this.save();
    return entry;
  }

  /** Puts a tag on a game that was already recorded. */
  sign(entry: Entry, name: string): Entry {
    const index = this.entries.indexOf(entry);
    if (index < 0 || !isAllowedTag(name)) return entry;
    const signed = { ...entry, name };
    this.entries[index] = signed;
    this.save();
    return signed;
  }

  today(now: Date): Entry[] {
    const day = dayOf(now);
    return this.entries.filter((entry) => dayOf(new Date(entry.at)) === day);
  }

  /** Best signed games of the day. */
  top(now: Date, count = BOARD_SIZE): Entry[] {
    return this.today(now)
      .filter((entry) => entry.name !== '')
      .sort((a, b) => b.score - a.score || a.at.localeCompare(b.at))
      .slice(0, count);
  }

  rank(score: number, now: Date): { place: number; players: number } {
    const scores = this.today(now).map((entry) => entry.score);
    return { place: scores.filter((other) => other > score).length + 1, players: scores.length };
  }

  makesBoard(score: number, now: Date): boolean {
    const top = this.top(now);
    return score > 0 && (top.length < BOARD_SIZE || score > top[top.length - 1]!.score);
  }

  toCsv(): string {
    return ['tag,score,played_at', ...this.entries.map((e) => `${e.name},${e.score},${e.at}`)].join('\n');
  }

  clear(): void {
    this.entries = [];
    this.save();
  }

  private load(): Entry[] {
    try {
      const data: unknown = JSON.parse(this.store.getItem(this.key) ?? '[]');
      if (!Array.isArray(data)) return [];
      return data.filter(
        (e): e is Entry =>
          typeof e?.name === 'string' && Number.isFinite(e?.score) && !Number.isNaN(Date.parse(e?.at)),
      );
    } catch {
      // A damaged file must not stop the booth. Start with an empty board.
      return [];
    }
  }

  private save(): void {
    try {
      this.store.setItem(this.key, JSON.stringify(this.entries));
    } catch {
      // Storage can be full or blocked. The game goes on with the scores in memory.
    }
  }
}
