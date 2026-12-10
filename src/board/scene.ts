// What the board shows, and how to draw it as SVG markup for one camera pose. Pure: no DOM.
// The look is a white-card architect's model on warm paper (spec: Board, art and motion → Look).
import { MODEL_LOGOS } from '../assets/models/logos.ts';
import type { Build, ModelId, Piece, Side } from '../sim/level.gen.ts';
import { MODELS } from '../sim/models.ts';
import { DIRS, DX, DY, opp, SIDE_DIR, SIDES, tileKey, type Dir } from '../sim/geometry.ts';
import type { ShippedLevel } from '../shell/levels.ts';
import { projection, type Camera, type Point, type Projection } from './camera.ts';
import { routeColours, segment, type RouteColours } from './routes.ts';

export { tileKey, type Dir } from '../sim/geometry.ts';

export type Lock = 'branch' | 'full';

/** One occupied tile of the board. */
export type SceneCell =
  | { kind: 'user'; name: string; facing: Dir }
  | { kind: 'model'; model: ModelId }
  | { kind: 'virtual'; name: string; primary: ModelId; fallback: ModelId }
  | { kind: 'mask' }
  | { kind: 'block' }
  | { kind: 'wall' }
  | { kind: 'link'; sides: [Dir, Dir]; locked: Lock | null }
  | { kind: 'junction'; stem: Dir; branches: [Dir, Dir]; branch: 0 | 1; locked: Lock | null };

/**
 * A request drawn on the board: a cube in the colour of the model its tier needs, with no logo
 * (where it ends up depends on the route), its safety marker, and a pink sticker on top once the
 * Mask has masked it. The run ticket animates it by moving `x`/`y` (tile coordinates of its centre,
 * fractional while it travels) and calling `setRequests` each frame.
 */
export type RequestSprite = {
  /** The player-facing number, `#<n>`. */
  n: number;
  /** The model whose colour the cube wears (the model its tier needs). */
  model: ModelId;
  safety: 'clean' | 'pii' | 'malicious';
  /** Masked by the Mask: the cube wears a pink sticker on top from then on. */
  masked?: boolean;
  x: number;
  y: number;
  /** 0–1, for growing out of a desk or driving into a plinth. Default 1. */
  scale?: number;
  /** Height above the tile top, in view units (negative sinks through a grate). Default 0. */
  lift?: number;
  /** Drawn with a red outline as the request that failed. */
  failed?: boolean;
};

/**
 * What a level-placed piece is doing this frame during a run, keyed by tile. The run computes it
 * from its clock each frame (spec: Board, art and motion → Motion); planning leaves it empty.
 */
export type CellMotion = {
  /** 0–1: a user's desk screen flashing as it sends. */
  flash?: number;
  /** View units a model's cap is raised by: the jump on a charge, the bob while generating. */
  capLift?: number;
  /** 0–1: a model's cap, the Mask's roof or the Block's bars lighting up. */
  glow?: number;
  /** A model generating: its chip reads "<Model> generating…". */
  busy?: boolean;
  /** A junction's branch during a run. */
  branch?: 0 | 1;
  /** 0–1: how far its pivot has swung to `branch`; below 1 it is still swinging. */
  swing?: number;
};

/** A ring on a tile, e.g. the red ring of a refused drop. */
export type Mark = { x: number; y: number; colour: string };

/**
 * A failed run's post-mortem: a red dashed ring on the failure tile and, once `dim` rises, the board
 * under a paper overlay with the culprit's route redrawn in red and only the lit tiles and requests
 * above it (spec: Failure presentation).
 */
export type Spotlight = {
  /** The tile the run failed on (it can be off the board, for a dead end). */
  ring: { x: number; y: number };
  /** 0–1: how far the paper overlay has faded in. */
  dim: number;
  /** Each lit request's route, as the tiles it visited from its user to where it stopped. */
  routes: { x: number; y: number }[][];
  /** Tile keys drawn above the overlay. */
  tiles: string[];
  /** Request numbers (`#n`) drawn above the overlay. */
  requests: number[];
};

export type Scene = {
  w: number;
  h: number;
  cells: Map<string, SceneCell>;
  /** A faded piece under the cursor while dragging from the piece list. */
  preview: Piece | null;
  /** The stroke hint: a fainter piece where a stroke would lay its first link. */
  hint: Piece | null;
  requests: RequestSprite[];
  /** Models in an outage: grey cap, faded logo. */
  down: ReadonlySet<ModelId>;
  marks: Mark[];
  /** Per-tile motion during a run. */
  motion: ReadonlyMap<string, CellMotion>;
  /** A failed run's ring, dim and lit route; null otherwise. */
  spotlight: Spotlight | null;
};

