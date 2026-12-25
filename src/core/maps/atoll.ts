import { polygonFrom, type GameMap } from '../map';

/** Eight linked districts form a loop around an open lagoon. */
export const atoll: GameMap = {
  id: 'atoll',
  name: 'Atoll',
  size: 100,
  zones: [
    { id: 'aviary', name: 'Aviary', polygon: polygonFrom([[8, 8], [34, 8], [38, 12], [38, 34], [34, 38], [8, 38]]) },
    { id: 'beacon', name: 'Beacon', polygon: polygonFrom([[40, 7], [60, 7], [60, 26], [57, 30], [43, 30], [40, 26]]) },
    { id: 'orchard', name: 'Orchard', polygon: polygonFrom([[62, 8], [92, 8], [92, 38], [66, 38], [62, 34]]) },
    { id: 'gallery', name: 'Gallery', polygon: polygonFrom([[72, 40], [92, 40], [92, 60], [72, 60]]) },
    { id: 'kiln', name: 'Kiln', polygon: polygonFrom([[62, 62], [92, 62], [92, 92], [66, 92], [62, 88]]) },
    { id: 'plaza', name: 'Plaza', polygon: polygonFrom([[40, 70], [60, 70], [60, 92], [40, 92]]) },
    { id: 'harbor', name: 'Harbor', polygon: polygonFrom([[8, 62], [38, 62], [38, 88], [34, 92], [8, 92]]) },
    { id: 'bazaar', name: 'Bazaar', polygon: polygonFrom([[8, 40], [28, 40], [28, 60], [8, 60]]) },
  ],
  bridges: [
    polygonFrom([[36, 16], [42, 16], [42, 21], [36, 21]]),
    polygonFrom([[58, 15], [64, 15], [64, 20], [58, 20]]),
    polygonFrom([[80, 36], [85, 36], [85, 43], [80, 43]]),
    polygonFrom([[78, 57], [83, 57], [83, 65], [78, 65]]),
    polygonFrom([[58, 70], [64, 70], [64, 76], [58, 76]]),
    polygonFrom([[36, 77], [43, 77], [43, 82], [36, 82]]),
    polygonFrom([[17, 58], [22, 58], [22, 66], [17, 66]]),
    polygonFrom([[17, 35], [22, 35], [22, 43], [17, 43]]),
  ],
  landmarks: [
    { kind: 'tree', at: { x: 17, y: 26 }, size: 4 },
    { kind: 'crate', at: { x: 29, y: 29 }, size: 3.5 },
    { kind: 'mast', at: { x: 50, y: 21 }, size: 4 },
    { kind: 'tree', at: { x: 78, y: 27 }, size: 3.5 },
    { kind: 'tree', at: { x: 86, y: 21 }, size: 3 },
    { kind: 'crane', at: { x: 82, y: 53 }, size: 6 },
    { kind: 'crate', at: { x: 77, y: 81 }, size: 3.5 },
    { kind: 'crate', at: { x: 86, y: 84 }, size: 3.5 },
    { kind: 'ring', at: { x: 50, y: 84 }, size: 7 },
    { kind: 'pad', at: { x: 24, y: 80 }, size: 5 },
    { kind: 'crate', at: { x: 13, y: 85 }, size: 3.5 },
    { kind: 'stall', at: { x: 16, y: 53 }, size: 3.5 },
    { kind: 'stall', at: { x: 22, y: 53 }, size: 3.5 },
  ],
};