// Small board illustrations by id, for briefing-deck cards. Each is a tiny board drawn by the same
// renderer with a fixed camera, returned as standalone SVG markup. The deck ticket adds ids here.
import type { Piece } from '../sim/level.gen.ts';
import type { ShippedLevel } from '../shell/levels.ts';
import { U, projection, type Camera } from './camera.ts';
import { drawScene, levelScene, type RequestSprite } from './scene.ts';

type Illustration = {
  /** A tiny level: only grid and the placed things matter. */
  board: Pick<ShippedLevel, 'grid' | 'models'> & { users: ShippedLevel['users'][number][] }
    & Partial<Pick<ShippedLevel, 'virtualModels' | 'guardrails' | 'walls' | 'locked'>>;
  /** Player-style pieces: drawn without the locked border. */
  pieces?: Piece[];
  requests?: RequestSprite[];
  camera?: Partial<Camera>;
};

const ILLUSTRATIONS: Record<string, Illustration> = {
  link: {
    board: {
      grid: { w: 4, h: 1 },
      users: [{ id: 'priya', name: 'Priya', x: 0, y: 0, facing: 'E' }],
      models: [{ model: 'sock', x: 3, y: 0 }],
    },
    pieces: [{ kind: 'link', x: 1, y: 0, sides: 'EW' }, { kind: 'link', x: 2, y: 0, sides: 'EW' }],
    requests: [{ n: 1, model: 'sock', safety: 'clean', x: 1.5, y: .5 }],
  },
  junction: {
    board: {
      grid: { w: 3, h: 3 },
      users: [{ id: 'max', name: 'Max', x: 0, y: 1, facing: 'E' }],
      models: [{ model: 'slopus', x: 2, y: 0 }, { model: 'tuna', x: 2, y: 2 }],
    },
    pieces: [
      { kind: 'junction', x: 1, y: 1, stem: 'W', branches: ['N', 'S'], branch: 0 },
      { kind: 'link', x: 1, y: 0, sides: 'ES' },
      { kind: 'link', x: 1, y: 2, sides: 'NE' },
    ],
  },
  guardrails: {
    board: {
      grid: { w: 3, h: 2 },
      users: [],
      models: [],
      guardrails: [{ kind: 'mask', x: 0, y: 0 }, { kind: 'block', x: 2, y: 1 }],
    },
  },
};

export const illustrationIds = Object.keys(ILLUSTRATIONS);

/** Standalone SVG markup for an illustration, or null for an unknown id. */
export function illustration(id: string): string | null {
  const ill = ILLUSTRATIONS[id];
  if (!ill) return null;
  const level = { walls: [], virtualModels: [], guardrails: [], locked: [], ...ill.board } as unknown as ShippedLevel;
  const scene = levelScene(level, { pieces: ill.pieces ?? [] });
  scene.requests = ill.requests ?? [];
  const cam: Camera = { yaw: 45, pitch: 40, k: 1, cx: 0, cy: 0, ...ill.camera };
  const { w, h } = level.grid, pr = projection(cam, w, h);
  const c = [[0, 0], [w, 0], [0, h], [w, h]].flatMap(([x, y]) => [pr.P(x!, y!, -14), pr.P(x!, y!, 60)]);
  const xs = c.map(p => p[0]), ys = c.map(p => p[1]), pad = U * .5;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
  const vb = [x0, y0, Math.max(...xs) + pad - x0, Math.max(...ys) + pad - y0].map(n => n.toFixed(1)).join(' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" data-illustration="${id}">${drawScene(scene, cam)}</svg>`;
}