/** Each logo sized to its 24×24 view box, so it can be placed with a transform. */
const sized = (svg: string) => svg.replace('<svg ', '<svg width="24" height="24" overflow="visible" ');
const LOGO = Object.fromEntries(Object.entries(MODEL_LOGOS).map(([id, svg]) => [id, sized(svg)])) as Record<ModelId, string>;
/** Cap and cube colours. Slopus coral, Sock black, Tuna green. */
export const MODEL_COLOUR: Record<ModelId, string> = { slopus: '#D97757', sock: '#121214', tuna: '#10A37F' };
/** Plinth height steps: taller for bigger models. */
const MODEL_HEIGHT: Record<ModelId, number> = { tuna: 1, sock: 2, slopus: 3 };

export function pieceCell(p: Piece, locked: Lock | null): SceneCell {
  if (p.kind === 'link') return { kind: 'link', sides: [SIDE_DIR[p.sides[0] as Side], SIDE_DIR[p.sides[1] as Side]], locked };
  return { kind: 'junction', stem: SIDE_DIR[p.stem], branches: [SIDE_DIR[p.branches[0]], SIDE_DIR[p.branches[1]]], branch: p.branch, locked };
}

/** The level's own tiles, plus the player's build on top. */
export function levelScene(level: ShippedLevel, build: Build = { pieces: [] }): Scene {
  const cells = new Map<string, SceneCell>();
  for (const u of level.users) cells.set(tileKey(u.x, u.y), { kind: 'user', name: u.name, facing: SIDE_DIR[u.facing] });
  for (const m of level.models) cells.set(tileKey(m.x, m.y), { kind: 'model', model: m.model });
  for (const v of level.virtualModels ?? []) cells.set(tileKey(v.x, v.y), { kind: 'virtual', name: v.name, primary: v.primary, fallback: v.fallback });
  for (const g of level.guardrails ?? []) cells.set(tileKey(g.x, g.y), { kind: g.kind });
  for (const w of level.walls ?? []) cells.set(tileKey(w.x, w.y), { kind: 'wall' });
  for (const l of level.locked ?? []) cells.set(tileKey(l.piece.x, l.piece.y), pieceCell(l.piece, l.lock));
  for (const p of build.pieces) if (!cells.has(tileKey(p.x, p.y))) cells.set(tileKey(p.x, p.y), pieceCell(p, null));
  for (const b of build.branches ?? []) {
    const c = cells.get(tileKey(b.x, b.y));
    if (c?.kind === 'junction') c.branch = b.branch;
  }
  return { w: level.grid.w, h: level.grid.h, cells, preview: null, hint: null, requests: [], down: new Set(), marks: [], motion: new Map(), spotlight: null };
}

/** The sides a cell's links leave by. */
function ends(c: SceneCell | undefined): Dir[] {
  if (!c) return [];
  if (c.kind === 'link') return c.sides;
  if (c.kind === 'junction') return [c.stem, ...c.branches];
  if (c.kind === 'user') return [c.facing];
  return [];
}

/** Sides of (x, y) that a neighbour's link points into: where a destination draws its stub. */
function stubs(s: Scene, x: number, y: number): Dir[] {
  return DIRS.filter(d => ends(s.cells.get(tileKey(x + DX[d]!, y + DY[d]!))).includes(opp(d)));
}

// ── Drawing ─────────────────────────────────────────────────────────────────
const SIDE: Point[] = [[.5, 0], [1, .5], [.5, 1], [0, .5]];
const TZ = 5;   // height of a filled tile; everything on a tile stands on it
const EZ = 2;   // height of an empty tile
const IN = .04; // tiles and links stop short of the edge so each tile reads as its own piece
const INK = '#222220';
const FONT = 'font-family="IBM Plex Sans, sans-serif"';
const MONO = 'font-family="IBM Plex Mono, monospace"';
type Faces = { t: string; l: string; r: string };
const PAPER: Faces = { t: '#FFFFFF', l: '#DEDED9', r: '#EFEFEB' };
const EDGE = 'stroke="#B4B4AE" stroke-width=".7" stroke-linejoin="round"';
const TILE = 'stroke="#A8A8A2" stroke-width=".8" stroke-linejoin="round"';

