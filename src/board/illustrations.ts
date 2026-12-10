// Small board illustrations by id, for briefing-deck cards. Each is a tiny board drawn by the same
// renderer with a fixed camera, returned as standalone SVG markup. The ids are the schema's
// IllustrationId enum, so every id a level can name has a drawing here.
import type { IllustrationId, ModelId, Piece } from '../sim/level.gen.ts';
import type { ShippedLevel } from '../shell/levels.ts';
import { U, projection, type Camera } from './camera.ts';
import { MODEL_COLOUR, drawScene, levelScene, pen, type CellMotion, type Mark, type Pen, type RequestSprite } from './scene.ts';

type Board = {
  kind?: 'board';
  /** A tiny level: only grid and the placed things matter. */
  board: Pick<ShippedLevel, 'grid'> & { users: ShippedLevel['users'][number][]; models: ShippedLevel['models'][number][] }
    & Partial<Pick<ShippedLevel, 'virtualModels' | 'guardrails' | 'walls' | 'locked'>>;
  /** Player-style pieces: drawn without the locked border. */
  pieces?: Piece[];
  /** A faded piece, as while dragging one from the piece list. */
  preview?: Piece;
  requests?: RequestSprite[];
  marks?: Mark[];
  down?: ModelId[];
  motion?: Record<string, CellMotion>;
  /** Chips and notes drawn on top, placed with the board's pen; `touch` words them for taps instead of clicks. */
  notes?: (g: Pen, touch: boolean) => string;
  camera?: Partial<Camera>;
};

/** Not a board: an SVG drawn in the board's palette, such as a tick timeline. */
type Drawing = { kind: 'drawing'; svg: () => string };

const RED = '#DC2626';
const link = (x: number, y: number, sides: string): Piece => ({ kind: 'link', x, y, sides } as Piece);
const user = (id: string, x: number, y: number, facing: 'N' | 'E' | 'S' | 'W' = 'E') => ({ id, name: id[0]!.toUpperCase() + id.slice(1), x, y, facing });

