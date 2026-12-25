import { beforeEach, describe, expect, it } from 'vitest';
import { cleanTag, isAllowedTag, Leaderboard, type Store } from '../src/core/leaderboard';
import { Health } from '../src/core/health';

class MemoryStore implements Store {
  data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

const noon = new Date(2027, 2, 1, 12);
const yesterday = new Date(2027, 1, 28, 12);

describe('Leaderboard', () => {
  let store: MemoryStore;
  let board: Leaderboard;
  beforeEach(() => {
    store = new MemoryStore();
    board = new Leaderboard(store);
  });

  it('survives a restart of the booth machine', () => {
    board.add('RAU', 1200, noon);
    expect(new Leaderboard(store).top(noon)).toMatchObject([{ name: 'RAU', score: 1200 }]);
  });

  it('starts empty on damaged data instead of crashing', () => {
    store.setItem('last-ping.board.v1', '{not json');
    expect(new Leaderboard(store).size).toBe(0);
    store.setItem('last-ping.board.v1', '[null, 3, {"name":"ABC"}, {"name":"OK1","score":5,"at":"2027-03-01"}]');
    expect(new Leaderboard(store).size).toBe(1);
  });

  it('keeps playing when storage is blocked', () => {
    const blocked = new Leaderboard({
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    });
    blocked.add('ABC', 10, noon);
    expect(blocked.top(noon)).toHaveLength(1);
  });

  it('shows ten signed games of today, best first', () => {
    board.add('OLD', 99999, yesterday);
    board.add('', 5000, noon);
    for (let i = 1; i <= 12; i++) board.add('ABC', i * 100, noon);
    const top = board.top(noon);
    expect(top).toHaveLength(10);
    expect(top[0]!.score).toBe(1200);
    expect(top.at(-1)!.score).toBe(300);
    expect(board.makesBoard(301, noon)).toBe(true);
    expect(board.makesBoard(300, noon)).toBe(false);
  });

  it('ranks unsigned games too', () => {
    board.add('', 500, noon);
    board.add('', 900, noon);
    expect(board.rank(500, noon)).toEqual({ place: 2, players: 2 });
  });

  it('signs a game after it was recorded', () => {
    const entry = board.add('', 700, noon);
    board.sign(entry, 'KIT');
    expect(board.top(noon)).toMatchObject([{ name: 'KIT', score: 700 }]);
    expect(board.size).toBe(1);
  });

  it('cleans tags and refuses rude ones', () => {
    expect(cleanTag('r-a!u7')).toBe('RAU');
    expect(isAllowedTag('RAU')).toBe(true);
    expect(isAllowedTag('RA')).toBe(false);
    expect(isAllowedTag('FUK')).toBe(false);
  });

  it('exports a CSV file', () => {
    board.add('RAU', 1200, noon);
    expect(board.toCsv()).toBe(`tag,score,played_at\nRAU,1200,${noon.toISOString()}`);
  });
});

describe('difficulty boards', () => {
  it('keeps Hard scores separate and preserves existing Normal scores', () => {
    const store = new MemoryStore();
    store.setItem(
      'last-ping.board.v1',
      JSON.stringify([{ name: 'OLD', score: 1200, at: noon.toISOString() }]),
    );
    const normal = new Leaderboard(store);
    const hard = new Leaderboard(store, 'hard');

    hard.add('HIT', 1800, noon);

    expect(normal.top(noon)).toMatchObject([{ name: 'OLD', score: 1200 }]);
    expect(hard.top(noon)).toMatchObject([{ name: 'HIT', score: 1800 }]);
    expect(store.getItem('last-ping.board.v1')).toContain('OLD');
    expect(store.getItem('last-ping.board.hard.v1')).toContain('HIT');
    expect(new Leaderboard(store).top(noon)).toMatchObject([{ name: 'OLD', score: 1200 }]);
    expect(new Leaderboard(store, 'hard').top(noon)).toMatchObject([{ name: 'HIT', score: 1800 }]);

    hard.clear();

    expect(new Leaderboard(store, 'hard').size).toBe(0);
    expect(new Leaderboard(store).top(noon)).toMatchObject([{ name: 'OLD', score: 1200 }]);
  });
});

describe('Health', () => {
  it('reports frame time percentiles and ignores hidden time', () => {
    const health = new Health(0);
    for (let i = 0; i < 99; i++) health.frame(16.7);
    health.frame(48);
    health.frame(60_000);
    expect(health.percentile(0.95)).toBe(17);
    expect(health.percentile(1)).toBe(48);
    expect(health.uptime(3_720_000)).toBe('1 h 2 min');
  });
});
