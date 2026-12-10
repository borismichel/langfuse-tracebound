// Route colours: which model each line on the board leads to. Pure: no DOM, no art.
// Each user's route is followed from the desk the way the sim moves a request: through links,
// guardrails (straight through) and junctions (stem → current branch, branch → stem). A route that
// reaches a model or virtual model wears that model's colour on every line it crosses; one that
// dead-ends, misaligns or loops stays neutral. A junction's other branch is followed too, from the
// junction on, and its dotted line takes the colour of where it leads.
import type { ModelId } from '../sim/level.gen.ts';
import { DX, DY, opp, SIDES, tileKey, type Dir } from '../sim/geometry.ts';
import type { SceneCell } from './scene.ts';

/**
 * Tile key → line on that tile → the model it leads to. A line is named by its sides in N-E-S-W
 * order ("EW", "NE"), or by one side for a stub (a desk's, or a plinth's where a route comes in).
 * Neutral lines are left out.
 */
export type RouteColours = Map<string, Map<string, ModelId>>;

/** A line's name: its sides, in N-E-S-W order. */
export const segment = (...sides: Dir[]): string => [...sides].sort().map(d => SIDES[d]).join('');

type Line = { key: string; seg: string };
/** A junction's other branch, still to follow: leave (x, y) by `dir`, its dotted line first. */
type Fork = { x: number; y: number; dir: Dir; line: Line };

/** One route from leaving (x, y) by `dir`: the lines it crosses, the model it ends at, and the forks it passes. */
function follow(cells: ReadonlyMap<string, SceneCell>, branch: (key: string, c: { branch: 0 | 1 }) => 0 | 1, x: number, y: number, dir: Dir) {
  const lines: Line[] = [], forks: Fork[] = [], seen = new Set<string>();
  const end = (model: ModelId | null) => ({ lines, forks, model });
  for (;;) {
    x += DX[dir]!; y += DY[dir]!;
    const key = tileKey(x, y), entry = opp(dir), c = cells.get(key);
    if (seen.has(`${key}:${entry}`)) return end(null);
    seen.add(`${key}:${entry}`);
    switch (c?.kind) {
      case 'model': lines.push({ key, seg: segment(entry) }); return end(c.model);
      case 'virtual': lines.push({ key, seg: segment(entry) }); return end(c.primary);
      case 'mask': case 'block': dir = opp(entry); break;
      case 'link':
        if (!c.sides.includes(entry)) return end(null);
        dir = c.sides[0] === entry ? c.sides[1] : c.sides[0];
        break;
      case 'junction':
        if (entry === c.stem) {
          const b = branch(key, c), off = c.branches[1 - b]!;
          forks.push({ x, y, dir: off, line: { key, seg: segment(c.stem, off) } });
          dir = c.branches[b];
        } else if (c.branches.includes(entry)) dir = c.stem;
        else return end(null);
        break;
      default: return end(null);
    }
    lines.push({ key, seg: segment(entry, dir) });
  }
}

/**
 * The colour of every line on the board. `branches` overrides junctions' branches by tile key,
 * e.g. their current branch during a run.
 */
export function routeColours(cells: ReadonlyMap<string, SceneCell>, branches: ReadonlyMap<string, 0 | 1> = new Map()): RouteColours {
  const out: RouteColours = new Map();
  const paint = (lines: Line[], model: ModelId | null) => {
    if (!model) return;
    for (const { key, seg } of lines) {
      let m = out.get(key);
      if (!m) out.set(key, m = new Map());
      if (!m.has(seg)) m.set(seg, model);
    }
  };
  const branch = (key: string, c: { branch: 0 | 1 }) => branches.get(key) ?? c.branch;
  const forks: Fork[] = [];
  for (const [key, c] of cells) {
    if (c.kind !== 'user') continue;
    const [x, y] = key.split(',').map(Number) as [number, number];
    const r = follow(cells, branch, x, y, c.facing);
    paint([{ key, seg: segment(c.facing) }, ...r.lines], r.model);
    forks.push(...r.forks);
  }
  // Each junction's other branch once, after every user's route, so active routes keep their colour.
  const done = new Set<string>();
  for (let f = forks.shift(); f; f = forks.shift()) {
    if (done.has(f.line.key)) continue;
    done.add(f.line.key);
    const r = follow(cells, branch, f.x, f.y, f.dir);
    paint([f.line, ...r.lines], r.model);
    forks.push(...r.forks);
  }
  return out;
}