const ILLUSTRATIONS: Record<IllustrationId, Board | Drawing> = {
  gateway: {
    board: {
      grid: { w: 5, h: 2 },
      users: [user('priya', 0, 0), user('max', 0, 1)],
      models: [{ model: 'sock', x: 4, y: 0 }, { model: 'tuna', x: 4, y: 1 }],
    },
    pieces: [link(1, 0, 'EW'), link(2, 0, 'EW'), link(3, 0, 'EW'), link(1, 1, 'EW'), link(2, 1, 'EW'), link(3, 1, 'EW')],
    requests: [{ n: 1, model: 'sock', safety: 'clean', x: 2.5, y: .5 }, { n: 2, model: 'tuna', safety: 'clean', x: 1.5, y: 1.5 }],
  },
  building: {
    board: {
      grid: { w: 6, h: 2 },
      users: [user('priya', 0, 0)],
      models: [{ model: 'sock', x: 5, y: 1 }],
    },
    pieces: [link(1, 0, 'EW'), link(2, 0, 'EW'), link(3, 0, 'SW')],
    preview: link(3, 1, 'NE'),
    marks: [{ x: 3, y: 0, colour: '#9BA10F' }, { x: 1, y: 0, colour: RED }],
    notes: (g, touch) => g.chip(g.P(3.5, 1.5, 5), touch ? 'tap a tile, or drag from Pieces' : 'click a tile, or drag from Pieces', undefined, 14)
      + g.chip(g.P(3.5, .5, 5), touch ? 'tap to turn, drag to move' : 'click to turn, drag to move', undefined, 16)
      + g.chip(g.P(1.5, .5, 5), touch ? 'hold to take back' : 'right-click to take back', undefined, 16),
  },
  run: {
    board: {
      grid: { w: 5, h: 1 },
      users: [user('priya', 0, 0)],
      models: [{ model: 'sock', x: 4, y: 0 }],
    },
    pieces: [link(1, 0, 'EW'), link(2, 0, 'EW'), link(3, 0, 'EW')],
    requests: [{ n: 2, model: 'sock', safety: 'clean', x: 1.5, y: .5 }, { n: 1, model: 'sock', safety: 'clean', x: 3.5, y: .5 }],
    motion: { '4,0': { capLift: .6, glow: .8, busy: true } },
  },
  junction: {
    board: {
      grid: { w: 3, h: 3 },
      users: [user('sam', 0, 1)],
      models: [{ model: 'slopus', x: 2, y: 0 }, { model: 'tuna', x: 2, y: 2 }],
    },
    pieces: [
      { kind: 'junction', x: 1, y: 1, stem: 'W', branches: ['N', 'S'], branch: 1 },
      link(1, 0, 'ES'),
      link(1, 2, 'NE'),
    ],
    marks: [{ x: 1, y: 1, colour: '#9BA10F' }],
  },
  budget: {
    board: {
      grid: { w: 4, h: 1 },
      users: [user('sam', 0, 0)],
      models: [{ model: 'slopus', x: 3, y: 0 }],
    },
    pieces: [link(1, 0, 'EW'), link(2, 0, 'EW')],
    requests: [{ n: 2, model: 'tuna', safety: 'clean', x: 2.5, y: .5 }],
    motion: { '3,0': { capLift: .6, glow: .8 } },
  },
  guardrails: {
    board: {
      grid: { w: 4, h: 3 },
      users: [user('jo', 0, 1)],
      models: [{ model: 'tuna', x: 3, y: 0 }],
      guardrails: [{ kind: 'mask', x: 2, y: 0 }, { kind: 'block', x: 3, y: 2 }],
    },
    pieces: [
      { kind: 'junction', x: 1, y: 1, stem: 'W', branches: ['N', 'S'], branch: 0 },
      link(1, 0, 'ES'), link(1, 2, 'NE'), link(2, 2, 'EW'),
    ],
    requests: [{ n: 2, model: 'tuna', safety: 'pii', x: 1.5, y: .5 }, { n: 3, model: 'tuna', safety: 'malicious', x: 2.5, y: 2.5 }],
  },
  chain: {
    board: {
      grid: { w: 4, h: 3 },
      users: [user('lena', 0, 1)],
      models: [{ model: 'slopus', x: 2, y: 0 }, { model: 'sock', x: 3, y: 1 }, { model: 'tuna', x: 3, y: 2 }],
    },
    pieces: [
      { kind: 'junction', x: 1, y: 1, stem: 'W', branches: ['N', 'E'], branch: 1 },
      link(1, 0, 'ES'),
      { kind: 'junction', x: 2, y: 1, stem: 'W', branches: ['E', 'S'], branch: 0 },
      link(2, 2, 'NE'),
    ],
  },
  merge: {
    board: {
      grid: { w: 4, h: 3 },
      users: [user('kai', 0, 0), user('mia', 0, 2)],
      models: [{ model: 'sock', x: 3, y: 1 }],
    },
    pieces: [
      link(1, 0, 'SW'), link(1, 2, 'NW'),
      { kind: 'junction', x: 1, y: 1, stem: 'E', branches: ['N', 'S'], branch: 0 },
      link(2, 1, 'EW'),
    ],
    requests: [
      { n: 1, model: 'tuna', safety: 'clean', x: 1.5, y: 1.2, failed: true },
      { n: 2, model: 'sock', safety: 'clean', x: 1.5, y: 1.8, failed: true },
    ],
    marks: [{ x: 1, y: 1, colour: RED }],
  },
  'mask-detour': {
    board: {
      grid: { w: 4, h: 2 },
      users: [user('noor', 0, 1)],
      models: [{ model: 'tuna', x: 3, y: 0 }, { model: 'sock', x: 3, y: 1 }],
      guardrails: [{ kind: 'mask', x: 2, y: 0 }],
    },
    pieces: [
      { kind: 'junction', x: 1, y: 1, stem: 'W', branches: ['N', 'E'], branch: 0 },
      link(1, 0, 'ES'), link(2, 1, 'EW'),
    ],
    requests: [{ n: 1, model: 'tuna', safety: 'pii', x: 1.5, y: .5 }, { n: 2, model: 'sock', safety: 'clean', x: 2.5, y: 1.5 }],
  },
  attacks: {
    board: {
      grid: { w: 4, h: 3 },
      users: [user('theo', 0, 1)],
      models: [{ model: 'sock', x: 3, y: 1 }],
      guardrails: [{ kind: 'block', x: 3, y: 2 }],
    },
    pieces: [
      { kind: 'junction', x: 1, y: 1, stem: 'W', branches: ['E', 'S'], branch: 1 },
      link(2, 1, 'EW'), link(1, 2, 'NE'), link(2, 2, 'EW'),
    ],
    requests: [
      { n: 1, model: 'tuna', safety: 'malicious', x: 2.5, y: 2.5 },
      { n: 2, model: 'sock', safety: 'clean', x: 2.5, y: 1.5 },
      { n: 3, model: 'tuna', safety: 'malicious', x: .5, y: 1.5 },
    ],
  },
  outage: { kind: 'drawing', svg: outageTimeline },
  'virtual-model': {
    board: {
      grid: { w: 5, h: 3 },
      users: [user('ravi', 0, 1)],
      models: [{ model: 'sock', x: 4, y: 0 }, { model: 'slopus', x: 4, y: 2 }],
      virtualModels: [{ id: 'sock-backup', name: 'sock-backup', x: 2, y: 1, primary: 'sock', fallback: 'slopus' }],
    },
    pieces: [link(1, 1, 'EW')],
    down: ['sock'],
  },
  locked: {
    board: {
      grid: { w: 4, h: 3 },
      users: [user('hana', 0, 1)],
      models: [{ model: 'sock', x: 3, y: 0 }, { model: 'tuna', x: 3, y: 2 }],
      locked: [
        { lock: 'full', piece: link(1, 1, 'EW') },
        { lock: 'branch', piece: { kind: 'junction', x: 2, y: 1, stem: 'W', branches: ['N', 'S'], branch: 0 } },
        { lock: 'full', piece: link(2, 0, 'ES') },
      ],
    },
    pieces: [link(2, 2, 'NE')],
    marks: [{ x: 2, y: 1, colour: '#9BA10F' }],
  },
};

