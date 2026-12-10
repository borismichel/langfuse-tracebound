// Building in planning: the edits the player makes to the board, as pure functions on the sim's
// own Build. Each edit returns a new Build (or a refusal), so a run takes the player's board as is.
import type { Build, Junction, Level, Link, Piece, Side, Tile } from './level.gen.ts';
import { pieceShape, levelCells, type Cell, type LevelLayout } from './sim.ts';
import { DIRS, DX, DY, opp, SIDE_DIR, SIDES, tileKey, type Dir } from './geometry.ts';

/** A row of the piece list. */
export type Shape = 'straight' | 'curve' | 'junction';
export const SHAPES: readonly Shape[] = ['straight', 'curve', 'junction'];

/** What building needs from a level: its board and its piece allowance. */
export type BuildLevel = LevelLayout & Pick<Level, 'grid' | 'pieces'>;

export type RefusalKind = 'offBoard' | 'exhausted' | 'taken' | 'level' | 'locked' | 'fixed';
export type Refusal = { kind: RefusalKind; message: string };

/** The result of an edit: the new build and what changed, or why the board refused it. */
export type Edit =
  | { kind: 'placed' | 'rotated' | 'moved'; build: Build; piece: Piece }
  | { kind: 'flipped'; build: Build }
  | { kind: 'removed'; build: Build; freed: Shape }
  | { kind: 'refused'; refusal: Refusal };

export const BUILD_MSG = {
  exhausted: (shape: Shape) => `No ${shape}s left. Right-click a placed one to free it.`,
  taken: 'That tile is taken. Right-click its piece to free it.',
  level: 'That tile is part of the level.',
  locked: 'Locked by the level. Click it to set its starting branch.',
  fixed: "Locked by the level. It can't be changed.",
  offBoard: 'That tile is off the board.',
} as const;

// ── Geometry ────────────────────────────────────────────────────────────────
const turn = (d: Dir, n: number): Dir => ((d + n) % 4) as Dir;

/** A link's sides, named in N-E-S-W order as the level format names them. */
const linkSides = (a: Dir, b: Dir): Link['sides'] => (SIDES[Math.min(a, b)]! + SIDES[Math.max(a, b)]!) as Link['sides'];

/** Every orientation of a shape, in the order a click cycles through them: 2, 4 and 12. */
function orientations(shape: Shape, x: number, y: number): Piece[] {
  const link = (a: Dir, b: Dir): Piece => ({ kind: 'link', x, y, sides: linkSides(a, b) });
  if (shape === 'straight') return [link(1, 3), link(0, 2)];
  if (shape === 'curve') return [link(0, 1), link(1, 2), link(2, 3), link(3, 0)];
  const out: Piece[] = [];
  for (const stem of DIRS) {
    const [a, b, c] = [turn(stem, 1), turn(stem, 2), turn(stem, 3)];
    for (const [p, q] of [[b, a], [b, c], [a, c]] as const) {
      out.push({ kind: 'junction', x, y, stem: SIDES[stem]!, branches: [SIDES[p]!, SIDES[q]!], branch: 0 });
    }
  }
  return out;
}

function pieceEnds(p: Piece): Dir[] {
  if (p.kind === 'link') return [SIDE_DIR[p.sides[0] as Side], SIDE_DIR[p.sides[1] as Side]];
  return [SIDE_DIR[p.stem], SIDE_DIR[p.branches[0]], SIDE_DIR[p.branches[1]]];
}

const samePlace = (p: Piece, q: Piece) => p.kind === q.kind && (p.kind === 'link'
  ? p.sides === (q as Link).sides
  : p.stem === (q as Junction).stem && [...p.branches].sort().join() === [...(q as Junction).branches].sort().join());

// ── The board as building sees it ───────────────────────────────────────────
type Board = { level: BuildLevel; cells: Map<string, Cell>; mine: Map<string, Piece> };

function board(level: BuildLevel, build: Build): Board {
  return { level, cells: levelCells(level), mine: new Map(build.pieces.map(p => [tileKey(p.x, p.y), p])) };
}

/** The sides a tile's contents connect by. Destinations and guardrails take requests from any side. */
function endsAt(b: Board, x: number, y: number): Dir[] {
  const k = tileKey(x, y), c = b.cells.get(k);
  if (!c) { const p = b.mine.get(k); return p ? pieceEnds(p) : []; }
  switch (c.kind) {
    case 'user': return [SIDE_DIR[b.level.users.find(u => u.id === c.id)!.facing]];
    case 'link': return [...c.sides];
    case 'junction': return [c.stem, ...c.branches];
    case 'wall': return [];
    default: return [...DIRS];
  }
}

