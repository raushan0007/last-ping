import type { Entry } from '../core/leaderboard';
import type { DuelResult } from '../core/duel';
import { rankTitle, type Insights } from '../core/insights';
import type { Session } from '../core/session';
import { WAVE_PLAN, type Difficulty, type WaveSpec } from '../core/waves';

type Child = Node | string | null | false;

/** Small DOM helper. Text always goes in as text, never as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Omit<HTMLElementTagNameMap[K], 'style' | 'dataset'>> & { data?: Record<string, string> } = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const { data, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (data) Object.assign(node.dataset, data);
  node.append(...children.filter((child): child is Node | string => child !== null && child !== false));
  return node;
}

export const number = new Intl.NumberFormat('en');

export function attractPanel(
  normalTop: readonly Entry[],
  hardTop: readonly Entry[],
  difficulty: Difficulty,
  onDifficulty: (difficulty: Difficulty) => void,
  onPlay: () => void,
  onDuel: () => void,
): HTMLElement[] {
  return [
    el('h1', { className: 'wordmark' }, 'Last ', el('br'), 'Ping'),
    el('p', { className: 'lead' }, 'Red blips flash. Tap where you last saw them.'),
    el(
      'div',
      { className: 'difficulty-choice', role: 'group', ariaLabel: 'Choose difficulty' },
      el(
        'button',
        {
          className: difficulty === 'normal' ? 'difficulty selected' : 'difficulty',
          type: 'button',
          ariaPressed: String(difficulty === 'normal'),
          onclick: () => onDifficulty('normal'),
        },
        'Normal',
      ),
      el(
        'button',
        {
          className: difficulty === 'hard' ? 'difficulty selected' : 'difficulty',
          type: 'button',
          ariaPressed: String(difficulty === 'hard'),
          onclick: () => onDifficulty('hard'),
        },
        'Hard',
      ),
    ),
    el('button', { className: 'primary', id: 'play', type: 'button', onclick: onPlay }, 'Play'),
    el('button', { className: 'secondary', id: 'duel', type: 'button', onclick: onDuel }, 'Duel'),
    normalTop.length > 0 && boardList(normalTop.slice(0, 5), null, 'Best today · Normal'),
    hardTop.length > 0 && boardList(hardTop.slice(0, 5), null, 'Best today · Hard'),
  ].filter((node): node is HTMLElement => node !== false);
}

export interface PlayPanel {
  readonly nodes: HTMLElement[];
  update(session: Session): void;
}

export function playPanel(onQuit: () => void, player?: 1 | 2, plan: readonly WaveSpec[] = WAVE_PLAN): PlayPanel {
  const score = el('strong', { className: 'score' }, '0');
  const streak = el('span', { className: 'streak' });
  const pips = plan.map(() => el('i'));
  const track = el('div', { className: 'pips', role: 'img' }, ...pips);
  let shown = 0;
  return {
    nodes: [
      el('div', { className: 'scorebox' }, el('span', { className: 'label' }, player ? `Player ${player}` : 'Score'), score, streak),
      track,
      el(
        'ul',
        { className: 'legend' },
        el('li', {}, el('i', { className: 'red' }), 'Tap'),
        el('li', {}, el('i', { className: 'blue' }), 'Ignore'),
      ),
      el('button', { className: 'quiet quit', type: 'button', onclick: onQuit }, 'Quit'),
    ],
    update(session) {
      if (shown !== session.score) {
        // Count up instead of jumping, and always land on the exact number.
        const step = Math.max(10, Math.ceil((session.score - shown) / 80) * 10);
        shown = Math.min(session.score, shown + step);
        score.textContent = number.format(shown);
      }
      const text = session.streak >= 2 ? `${session.streak} clean in a row` : '';
      if (streak.textContent !== text) streak.textContent = text;
      const label = `Wave ${session.waveIndex + 1} of ${session.waves.length}`;
      if (track.ariaLabel !== label) {
        track.ariaLabel = label;
        pips.forEach((pip, i) => {
          pip.className = i < session.waveIndex ? 'past' : i === session.waveIndex ? 'now' : '';
        });
      }
    },
  };
}

export interface ResultActions {
  readonly onAgain: () => void;
  readonly onHome: () => void;
}

export interface DuelActions {
  readonly onAgain: () => void;
  readonly onHome: () => void;
}

export function duelHandoffPanel(onReady: () => void, onHome: () => void): HTMLElement[] {
  return [
    el('p', { className: 'lead' }, 'Now player two'),
    el('button', { className: 'primary', id: 'duel-ready', type: 'button', onclick: onReady }, 'Start player two'),
    el('button', { className: 'secondary', id: 'duel-home', type: 'button', onclick: onHome }, 'Back to start'),
  ];
}

export function duelResultPanel(result: DuelResult, actions: DuelActions): HTMLElement[] {
  const winner = result.winner === null ? 'Tie' : `Player ${result.winner} wins`;
  return [
    el(
      'div',
      { className: 'scorebox' },
      el('span', { className: 'label' }, 'Duel complete'),
      el('strong', { className: 'score big' }, winner),
    ),
    el(
      'dl',
      { className: 'stats duel-stats' },
      stat('Player 1 score', number.format(result.playerOne.score)),
      stat('Player 1 average miss', `${result.playerOne.averageMiss.toFixed(1)} m`),
      stat('Player 2 score', number.format(result.playerTwo.score)),
      stat('Player 2 average miss', `${result.playerTwo.averageMiss.toFixed(1)} m`),
    ),
    el(
      'div',
      { className: 'actions' },
      el('button', { className: 'primary', type: 'button', id: 'duel-again', onclick: actions.onAgain }, 'Duel again'),
      el('button', { className: 'secondary', type: 'button', id: 'duel-home', onclick: actions.onHome }, 'Back to start'),
    ),
  ];
}

export function resultPanel(
  score: number,
  insights: Insights,
  rank: { place: number; players: number },
  board: readonly Entry[],
  own: Entry | null,
  actions: ResultActions,
  difficulty: Difficulty = 'normal',
): HTMLElement[] {
  const toughest = insights.zones[0];
  return [
    el(
      'div',
      { className: 'scorebox' },
      el('span', { className: 'label' }, difficulty === 'hard' ? `Hard · ${rankTitle(score)}` : rankTitle(score)),
      el('strong', { className: 'score big' }, number.format(score)),
      el('span', { className: 'streak' }, rank.players > 1 ? `Number ${rank.place} of ${rank.players} today` : 'First game today'),
    ),
    el('p', { className: 'tip' }, insights.tip),
    el(
      'dl',
      { className: 'stats' },
      stat('Average miss', `${insights.averageMiss.toFixed(1)} m`),
      stat('Dead on', `${insights.deadOn} of ${insights.total}`),
      stat('Toughest zone', toughest ? toughest.zone.name : 'None'),
    ),
    el(
      'div',
      { className: 'actions' },
      el('button', { className: 'primary', type: 'button', id: 'again', onclick: actions.onAgain }, 'Play again'),
      el('button', { className: 'secondary', type: 'button', id: 'home', onclick: actions.onHome }, 'Next player'),
    ),
    ...(board.length > 0 && own?.name
      ? [boardList(board.slice(0, 5), own, difficulty === 'hard' ? 'Best today · Hard' : 'Best today')]
      : []),
  ];
}

function stat(name: string, value: string): HTMLElement {
  return el('div', {}, el('dt', {}, name), el('dd', {}, value));
}

function boardList(entries: readonly Entry[], own: Entry | null, title: string): HTMLElement {
  return el(
    'section',
    { className: 'board' },
    el('h2', {}, title),
    el(
      'ol',
      {},
      ...entries.map((entry) =>
        el(
          'li',
          { className: entry === own ? 'own' : '' },
          el('b', {}, entry.name),
          el('span', {}, number.format(entry.score)),
        ),
      ),
    ),
  );
}

export interface TagPanel {
  readonly nodes: HTMLElement[];
  /** Hardware keyboards work too. Returns true when the key was used. */
  key(key: string): boolean;
}