const f1 = (n: number) => n.toFixed(1);
const pts = (a: Point[]) => a.map(q => `${f1(q[0])},${f1(q[1])}`).join(' ');
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** `a` blended towards `b` by `k` (0–1). */
export function mix(a: string, b: string, k: number): string {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i]! - v) * Math.max(0, Math.min(1, k))).toString(16).padStart(2, '0')).join('');
}

export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.round(Math.min(255, v * k)).toString(16).padStart(2, '0');
  return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

/** Drawing helpers bound to one projection, shared by the board and its illustrations. */
export function pen(pr: Projection) {
  const { P, sinYaw: sa, cosYaw: ca, rise: cp } = pr;
  const prism = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: Faces, st = EDGE): string => {
    let o = '';
    const faces: [Point, Point, number, number][] = [[[x0, y0], [x1, y0], 0, -1], [[x1, y0], [x1, y1], 1, 0], [[x1, y1], [x0, y1], 0, 1], [[x0, y1], [x0, y0], -1, 0]];
    if (cp > 0.02) for (const [q1, q2, nx, ny] of faces) {
      if (nx * sa + ny * ca <= 0.001) continue;
      o += `<polygon points="${pts([P(...q1, z1), P(...q2, z1), P(...q2, z0), P(...q1, z0)])}" fill="${nx * ca - ny * sa < 0 ? c.l : c.r}" ${st}/>`;
    }
    return o + `<polygon points="${pts([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)])}" fill="${c.t}" ${st}/>`;
  };
  const box = (x: number, y: number, w: number, d: number, z0: number, h: number, c: Faces, st?: string) =>
    prism(x - w / 2, x + w / 2, y - d / 2, y + d / 2, z0 + TZ, z0 + TZ + h, c, st);
  /** SVG markup on a 24×24 view box, laid flat on the board at height z. */
  const flat = (svg: string, x: number, y: number, z: number, size: number, opacity = 1) => {
    const k = size / 24, o = P(x - size / 2, y - size / 2, z + TZ), ex = P(1, 0), ey = P(0, 1), z0 = P(0, 0);
    return `<g opacity="${opacity}" transform="matrix(${(ex[0] - z0[0]) * k} ${(ex[1] - z0[1]) * k} ${(ey[0] - z0[0]) * k} ${(ey[1] - z0[1]) * k} ${o[0]} ${o[1]})">${svg}</g>`;
  };
  /** Where a line leaves side d: short of the edge by `inset`, or on it (0) where it meets the neighbour's line. */
  const sideP = (x: number, y: number, d: Dir, inset = IN) => P(x + .5 + (SIDE[d]![0] - .5) * (1 - 2 * inset), y + .5 + (SIDE[d]![1] - .5) * (1 - 2 * inset), TZ);
  const mid = (x: number, y: number) => P(x + .5, y + .5, TZ);
  const path = (x: number, y: number, a: Dir, b: Dir, ia = IN, ib = IN) => {
    const A = sideP(x, y, a, ia), B = sideP(x, y, b, ib), M = mid(x, y);
    return a % 2 !== b % 2 ? `M${pts([A])} Q${pts([M])} ${pts([B])}` : `M${pts([A])} L${pts([B])}`;
  };
  const stub = (x: number, y: number, d: Dir, to: Point = mid(x, y), colour = INK, inset = IN, attrs = '') => linkPath(`M${pts([sideP(x, y, d, inset)])} L${pts([to])}`, colour, attrs);
  const linkPath = (d: string, colour = INK, attrs = '') => `<path${attrs} d="${d}" fill="none" stroke="${colour}" stroke-width="7" stroke-linejoin="round"/>`;
  const dotted = (d: string, colour = '#B4B4AE', attrs = '') => `<path${attrs} d="${d}" fill="none" stroke="${colour}" stroke-width="4" stroke-dasharray="1 8" stroke-linecap="round"/>`;
  /** A small white chip in Langfuse's badge style, floating above a point. */
  const chip = (pt: Point, text: string, logo?: ModelId, lift = 12) => {
    const w = text.length * 6.3 + 14 + (logo ? 15 : 0), x0 = pt[0] - w / 2, y0 = pt[1] - lift - 20;
    let h = `<rect x="${f1(x0)}" y="${f1(y0)}" width="${f1(w)}" height="20" rx="6" fill="#fff" stroke="#D4D4D8"/>`;
    if (logo) h += `<g transform="translate(${f1(x0 + 5)} ${f1(y0 + 4)}) scale(.5)">${LOGO[logo]}</g>`;
    return h + `<text x="${f1(x0 + (logo ? 22 : 7))}" y="${f1(y0 + 14)}" ${FONT} font-size="11.5" fill="#27272A">${esc(text)}</text>`;
  };
  return { P, prism, box, flat, sideP, mid, path, stub, linkPath, dotted, chip };
}

