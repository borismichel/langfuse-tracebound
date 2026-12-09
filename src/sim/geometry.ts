// Tile geometry shared by the sim, the build helpers, playback and the board.
import type { Side } from './level.gen.ts';

/** A side of a tile: 0 N, 1 E, 2 S, 3 W. */
export type Dir = 0 | 1 | 2 | 3;
/** Every side, in N-E-S-W order. */
export const DIRS: readonly Dir[] = [0, 1, 2, 3];
/** Each side's letter, as the level format names it. */
export const SIDES: readonly Side[] = ['N', 'E', 'S', 'W'];
export const SIDE_DIR: Record<Side, Dir> = { N: 0, E: 1, S: 2, W: 3 };
/** The step to the neighbouring tile on each side. */
export const DX: readonly number[] = [0, 1, 0, -1];
export const DY: readonly number[] = [-1, 0, 1, 0];
/** The side facing this one across a tile edge. */
export const opp = (d: Dir): Dir => ((d + 2) % 4) as Dir;
export const tileKey = (x: number, y: number): string => `${x},${y}`;
