import { mapById, MAPS } from '../core/maps';
import type { GameMap } from '../core/map';

const MAP_KEY = 'last-ping.map';

export function startupMap(urlMap: string | null, hasUrlMap: boolean): GameMap {
  if (hasUrlMap) return mapById(urlMap);
  try {
    return mapById(localStorage.getItem(MAP_KEY));
  } catch {
    return MAPS[0]!;
  }
}

export function saveMapChoice(id: string): void {
  try {
    localStorage.setItem(MAP_KEY, id);
  } catch {
    // The booth still works when storage is disabled.
  }
}