type Pen = ReturnType<typeof pen>;
type Item = { depth: number; svg: string };

/** The Mask's tunnel axis: N–S when only N or S neighbours point in, E–W otherwise. */
function maskAxis(s: Scene, x: number, y: number): [Dir, Dir] {
  const st = stubs(s, x, y);
  return st.some(d => d % 2 === 0) && !st.some(d => d % 2 === 1) ? [0, 2] : [1, 3];
}

/** Whether the cell at (x, y) draws a line out to its side d. */
function opens(s: Scene, x: number, y: number, d: Dir): boolean {
  const c = s.cells.get(tileKey(x, y));
  switch (c?.kind) {
    case 'link': case 'junction': case 'user': return ends(c).includes(d);
    case 'mask': return maskAxis(s, x, y).includes(d);
    case 'block': case 'model': case 'virtual': return stubs(s, x, y).includes(d);
    default: return false;
  }
}

/** How far short of side d a line on (x, y) stops: on the edge where it meets the neighbour's line, else just short. */
function inset(s: Scene, x: number, y: number, d: Dir): number {
  return opens(s, x, y, d) && opens(s, x + DX[d]!, y + DY[d]!, opp(d)) ? 0 : IN;
}

const NEUTRAL = 'none';
/** The model a line leads to, or 'none'. */
const routeOf = (rc: RouteColours, key: string, seg: string): ModelId | typeof NEUTRAL => rc.get(key)?.get(seg) ?? NEUTRAL;
/** A line on no route to a model: grey, so it never reads as Sock's black. */
export const UNROUTED = '#A3A39C';
const ink = (m: ModelId | typeof NEUTRAL) => m === NEUTRAL ? UNROUTED : MODEL_COLOUR[m];
const dots = (m: ModelId | typeof NEUTRAL) => m === NEUTRAL ? '#C4C4BE' : MODEL_COLOUR[m];
const line = (seg: string, m: string) => ` data-line="${seg}" data-route="${m}"`;