const onGrid = (l: BuildLevel, x: number, y: number) => x >= 0 && y >= 0 && x < l.grid.w && y < l.grid.h;

/** Sides of (x, y) that a neighbour's end points into. */
function openSides(b: Board, x: number, y: number): Dir[] {
  return DIRS.filter(d => onGrid(b.level, x + DX[d]!, y + DY[d]!) && endsAt(b, x + DX[d]!, y + DY[d]!).includes(opp(d)));
}

/** Whether following the links out of (x, y) by `side`, against the flow, reaches a user. */
function leadsToUser(b: Board, x: number, y: number, side: Dir, seen = new Set<string>()): boolean {
  const nx = x + DX[side]!, ny = y + DY[side]!, k = tileKey(nx, ny), entry = opp(side);
  if (seen.has(k) || !endsAt(b, nx, ny).includes(entry)) return false;
  seen.add(k);
  const c = b.cells.get(k) ?? null, p = b.mine.get(k) ?? null;
  if (c?.kind === 'user') return true;
  if (c?.kind === 'mask') return leadsToUser(b, nx, ny, opp(entry), seen);
  const ends = c && (c.kind === 'link' || c.kind === 'junction') ? (c.kind === 'link' ? [...c.sides] : [c.stem, ...c.branches]) : p ? pieceEnds(p) : [];
  const isJunction = c?.kind === 'junction' || p?.kind === 'junction';
  const stem = ends[0]!;
  // A request reaches a junction's branch from its stem, and its stem from either branch.
  const back = !isJunction ? ends.filter(d => d !== entry) : entry === stem ? ends.slice(1) : [stem];
  return back.some(d => leadsToUser(b, nx, ny, d, seen));
}

/** The orientation a shape takes when dropped on (x, y): it meets the most open neighbouring ends. */
export function fitPiece(level: BuildLevel, build: Build, shape: Shape, x: number, y: number): Piece {
  const b = board(level, build), open = openSides(b, x, y);
  const score = (p: Piece) => pieceEnds(p).filter(d => open.includes(d)).length
    + (p.kind === 'junction' && open.includes(SIDE_DIR[p.stem]) && leadsToUser(b, x, y, SIDE_DIR[p.stem]) ? .5 : 0);
  let best: Piece | null = null, bestScore = -1;
  for (const p of orientations(shape, x, y)) { const s = score(p); if (s > bestScore) { best = p; bestScore = s; } }
  return best!;
}

/** How many of each shape the player has left to place. */
export function piecesLeft(level: BuildLevel, build: Build): Record<Shape, number> {
  const left = { ...level.pieces };
  for (const p of build.pieces) left[pieceShape(p)]--;
  return left;
}

const refuse = (kind: RefusalKind, message: string): Edit => ({ kind: 'refused', refusal: { kind, message } });

/** The refusal for touching a level-placed tile, or null when the tile isn't the level's. */
function levelRefusal(c: Cell | undefined): Edit | null {
  if (!c) return null;
  if (c.kind === 'junction' && c.locked === 'branch') return refuse('locked', BUILD_MSG.locked);
  if ((c.kind === 'link' || c.kind === 'junction') && c.locked) return refuse('fixed', BUILD_MSG.fixed);
  return refuse('level', BUILD_MSG.level);
}

/** Drop a shape from the piece list onto (x, y). */
export function placePiece(level: BuildLevel, build: Build, shape: Shape, x: number, y: number): Edit {
  if (!onGrid(level, x, y)) return refuse('offBoard', BUILD_MSG.offBoard);
  const b = board(level, build), k = tileKey(x, y);
  const onLevel = levelRefusal(b.cells.get(k));
  if (onLevel) return onLevel;
  if (b.mine.has(k)) return refuse('taken', BUILD_MSG.taken);
  if (piecesLeft(level, build)[shape] <= 0) return refuse('exhausted', BUILD_MSG.exhausted(shape));
  const piece = fitPiece(level, build, shape, x, y);
  return { kind: 'placed', build: { ...build, pieces: [...build.pieces, piece] }, piece };
}

/** What is on (x, y) for an edit to a placed piece: the player's piece, a locked piece's refusal, or nothing to edit. */
type Found =
  | { kind: 'mine'; piece: Piece }
  | { kind: 'locked'; refusal: Edit }
  | { kind: 'none' };

