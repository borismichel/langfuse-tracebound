// The board's camera: an orbit over a half dome above the board, and the projection it implies.
// Board coordinates are tiles (x right, y down, z up in screen units); view coordinates are the
// SVG's user space, which the view box then frames.

/** Where the camera sits and what it frames. */
export type Camera = {
  /** Degrees around the board, clamped to YAW. */
  yaw: number;
  /** Degrees above the board: PITCH[0] is nearly side-on, 90 is straight down. */
  pitch: number;
  /** Zoom factor, clamped to ZOOM. */
  k: number;
  /** View point at the centre of the frame (view coordinates). */
  cx: number;
  cy: number;
};

export const YAW = [-45, 135] as const;
export const PITCH = [6, 90] as const;
export const ZOOM = [0.6, 4] as const;
/** The tilted view the board opens in, and the pitch the 2D/3D switch returns to. */
export const HOME: Camera = { yaw: 45, pitch: 40, k: 1, cx: 0, cy: 0 };
/** View units per tile at zoom 1. */
export const U = 64;

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Clamp every field to the camera's limits. */
export function limit(c: Camera): Camera {
  return { ...c, yaw: clamp(c.yaw, YAW[0], YAW[1]), pitch: clamp(c.pitch, PITCH[0], PITCH[1]), k: clamp(c.k, ZOOM[0], ZOOM[1]) };
}

export type Point = [number, number];

/** A projection for one camera pose, centred on a board of w × h tiles. */
export type Projection = {
  /** Board point to view point. */
  P: (x: number, y: number, z?: number) => Point;
  /** Depth of a board point: larger is nearer the camera. */
  depth: (x: number, y: number) => number;
  /** View point back to the board point at height z. */
  unproject: (vx: number, vy: number, z?: number) => Point;
  sinYaw: number;
  cosYaw: number;
  /** cos(pitch): how much heights show. Zero when looking straight down. */
  rise: number;
};

export function projection(cam: Camera, w: number, h: number): Projection {
  const a = cam.yaw * Math.PI / 180, p = cam.pitch * Math.PI / 180;
  const sa = Math.sin(a), ca = Math.cos(a), sp = Math.sin(p), cp = Math.abs(Math.cos(p)) < 1e-9 ? 0 : Math.cos(p);
  const rot = (x: number, y: number): Point => {
    const X = x - w / 2, Y = y - h / 2;
    return [X * ca - Y * sa, X * sa + Y * ca];
  };
  return {
    P: (x, y, z = 0) => { const [xr, yr] = rot(x, y); return [xr * U, yr * U * sp - z * cp]; },
    depth: (x, y) => rot(x, y)[1],
    unproject: (vx, vy, z = 0) => {
      const xr = vx / U, yr = (vy + z * cp) / (U * sp);
      return [xr * ca + yr * sa + w / 2, -xr * sa + yr * ca + h / 2];
    },
    sinYaw: sa, cosYaw: ca, rise: cp,
  };
}