/** The printed top of a filled tile: its link, junction or destination stub, each line in its route's colour. */
function tileTop(g: Pen, s: Scene, x: number, y: number, c: SceneCell, rc: RouteColours): string {
  const tile = g.prism(x + IN, x + 1 - IN, y + IN, y + 1 - IN, 0, TZ, { t: '#FFFFFF', l: '#C8C8C2', r: '#DEDED9' },
    c.kind !== 'wall' && 'locked' in c && c.locked ? 'stroke="#18181B" stroke-width="2.2" stroke-linejoin="round"' : TILE);
  const key = tileKey(x, y), at = (d: Dir) => inset(s, x, y, d);
  const through = (a: Dir, b: Dir, solid = true) => {
    const seg = segment(a, b), m = routeOf(rc, key, seg), d = g.path(x, y, a, b, at(a), at(b));
    return solid ? g.linkPath(d, ink(m), line(seg, m)) : g.dotted(d, dots(m), line(seg, m));
  };
  let o = tile;
  switch (c.kind) {
    case 'link': o += through(c.sides[0], c.sides[1]); break;
    case 'junction': {
      // During a run the pivot swings to the branch it now points at: the lever turns, the solid branch follows halfway.
      const mo = s.motion.get(key), branch = mo?.branch ?? c.branch, a = mo?.swing ?? 1, e = 1 - Math.pow(1 - a, 3);
      const on = c.branches[branch], off = c.branches[1 - branch]!;
      const solid = a < .5 ? off : on, faint = solid === on ? off : on;
      o += through(c.stem, faint, false) + through(c.stem, solid);
      const M = g.mid(x, y), T1 = g.sideP(x, y, on), T0 = g.sideP(x, y, off), over = 1 + .25 * Math.sin(a * Math.PI);
      const tx = M[0] + (T0[0] + (T1[0] - T0[0]) * e - M[0]) * .55 * over, ty = M[1] + (T0[1] + (T1[1] - T0[1]) * e - M[1]) * .55 * over;
      o += `<circle cx="${f1(M[0])}" cy="${f1(M[1])}" r="${f1(7.5 + 3 * Math.sin(a * Math.PI))}" fill="#FBFF81" stroke="${INK}" stroke-width="1.6"/>`
        + `<line x1="${f1(M[0])}" y1="${f1(M[1])}" x2="${f1(tx)}" y2="${f1(ty)}" stroke="#FBFF81" stroke-width="2.2" stroke-linecap="round"/>`
        + `<circle data-pivot="${key}" cx="${f1(M[0])}" cy="${f1(M[1])}" r="14" fill="transparent"/>`;
      break;
    }
    case 'user': {
      const seg = segment(c.facing), m = routeOf(rc, key, seg);
      o += g.stub(x, y, c.facing, g.mid(x, y), ink(m), at(c.facing), line(seg, m));
      break;
    }
    case 'mask': { const [p, q] = maskAxis(s, x, y); o += through(p, q); break; }
    case 'block': {
      const q = (u: number, v: number) => g.P(x + u, y + v, TZ);
      for (const d of stubs(s, x, y)) {
        const seg = segment(d, opp(d)), m = routeOf(rc, key, seg);
        o += g.stub(x, y, d, g.P(x + .5 + (SIDE[d]![0] - .5) * .68, y + .5 + (SIDE[d]![1] - .5) * .68, TZ), ink(m), at(d), line(seg, m));
      }
      const glow = s.motion.get(key)?.glow ?? 0;
      o += `<polygon points="${pts([q(.16, .16), q(.84, .16), q(.84, .84), q(.16, .84)])}" fill="${mix(INK, '#7F1D1D', glow)}"/>`;
      for (let i = 0; i < 5; i++) {
        const t = .22 + .56 * (i + .5) / 5, a = q(t, .22), b = q(t, .78);
        o += `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="${mix('#DC2626', '#FFD0C8', glow)}" stroke-width="${f1(2 + 2.5 * glow)}"/>`;
      }
      break;
    }
    case 'model': case 'virtual':
      for (const d of stubs(s, x, y)) { const seg = segment(d), m = routeOf(rc, key, seg); o += g.stub(x, y, d, g.mid(x, y), ink(m), at(d), line(seg, m)); }
      break;
    case 'wall': break;
  }
  return o;
}

/** A tile's route attributes: the model its line (a junction's solid branch) leads to, and a junction's other branch. */
function routeAttrs(s: Scene, x: number, y: number, c: SceneCell, rc: RouteColours): string {
  const key = tileKey(x, y);
  switch (c.kind) {
    case 'link': return ` data-route="${routeOf(rc, key, segment(...c.sides))}"`;
    case 'user': return ` data-route="${routeOf(rc, key, segment(c.facing))}"`;
    case 'mask': return ` data-route="${routeOf(rc, key, segment(...maskAxis(s, x, y)))}"`;
    case 'junction': {
      const b = s.motion.get(key)?.branch ?? c.branch;
      return ` data-route="${routeOf(rc, key, segment(c.stem, c.branches[b]))}" data-route-off="${routeOf(rc, key, segment(c.stem, c.branches[1 - b]!))}"`;
    }
    default: return '';
  }
}

