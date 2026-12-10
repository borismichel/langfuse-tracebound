// The trailer's trade-off board: Ana and Ben each send a small request at once, and there is one
// Tuna and one Sock. Merge Ben in behind Ana and both land on Tuna: cheaper, but slower. Give Ben
// his own lane to Sock: faster, but over-provisioned and dearer. A made-up board, so the trailer
// gives away no level's solution.
import type { Build, Level, Piece } from '../src/sim/level.gen.ts';

export const TRADE: Level = {
  id: 0,
  name: 'Trailer trade-off',
  grid: { w: 8, h: 5 },
  maxTicks: 30,
  keyBudget: 4,
  pieces: { straight: 12, curve: 2, junction: 1 },
  users: [{ id: 'ana', name: 'Ana', x: 0, y: 1, facing: 'E' }, { id: 'ben', name: 'Ben', x: 0, y: 3, facing: 'E' }],
  models: [{ model: 'tuna', x: 7, y: 1 }, { model: 'sock', x: 7, y: 3 }],
  requests: [
    { user: 'ana', at: 0, tier: 'small', safety: 'clean', input: 'Summarise this thread', output: 'Done.' },
    { user: 'ben', at: 0, tier: 'small', safety: 'clean', input: 'Fix my typo', output: 'Fixed.' },
  ],
  stars: { cost: 2, latency: 9 },
  solutions: [],
} as unknown as Level;

const row = (y: number, from: number, to: number): Piece[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ kind: 'link', x: from + i, y, sides: 'EW' }) as Piece);

/** Ben merges in behind Ana: one model, $2, done later. */
export const CHEAPER: Build = {
  pieces: [
    ...row(1, 1, 2), ...row(1, 4, 6), ...row(3, 1, 2),
    { kind: 'link', x: 3, y: 3, sides: 'NW' },
    { kind: 'link', x: 3, y: 2, sides: 'NS' },
    { kind: 'junction', x: 3, y: 1, stem: 'E', branches: ['W', 'S'], branch: 0 },
  ],
};

/** Ben gets his own lane to Sock: $3, done sooner. */
export const FASTER: Build = { pieces: [...row(1, 1, 6), ...row(3, 1, 6)] };