function mineAt(level: BuildLevel, build: Build, x: number, y: number): Found {
  const b = board(level, build), k = tileKey(x, y), c = b.cells.get(k);
  if (c?.kind === 'link' || c?.kind === 'junction') return { kind: 'locked', refusal: levelRefusal(c)! };
  const piece = c ? undefined : b.mine.get(k);
  return piece ? { kind: 'mine', piece } : { kind: 'none' };
}

/** The edit a click on a tile without a player's piece answers with: a locked piece's refusal, or null. */
const notMine = (found: Exclude<Found, { kind: 'mine' }>): Edit | null => (found.kind === 'locked' ? found.refusal : null);

const replace = (build: Build, old: Piece, next: Piece | null): Build =>
  ({ ...build, pieces: build.pieces.flatMap(p => (p === old ? (next ? [next] : []) : [p])) });

/** A click on a placed piece: the next orientation of its shape. A junction keeps its starting branch. */
export function rotatePiece(level: BuildLevel, build: Build, x: number, y: number): Edit | null {
  const found = mineAt(level, build, x, y);
  if (found.kind !== 'mine') return notMine(found);
  const old = found.piece, all = orientations(pieceShape(old), x, y);
  let next = all[(all.findIndex(q => samePlace(q, old)) + 1) % all.length]!;
  if (next.kind === 'junction' && old.kind === 'junction') next = { ...next, branch: old.branch };
  return { kind: 'rotated', build: replace(build, old, next), piece: next };
}

/**
 * A click on a junction's pivot: its starting branch flips. On a 🔒 junction the choice is kept in
 * the build's `branches`; a 🔒🔒 junction refuses. Null when there is no junction on (x, y).
 */
export function flipBranch(level: BuildLevel, build: Build, x: number, y: number): Edit | null {
  const c = board(level, build).cells.get(tileKey(x, y));
  if (c) {
    if (c.kind !== 'junction') return null;
    if (c.locked !== 'branch') return levelRefusal(c);
    const set = build.branches?.find(b => b.x === x && b.y === y);
    const branch = ((set ? set.branch : c.branch) === 0 ? 1 : 0) as 0 | 1;
    const branches = [...(build.branches ?? []).filter(b => b !== set), { x, y, branch }];
    return { kind: 'flipped', build: { ...build, branches } };
  }
  const found = mineAt(level, build, x, y);
  if (found.kind !== 'mine' || found.piece.kind !== 'junction') return null;
  const next: Piece = { ...found.piece, branch: found.piece.branch === 0 ? 1 : 0 };
  return { kind: 'flipped', build: replace(build, found.piece, next) };
}

/**
 * A left-click on a tile's piece. A 🔒 junction takes the click anywhere on its tile and flips its
 * starting branch; the player's pieces turn; other locked pieces refuse. Null when there is no piece.
 */
export function clickPiece(level: BuildLevel, build: Build, x: number, y: number): Edit | null {
  const c = board(level, build).cells.get(tileKey(x, y));
  if (c?.kind === 'junction' && c.locked === 'branch') return flipBranch(level, build, x, y);
  return rotatePiece(level, build, x, y);
}

/**
 * Dragging a placed piece from one tile to another: it keeps its orientation and starting branch.
 * A locked piece refuses wherever it goes, and so does a taken or level-placed tile. Null when there
 * is nothing of the player's on `from`, or when it is let go where it started.
 */
export function movePiece(level: BuildLevel, build: Build, from: Tile, to: Tile): Edit | null {
  const found = mineAt(level, build, from.x, from.y);
  if (found.kind !== 'mine') return notMine(found);
  if (from.x === to.x && from.y === to.y) return null;
  if (!onGrid(level, to.x, to.y)) return refuse('offBoard', BUILD_MSG.offBoard);
  const b = board(level, build), k = tileKey(to.x, to.y);
  const onLevel = levelRefusal(b.cells.get(k));
  if (onLevel) return onLevel;
  if (b.mine.has(k)) return refuse('taken', BUILD_MSG.taken);
  const piece: Piece = { ...found.piece, x: to.x, y: to.y };
  return { kind: 'moved', build: replace(build, found.piece, piece), piece };
}

/** A right-click on a placed piece: it goes back to the piece list. */
export function removePiece(level: BuildLevel, build: Build, x: number, y: number): Edit | null {
  const found = mineAt(level, build, x, y);
  if (found.kind !== 'mine') return notMine(found);
  return { kind: 'removed', build: replace(build, found.piece, null), freed: pieceShape(found.piece) };
}