/** Whatever stands up off a tile, and its label chip. */
function raised(g: Pen, s: Scene, x: number, y: number, c: SceneCell, inside: string): { svg: string; label: string } {
  const mo = s.motion.get(tileKey(x, y)) ?? {};
  switch (c.kind) {
    case 'wall': return { svg: g.prism(x + .06, x + .94, y + .06, y + .94, 0, 20, { t: '#E5E5E1', l: '#C8C8C2', r: '#D6D6CF' }), label: '' };
    case 'user': return {
      svg: g.box(x + .5, y + .5, .5, .34, 0, 9, PAPER)
        + g.box(x + .5, y + .42, .4, .05, 9, 15, { t: mix('#3D3D38', '#FBFF81', mo.flash ?? 0), l: INK, r: mix('#3D3D38', '#FBFF81', mo.flash ?? 0) }),
      label: g.chip(g.P(x + .5, y + .5, 24 + TZ), c.name),
    };
    case 'model': {
      const H = 6 + MODEL_HEIGHT[c.model] * 11, down = s.down.has(c.model), col = down ? '#A1A1AA' : MODEL_COLOUR[c.model];
      const m = MODELS[c.model], lift = mo.capLift ?? 0, top = mix(col, '#FFFFFF', (mo.glow ?? 0) * .55);
      return {
        svg: g.box(x + .5, y + .5, .62, .62, 0, H, PAPER) + g.box(x + .5, y + .5, .62, .62, H + lift, 6, { t: top, l: shade(col, .74), r: shade(col, .88) })
          + g.flat(LOGO[c.model], x + .5, y + .5, H + 6 + lift, .44, down ? .35 : 1),
        label: g.chip(g.P(x + .5, y + .5, H + 6 + lift + TZ), mo.busy ? `${m.name} generating…` : `${m.name} $${m.cost}`, c.model),
      };
    }
    case 'virtual': {
      // A dashed paper plinth: a model that isn't one. Its cap shows the primary, with the fallback's logo on its face.
      const H = 6 + 2 * 11, col = s.down.has(c.primary) ? '#A1A1AA' : MODEL_COLOUR[c.primary];
      const lift = mo.capLift ?? 0;
      const dashed = 'stroke="#71717A" stroke-width=".9" stroke-dasharray="3 2" stroke-linejoin="round"';
      return {
        svg: g.box(x + .5, y + .5, .62, .62, 0, H, PAPER, dashed) + g.box(x + .5, y + .5, .62, .62, H + lift, 6, { t: mix(col, '#FFFFFF', (mo.glow ?? 0) * .55), l: shade(col, .74), r: shade(col, .88) })
          + g.flat(LOGO[c.primary], x + .42, y + .42, H + 6 + lift, .3) + g.flat(LOGO[c.fallback], x + .62, y + .62, H + 6 + lift, .2),
        label: g.chip(g.P(x + .5, y + .5, H + 6 + lift + TZ), `${c.name}: ${MODELS[c.primary].name}, else ${MODELS[c.fallback].name}`, c.primary),
      };
    }
    case 'mask': {
      // A closed tunnel along its link: far wall, whatever is inside, near wall, then the pink lintel.
      const alongX = maskAxis(s, x, y)[0] === 1;
      const wallsAt = alongX ? [[x + .5, y + .12], [x + .5, y + .88]] : [[x + .12, y + .5], [x + .88, y + .5]];
      const ws = wallsAt.sort((a, b) => g.P(a[0]!, a[1]!)[1] - g.P(b[0]!, b[1]!)[1]);
      const wall = (q: number[]) => alongX ? g.box(q[0]!, q[1]!, .76, .08, 0, 26, PAPER) : g.box(q[0]!, q[1]!, .08, .76, 0, 26, PAPER);
      return {
        svg: wall(ws[0]!) + inside + wall(ws[1]!)
          + g.prism(x + .08, x + .92, y + .08, y + .92, 26 + TZ, 32 + TZ, { t: mix('#E8669A', '#FFD3E4', mo.glow ?? 0), l: '#B8406F', r: '#D05386' }),
        label: g.chip(g.P(x + .5, y + .5, 32 + TZ), 'Mask'),
      };
    }
    case 'block': return { svg: '', label: g.chip(g.P(x + .5, y + .5, TZ), 'Block', undefined, 14) };
    default: return { svg: '', label: '' };
  }
}

/** The Mask's sticker: a pink label stuck flat across the top of a masked request's cube. */
function sticker(g: Pen, x: number, y: number, z: number, w: number): string {
  const a = w * .36, b = w * .2;
  return `<polygon data-sticker points="${pts([g.P(x - a, y - b, z), g.P(x + a, y - b, z), g.P(x + a, y + b, z), g.P(x - a, y + b, z)])}" fill="#F9A8D4" stroke="#DB2777" stroke-width=".8" stroke-linejoin="round"/>`;
}