/**
 * Level 8's outage: a tick timeline with Sock's shaded down window (t10–t16), and each medium
 * request's departure and arrival tick on a direct way to Sock. Only the one arriving inside
 * the window fails; the arrival ticks are the reference build's (departure + 9).
 */
function outageTimeline(): string {
  const X = (t: number) => 24 + t * 17, from = 10, to = 17;
  const g = pen(projection({ yaw: 45, pitch: 40, k: 1, cx: 0, cy: 0 }, 1, 1));
  let s = '';
  for (let t = 0; t <= 22; t += 2) s += `<text x="${X(t)}" y="22" font-family="IBM Plex Mono, monospace" font-size="10" text-anchor="middle" fill="#A1A1AA">t${t}</text>`;
  s += `<rect x="${X(from)}" y="30" width="${X(to) - X(from)}" height="92" rx="4" fill="#E5E5E1" stroke="#A8A8A2" stroke-dasharray="3 3"/>`;
  s += g.chip([(X(from) + X(to)) / 2, 160], `Sock down t${from}–t${to - 1}`, 'sock', 0);
  [[1, 0, 9], [3, 4, 13], [5, 8, 17]].forEach(([n, leave, arrive], i) => {
    const y = 48 + i * 30, bad = arrive! >= from && arrive! < to;
    s += `<line x1="${X(leave!)}" y1="${y}" x2="${X(arrive!)}" y2="${y}" stroke="${MODEL_COLOUR.sock}" stroke-width="2.5" opacity=".5"/>`
      + `<circle cx="${X(leave!)}" cy="${y}" r="5" fill="${MODEL_COLOUR.sock}"/>`
      + `<circle cx="${X(arrive!)}" cy="${y}" r="6" fill="${bad ? RED : '#fff'}" stroke="${bad ? RED : MODEL_COLOUR.sock}" stroke-width="2"/>`
      + `<text x="${X(leave!) - 10}" y="${y + 4}" font-family="IBM Plex Mono, monospace" font-size="10.5" text-anchor="end" fill="#52525B">#${n}</text>`
      + `<text x="${X(arrive!) + 12}" y="${y + 4}" font-family="IBM Plex Sans, sans-serif" font-size="11" fill="${bad ? '#9F0712' : '#3F3F46'}">arrives t${arrive}${bad ? ': 503' : ''}</text>`;
  });
  return s;
}

