import type { Health } from '../core/health';
import type { Leaderboard } from '../core/leaderboard';
import { MAPS } from '../core/maps';
import type { GameMap } from '../core/map';
import { el } from './panel';
import { saveMapChoice } from './mapPreference';

/** Behind a long press on the logo: booth numbers, score export and a guarded reset. */
export function openOperator(
  dialog: HTMLDialogElement,
  health: Health,
  board: Leaderboard,
  hardBoard: Leaderboard,
  selectedMap: GameMap,
): void {
  const row = (name: string, value: string) => el('div', {}, el('dt', {}, name), el('dd', {}, value));
  const now = Date.now();
  let armed = false;

  const clear = el('button', { className: 'secondary danger', type: 'button' }, 'Clear all scores');
  clear.onclick = () => {
    if (!armed) {
      armed = true;
      clear.textContent = `Press again to delete ${board.size + hardBoard.size} scores`;
      return;
    }
    board.clear();
    hardBoard.clear();
    armed = false;
    clear.textContent = 'Scores cleared';
  };

  const mapSelect = el(
    'select',
    {
      ariaLabel: 'Map',
      onchange: () => {
        saveMapChoice(mapSelect.value);
        location.reload();
      },
    },
    ...MAPS.map((map) => el('option', { value: map.id }, map.name)),
  );
  mapSelect.value = selectedMap.id;

  dialog.replaceChildren(
    el('h2', {}, 'Booth panel'),
    el('label', { className: 'map-choice' }, el('span', {}, 'Map'), mapSelect),
    el(
      'dl',
      { className: 'health' },
      row('Running for', health.uptime(now)),
      row('Games finished', String(health.games)),
      row('Games left early', String(health.abandoned)),
      row('Frame time, 95% under', `${health.percentile(0.95)} ms`),
      row('Errors recovered', health.recovered ? `${health.recovered} (${health.lastError})` : '0'),
      row('Normal scores stored', String(board.size)),
      row('Hard scores stored', String(hardBoard.size)),
    ),
    el(
      'div',
      { className: 'actions' },
      el('button', { className: 'primary', type: 'button', onclick: () => dialog.close() }, 'Back to game'),
      el('button', { className: 'secondary', type: 'button', onclick: toggleFullscreen }, 'Full screen'),
      el('button', { className: 'secondary', type: 'button', onclick: () => download(board.toCsv(), 'normal') }, 'Save Normal scores as CSV'),
      el('button', { className: 'secondary', type: 'button', onclick: () => download(hardBoard.toCsv(), 'hard') }, 'Save Hard scores as CSV'),
      clear,
    ),
  );
  dialog.showModal();
}

function toggleFullscreen(): void {
  const change = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  change.catch(() => {}); // Some browsers refuse. The game works in a window too.
}

function download(csv: string, difficulty: 'normal' | 'hard'): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  el('a', { href: url, download: `last-ping-${difficulty}-scores.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
