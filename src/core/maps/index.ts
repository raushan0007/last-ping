import type { GameMap } from '../map';
import { atoll } from './atoll';
import { skydock } from './skydock';

/** Every map the game can use. Add a new map here and the map tests pick it up. */
export const MAPS: readonly GameMap[] = [skydock, atoll];

export function mapById(id: string | null): GameMap {
  return MAPS.find((map) => map.id === id) ?? MAPS[0]!;
}