export const illustrationIds = Object.keys(ILLUSTRATIONS) as IllustrationId[];

/** Standalone SVG markup for an illustration, or null for an unknown id. */
export function illustration(id: string, touch = false): string | null {
  const ill = (ILLUSTRATIONS as Record<string, Board | Drawing | undefined>)[id];
  if (!ill) return null;
  if (ill.kind === 'drawing') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 470 180" role="img" data-illustration="${id}">${ill.svg()}</svg>`;
  }
  return boardSvg(ill, id, touch);
}

function boardSvg(ill: Board, id: string, touch: boolean): string {
  const level = { walls: [], virtualModels: [], guardrails: [], locked: [], ...ill.board } as unknown as ShippedLevel;
  const scene = levelScene(level, { pieces: ill.pieces ?? [] });
  scene.requests = ill.requests ?? [];
  scene.preview = ill.preview ?? null;
  scene.marks = ill.marks ?? [];
  scene.down = new Set(ill.down ?? []);
  scene.motion = new Map(Object.entries(ill.motion ?? {}));
  const cam: Camera = { yaw: 45, pitch: 40, k: 1.5, cx: 0, cy: 0, ...ill.camera };
  const { w, h } = level.grid, pr = projection(cam, w, h);
  const c = [[0, 0], [w, 0], [0, h], [w, h]].flatMap(([x, y]) => [pr.P(x!, y!, -14), pr.P(x!, y!, 60)]);
  const xs = c.map(p => p[0]), ys = c.map(p => p[1]), pad = U * .5;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
  const vb = [x0, y0, Math.max(...xs) + pad - x0, Math.max(...ys) + pad - y0].map(n => n.toFixed(1)).join(' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" data-illustration="${id}">${drawScene(scene, cam, ill.notes ? g => ill.notes!(g, touch) : undefined)}</svg>`;
}

const lane = (from: number, to: number, y: number): Piece[] => Array.from({ length: to - from + 1 }, (_, i) => link(from + i, y, 'EW'));

/** The title screen's background: a finished gateway, three users routed to the three models, one through the Mask. */
const TITLE: Board = {
  board: {
    grid: { w: 14, h: 8 },
    users: [user('priya', 0, 1), user('max', 0, 3), user('lena', 0, 6)],
    models: [{ model: 'sock', x: 13, y: 1 }, { model: 'tuna', x: 13, y: 4 }, { model: 'slopus', x: 13, y: 6 }],
    guardrails: [{ kind: 'mask', x: 5, y: 6 }],
  },
  pieces: [
    ...lane(1, 12, 1),
    ...lane(1, 6, 3), link(7, 3, 'SW'), link(7, 4, 'NE'), ...lane(8, 12, 4),
    ...lane(1, 4, 6), ...lane(6, 12, 6),
  ],
  requests: [
    { n: 1, model: 'sock', safety: 'clean', x: 4.5, y: 1.5 },
    { n: 2, model: 'sock', safety: 'clean', x: 10.5, y: 1.5 },
    { n: 3, model: 'tuna', safety: 'clean', x: 3.5, y: 3.5 },
    { n: 4, model: 'tuna', safety: 'clean', x: 10.5, y: 4.5 },
    { n: 5, model: 'slopus', safety: 'pii', x: 2.5, y: 6.5 },
    { n: 6, model: 'slopus', safety: 'clean', x: 8.5, y: 6.5 },
  ],
};

/** The title screen's background board, drawn by the same renderer as the decks' illustrations. */
export function titleBoard(): string {
  return boardSvg(TITLE, 'title', false);
}