function request(g: Pen, r: RequestSprite): { svg: string; label: string } {
  const sc = r.scale ?? 1, z = r.lift ?? 0, col = MODEL_COLOUR[r.model], red = r.safety === 'malicious' || r.failed;
  if (sc < .03) return { svg: '', label: '' };
  const w = .3 * sc, hgt = 15 * sc, sw = w / 2 + .035, { x, y } = r;
  const svg = `<g data-request="${r.n}"><polygon points="${pts([g.P(x - sw, y - sw, TZ), g.P(x + sw, y - sw, TZ), g.P(x + sw, y + sw, TZ), g.P(x - sw, y + sw, TZ)])}" fill="${INK}" opacity=".16"/>`
    + g.prism(x - w / 2, x + w / 2, y - w / 2, y + w / 2, TZ + z, TZ + z + hgt, { t: col, l: shade(col, .7), r: shade(col, .85) },
      `stroke="${red ? '#DC2626' : '#fff'}" stroke-width="${red ? 2.6 : 1.4}" stroke-linejoin="round"`)
    + (r.masked ? sticker(g, x, y, TZ + z + hgt, w) : '') + '</g>';
  if (sc < .6) return { svg, label: '' };
  const t = g.P(x, y, TZ + z + hgt);
  let label = '';
  const tag = (text: string, wd: number, bg: string, bd: string, fg: string) =>
    `<rect x="${f1(t[0] - wd / 2)}" y="${f1(t[1] - 32)}" width="${wd}" height="17" rx="4" fill="${bg}" stroke="${bd}"/><text x="${f1(t[0])}" y="${f1(t[1] - 20)}" text-anchor="middle" ${FONT} font-size="10.5" font-weight="500" fill="${fg}">${text}</text>`;
  if (r.safety === 'pii') label += tag('🔒 PII', 48, '#FCE7F3', '#DB2777', '#9D174D');
  if (r.safety === 'malicious') label += tag('⚠ Attack', 60, '#FFE2E2', '#DC2626', '#9F0712');
  label += `<text x="${f1(t[0] + 16)}" y="${f1(t[1] + 3)}" ${MONO} font-size="11" fill="#52525B">#${r.n}</text>`;
  return { svg, label };
}

/** The whole board as SVG markup, far to near, labels on top. */
export function drawScene(s: Scene, cam: Camera, overlay?: (g: Pen) => string): string {
  const pr = projection(cam, s.w, s.h), g = pen(pr);
  const branches = new Map<string, 0 | 1>();
  for (const [key, mo] of s.motion) if (mo.branch !== undefined) branches.set(key, mo.branch);
  const rc = routeColours(s.cells, branches);
  let flatSvg = g.prism(-.25, s.w + .25, -.25, s.h + .25, -14, 0, { t: '#E5E5E1', l: '#C8C8C2', r: '#D6D6CF' });
  const items: Item[] = [];
  let labels = '';
  const reqs = s.requests.map(r => ({ r, key: tileKey(Math.floor(r.x), Math.floor(r.y)), ...request(g, r) }));
  const order: [number, number][] = [];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) order.push([x, y]);
  order.sort((a, b) => pr.depth(a[0] + .5, a[1] + .5) - pr.depth(b[0] + .5, b[1] + .5));
  for (const [x, y] of order) {
    const key = tileKey(x, y), c = s.cells.get(key);
    if (!c) {
      flatSvg += `<g data-tile="${key}" data-kind="empty">${g.prism(x + IN, x + 1 - IN, y + IN, y + 1 - IN, 0, EZ, { t: '#F6F6F3', l: '#D6D6CF', r: '#E5E5E1' }, 'stroke="#D6D6CF" stroke-width=".7" stroke-linejoin="round"')}</g>`;
      continue;
    }
    const extra = (c.kind === 'model' ? ` data-model="${c.model}"${s.down.has(c.model) ? ' data-down="true"' : ''}` : '') + ('locked' in c && c.locked ? ` data-locked="${c.locked}"` : '')
      + (c.kind === 'link' ? ` data-sides="${[...c.sides].sort().map(d => SIDES[d]).join('')}"` : '')
      + (c.kind === 'junction' ? ` data-stem="${SIDES[c.stem]}" data-branch="${SIDES[c.branches[c.branch]]}"` : '');
    flatSvg += `<g data-tile="${key}" data-kind="${c.kind}"${extra}${routeAttrs(s, x, y, c, rc)}>${c.kind === 'wall' ? '' : tileTop(g, s, x, y, c, rc)}</g>`;
    // Requests inside the Mask's tunnel are drawn between its walls, so the tunnel hides them.
    const inside = c.kind === 'mask' ? reqs.filter(q => q.key === key) : [];
    for (const q of inside) q.key = '';
    const up = raised(g, s, x, y, c, inside.map(q => q.svg).join(''));
    if (up.svg) items.push({ depth: pr.depth(x + .5, y + .5), svg: `<g data-tile="${key}">${up.svg}</g>` });
    labels += up.label;
  }
  if (s.hint) {
    const p = s.hint, sides = p.kind === 'link' ? ` data-sides="${p.sides}"` : '';
    flatSvg += `<g opacity=".22" pointer-events="none" data-hint="${tileKey(p.x, p.y)}"${sides}>${tileTop(g, s, p.x, p.y, pieceCell(p, null), new Map())}</g>`;
  }
  if (s.preview) {
    const p = s.preview;
    flatSvg += `<g opacity=".45" pointer-events="none" data-preview="${tileKey(p.x, p.y)}">${tileTop(g, s, p.x, p.y, pieceCell(p, null), new Map())}</g>`;
  }
  for (const m of s.marks) {
    const ring: Point[] = [];
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; ring.push(g.P(m.x + .5 + Math.cos(a) * .42, m.y + .5 + Math.sin(a) * .42, TZ)); }
    labels += `<polygon data-mark="${tileKey(m.x, m.y)}" points="${pts(ring)}" fill="none" stroke="${m.colour}" stroke-width="3" pointer-events="none"/>`;
  }
  for (const q of reqs) {
    if (q.key !== '') items.push({ depth: pr.depth(q.r.x, q.r.y) + .01, svg: q.svg });
    labels += q.label;
  }
  items.sort((a, b) => a.depth - b.depth);
  const lit = s.spotlight ? spotlight(g, s, s.spotlight, reqs, rc) : '';
  return flatSvg + items.map(i => i.svg).join('') + labels + lit + (overlay ? overlay(g) : '');
}