export function tagPanel(
  score: number,
  isAllowed: (tag: string) => boolean,
  onSave: (tag: string) => void,
  onSkip: () => void,
): TagPanel {
  let tag = '';
  const slots = [0, 1, 2].map(() => el('span', { className: 'slot' }));
  const note = el('p', { className: 'note', role: 'status' });
  const save = el('button', { className: 'primary', type: 'button', id: 'save', onclick: () => submit() }, 'Save');

  const show = () => {
    slots.forEach((slot, i) => {
      slot.textContent = tag[i] ?? '';
      slot.classList.toggle('next', i === tag.length);
    });
    save.disabled = tag.length < 3;
  };
  const press = (letter: string) => {
    if (tag.length < 3) tag += letter;
    note.textContent = '';
    show();
  };
  const erase = () => {
    tag = tag.slice(0, -1);
    note.textContent = '';
    show();
  };
  const submit = () => {
    if (isAllowed(tag)) return onSave(tag);
    if (tag.length === 3) {
      tag = '';
      show();
      note.textContent = 'That one stays off the big screen. Try another.';
    }
  };

  const keys = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    .split('')
    .map((letter) => el('button', { type: 'button', data: { letter }, onclick: () => press(letter) }, letter));
  show();
  return {
    nodes: [
      el(
        'div',
        { className: 'scorebox' },
        el('span', { className: 'label' }, 'You made the top 10'),
        el('strong', { className: 'score big' }, number.format(score)),
      ),
      el('p', { className: 'lead small' }, 'Sign with three letters.'),
      el('div', { className: 'slots', ariaLabel: 'Your letters' }, ...slots),
      note,
      el(
        'div',
        { className: 'keys' },
        ...keys,
        el('button', { type: 'button', className: 'wide', ariaLabel: 'Delete last letter', onclick: erase }, 'Delete'),
      ),
      el(
        'div',
        { className: 'actions' },
        save,
        el('button', { className: 'secondary', type: 'button', id: 'skip', onclick: onSkip }, 'Skip'),
      ),
    ],
    key(key) {
      if (/^[a-z]$/i.test(key)) press(key.toUpperCase());
      else if (key === 'Backspace') erase();
      else if (key === 'Enter') submit();
      else return false;
      return true;
    },
  };
}