/**
 * One tile drawn on its own: its top, anything raised off it and its label, with route colours and
 * connections read from the whole scene. For a piece animating apart from the board, like the
 * trailer's pieces falling into place.
 */
export function drawTile(s: Scene, cam: Camera, x: number, y: number): string {
  const c = s.cells.get(tileKey(x, y));
  if (!c || c.kind === 'wall') return '';
  const g = pen(projection(cam, s.w, s.h)), up = raised(g, s, x, y, c, '');
  return tileTop(g, s, x, y, c, routeColours(s.cells)) + up.svg + up.label;
}

/** The failure ring, and once dimming, the paper overlay with the lit route, tiles and requests on top. */
function spotlight(g: Pen, s: Scene, sp: Spotlight, reqs: { r: RequestSprite; svg: string; label: string }[], rc: RouteColours): string {
  const ring = (rad: number) => {
    const p: Point[] = [];
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; p.push(g.P(sp.ring.x + .5 + Math.cos(a) * rad, sp.ring.y + .5 + Math.sin(a) * rad, TZ)); }
    return pts(p);
  };
  let o = '';
  if (sp.dim > 0) {
    o += `<rect x="-5000" y="-5000" width="10000" height="10000" fill="#F6F6F3" opacity="${(.68 * Math.min(1, sp.dim)).toFixed(2)}"/>`;
    const k = Math.min(1, sp.dim).toFixed(2);
    for (const route of sp.routes) {
      const line = route.map(t => g.P(t.x + .5, t.y + .5, TZ + 1));
      if (!line.length) continue;
      o += `<polyline data-route points="${pts(line)}" fill="none" stroke="#DC2626" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" opacity="${k}"/>`
        + `<circle cx="${f1(line[0]![0])}" cy="${f1(line[0]![1])}" r="5" fill="#DC2626" opacity="${k}"/>`;
    }
  }
  o += `<polygon data-failure-ring points="${ring(.55)}" fill="rgba(220,38,38,.08)" stroke="#DC2626" stroke-width="1.5" stroke-dasharray="4 4"/>`;
  if (sp.dim > 0) {
    for (const key of sp.tiles) {
      const c = s.cells.get(key);
      if (!c) continue;
      const [x, y] = key.split(',').map(Number) as [number, number];
      const up = raised(g, s, x, y, c, '');
      o += (c.kind === 'wall' ? '' : tileTop(g, s, x, y, c, rc)) + up.svg + up.label;
    }
    for (const q of reqs) if (sp.requests.includes(q.r.n)) o += q.svg + q.label;
  }
  return `<g data-spotlight pointer-events="none">${o}</g>`;
}

export type { Pen };
