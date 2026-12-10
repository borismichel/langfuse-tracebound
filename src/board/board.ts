// The board renderer: an imperative SVG inside a host element, with its own camera and a
// requestAnimationFrame loop. Nothing here goes through Preact; the shell only mounts it.
// The API below is what the building and run tickets drive. See createBoard.
import type { Build, ModelId, Piece } from '../sim/level.gen.ts';
import type { ShippedLevel } from '../shell/levels.ts';
import { HOME, U, clamp, limit, projection, type Camera } from './camera.ts';
import { drawScene, levelScene, tileKey, type CellMotion, type Mark, type Pen, type RequestSprite, type Scene, type Spotlight } from './scene.ts';
import './board.css';

export type Tile = { x: number; y: number };

/** A press on the board that didn't move: what the building ticket turns into rotate, flip or remove. */
export type BoardClick = {
  /** The tile under the pointer, or null off the board. */
  tile: Tile | null;
  /** Set when the press landed on a junction's chartreuse pivot. */
  pivot: Tile | null;
  /** 0 left, 2 right. */
  button: number;
  event: PointerEvent;
};

/**
 * What takes over a left press on a tile instead of the camera pan, e.g. moving a placed piece.
 * `move` runs while the pointer moves past the click threshold; `drop` when it is let go after
 * moving. A press that never moves is still a click.
 */
export type Grab = {
  /** A CSS cursor for the board while this grab has the pointer, e.g. a stroke's crosshair. */
  cursor?: string;
  move(clientX: number, clientY: number): void;
  drop(clientX: number, clientY: number): void;
  cancel(): void;
};

export interface Board {
  /** The player's pieces and the starting branches of 🔒 junctions, as the sim's Build. */
  setBuild(build: Build): void;
  /** A faded piece shown under the cursor while dragging from the piece list; null hides it. */
  setPreview(piece: Piece | null): void;
  /**
   * The stroke hint: a fainter piece than the preview, where a stroke would lay its first link,
   * with the crosshair cursor over the board; null hides both.
   */
  setHint(piece: Piece | null): void;
  /** Request cubes to draw this frame. Call from an onFrame hook to animate them. */
  setRequests(requests: RequestSprite[]): void;
  /** Models in an outage: their caps turn grey and their logos fade. */
  setDown(models: readonly ModelId[]): void;
  /** Rings on tiles, e.g. the red ring of a refused drop. */
  setMarks(marks: Mark[]): void;
  /**
   * Adds a layer of extra SVG drawn over the board each frame (floating "+$n", rings, scraps), given
   * the drawing pen. Layers draw in the order they were added; building and the run each add their own.
   * Returns the remove.
   */
  addOverlay(draw: (g: Pen, now: number) => string): () => void;
  /** What level-placed pieces are doing this frame during a run (desk flash, cap jump, pivot swing…), by tile key. */
  setMotion(motion: ReadonlyMap<string, CellMotion>): void;
  /** A failed run's ring, dim and lit route; null clears it. */
  setSpotlight(spotlight: Spotlight | null): void;
  /** Nudge the whole board sideways, e.g. the shake of a refused drop. Pixels. */
  setShake(dx: number): void;
  /** The tile under a client point (the board's tile tops), or null. Works during HTML drags too. */
  tileAt(clientX: number, clientY: number): Tile | null;
  /** The client point over a tile's top centre, e.g. to place HTML beside a tile. */
  tilePoint(tile: Tile): { x: number; y: number };
  /** Called for every press that didn't move (a click), left or right. Returns unsubscribe. */
  onClick(fn: (click: BoardClick) => void): () => void;
  /**
   * Asked on every plain left press on a tile: return a Grab to take the drag over, or null to let
   * the camera pan. Returns unsubscribe.
   */
  onGrab(fn: (tile: Tile) => Grab | null): () => void;
  /** Called when the pointer, not pressed, moves onto another tile or off the board (null). Returns unsubscribe. */
  onHover(fn: (tile: Tile | null) => void): () => void;
  /** Called every animation frame with performance.now(); the board redraws after. Returns unsubscribe. */
  onFrame(fn: (now: number) => void): () => void;
  readonly camera: {
    get(): Camera;
    /** Ease to a pose; fields left out keep their target value. */
    flyTo(to: Partial<Camera>, ms?: number): void;
    reset(): void;
  };
  destroy(): void;
}

const STILL_PX = 5;
/** How long a still touch is held before it counts as a right-click (removing a piece). */
const LONG_PRESS_MS = 550;

const COMPASS = `<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><g class="board-needle"><path d="M20 6l5 14h-10z" fill="#DC2626"/><path d="M20 34l5-14h-10z" fill="#A1A1AA"/></g><circle cx="20" cy="20" r="2" fill="#fff"/></svg>`;

export function createBoard(host: HTMLElement, level: ShippedLevel): Board {
  let scene: Scene = levelScene(level);
  let build: Build = { pieces: [] };
  const overlays = new Set<(g: Pen, now: number) => string>();
  let shake = 0;
  let cam: Camera = { ...HOME };
  let goal: Camera = cam;
  let tween: { from: Camera; to: Camera; t0: number; ms: number } | null = null;
  let dirty = true;
  const clicks = new Set<(c: BoardClick) => void>();
  const frames = new Set<(now: number) => void>();

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'board-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Board');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const root = document.createElementNS(NS, 'g');
  svg.appendChild(root);

  const nav = document.createElement('div');
  nav.className = 'board-nav';
  nav.innerHTML = `<button type="button" class="board-compass" aria-label="Reset view" title="Drag to rotate and tilt, click to reset the view">${COMPASS}</button>`
    + `<button type="button" class="board-tilt" title="Switch between top-down and tilted">2D</button>`
    + `<div class="board-zoom"><button type="button" aria-label="Zoom in" title="Zoom in">+</button><button type="button" aria-label="Zoom out" title="Zoom out">−</button></div>`;
  host.append(svg, nav);
  const compass = nav.querySelector<HTMLButtonElement>('.board-compass')!;
  const needle = nav.querySelector<SVGGElement>('.board-needle')!;
  const tilt = nav.querySelector<HTMLButtonElement>('.board-tilt')!;
  const [zoomIn, zoomOut] = [...nav.querySelectorAll<HTMLButtonElement>('.board-zoom button')] as [HTMLButtonElement, HTMLButtonElement];

  // ── Framing: at zoom 1 the board, seen from HOME, fills the host with a margin ──
  let hostW = 1, hostH = 1;
  const homePr = projection(HOME, scene.w, scene.h);
  const corners = [[0, 0], [scene.w, 0], [0, scene.h], [scene.w, scene.h]].flatMap(([x, y]) => [homePr.P(x!, y!, -14), homePr.P(x!, y!, 50)]);
  const xs = corners.map(c => c[0]), ys = corners.map(c => c[1]);
  const extent = { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  const home: Camera = { ...HOME, cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2 };
  /** View units per screen pixel at the current zoom. */
  const unitsPerPx = () => Math.max(extent.w / hostW, extent.h / hostH) * 1.12 / cam.k;
  const viewBox = () => {
    const s = unitsPerPx(), w = hostW * s, h = hostH * s;
    return [cam.cx - w / 2, cam.cy - h / 2, w, h];
  };
  const toView = (clientX: number, clientY: number): [number, number] => {
    const r = svg.getBoundingClientRect(), [x0, y0, w, h] = viewBox();
    return [x0! + (clientX - r.left) / r.width * w!, y0! + (clientY - r.top) / r.height * h!];
  };
  const resize = new ResizeObserver(() => {
    const r = host.getBoundingClientRect();
    hostW = Math.max(1, r.width); hostH = Math.max(1, r.height); dirty = true;
  });
  resize.observe(host);
  cam = goal = home;

  // ── Camera ──
  const setNow = (c: Camera) => { cam = limit(c); goal = cam; tween = null; dirty = true; };
  const flyTo = (to: Partial<Camera>, ms = 350) => {
    goal = limit({ ...goal, ...to });
    tween = { from: cam, to: goal, t0: performance.now(), ms };
    dirty = true;
  };
  const zoomAt = (f: number, q: [number, number]) => {
    const k = clamp(cam.k * f, 0.6, 4);
    setNow({ ...cam, k, cx: q[0] - (q[0] - cam.cx) * cam.k / k, cy: q[1] - (q[1] - cam.cy) * cam.k / k });
  };

  const tileAt = (clientX: number, clientY: number): Tile | null => {
    const pr = projection(cam, scene.w, scene.h), [vx, vy] = toView(clientX, clientY);
    for (const z of [5, 2]) {
      const [bx, by] = pr.unproject(vx, vy, z), x = Math.floor(bx), y = Math.floor(by);
      if (x < 0 || y < 0 || x >= scene.w || y >= scene.h) continue;
      if (z === 5 && !scene.cells.has(tileKey(x, y))) continue;
      return { x, y };
    }
    return null;
  };

  const tilePoint = ({ x, y }: Tile) => {
    const pr = projection(cam, scene.w, scene.h), [vx, vy] = pr.P(x + .5, y + .5, 5);
    const r = svg.getBoundingClientRect(), [x0, y0, w, h] = viewBox();
    return { x: r.left + (vx - x0!) / w! * r.width, y: r.top + (vy - y0!) / h! * r.height };
  };

  // ── Pointer: drag pans (or a grab takes it), Shift/right-drag orbits, the compass orbits faster; a still press is a click ──
  type Drag = { mode: 'pan' | 'orbit' | 'compass' | 'grab'; x: number; y: number; from: Camera; button: number; pivot: Tile | null; moved: boolean; id: number; grab: Grab | null };
  let drag: Drag | null = null;
  const grabs = new Set<(t: Tile) => Grab | null>();
  const hovers = new Set<(t: Tile | null) => void>();
  let hovered = '';
  const hover = (t: Tile | null) => {
    const key = t ? tileKey(t.x, t.y) : '';
    if (key === hovered) return;
    hovered = key;
    for (const fn of hovers) fn(t);
  };
  const down = (mode: Drag['mode'], e: PointerEvent, pivot: Tile | null, grab: Grab | null = null) => {
    hover(null);
    drag = { mode, x: e.clientX, y: e.clientY, from: { ...cam }, button: e.button, pivot, moved: false, id: e.pointerId, grab };
    svg.style.cursor = grab?.cursor ?? '';
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    e.preventDefault();
  };
  // ── Touch: one finger is the left button. A second finger turns the drag into a pinch (spread
  // to zoom, move together to pan, twist to rotate); tilt stays on the compass and the 2D switch.
  // A still press held LONG_PRESS_MS is the right button, so a long press removes a piece. ──
  const touches = new Map<number, { x: number; y: number }>();
  let pinch: { c: [number, number]; d: number; a: number } | null = null;
  let hold: number | undefined;
  const pinchOf = () => {
    const [p, q] = [...touches.values()] as [{ x: number; y: number }, { x: number; y: number }];
    return { c: [(p.x + q.x) / 2, (p.y + q.y) / 2] as [number, number], d: Math.max(1, Math.hypot(q.x - p.x, q.y - p.y)), a: Math.atan2(q.y - p.y, q.x - p.x) };
  };
  const onTouchDown = (e: PointerEvent) => {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 1) {
      clearTimeout(hold);
      hold = window.setTimeout(() => {
        if (!drag || drag.moved || touches.size !== 1) return;
        const d = drag; drag = null;
        d.grab?.cancel();
        navigator.vibrate?.(12);
        const click: BoardClick = { tile: tileAt(d.x, d.y), pivot: d.pivot, button: 2, event: e };
        for (const fn of clicks) fn(click);
      }, LONG_PRESS_MS);
      return false;
    }
    // The second finger: whatever the first one started (a stroke, a move) is called off.
    clearTimeout(hold);
    drag?.grab?.cancel();
    drag = null;
    if (touches.size === 2) pinch = pinchOf();
    e.preventDefault();
    return true;
  };
  const onTouchMove = (e: PointerEvent) => {
    if (!touches.has(e.pointerId)) return false;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!pinch || touches.size !== 2) return false;
    const now = pinchOf(), s = unitsPerPx();
    zoomAt(now.d / pinch.d, toView(now.c[0], now.c[1]));
    setNow({ ...cam, cx: cam.cx - (now.c[0] - pinch.c[0]) * s, cy: cam.cy - (now.c[1] - pinch.c[1]) * s, yaw: cam.yaw - (now.a - pinch.a) * 180 / Math.PI });
    pinch = now;
    return true;
  };
  const onTouchUp = (e: PointerEvent) => {
    touches.delete(e.pointerId);
    clearTimeout(hold);
    if (touches.size < 2) pinch = null;
  };

  const onSvgDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch' && onTouchDown(e)) return;
    const p = (e.target as Element).closest?.('[data-pivot]')?.getAttribute('data-pivot');
    const pivot = p ? { x: Number(p.split(',')[0]), y: Number(p.split(',')[1]) } : null;
    if (e.shiftKey || e.button === 2) { down('orbit', e, pivot); return; }
    const t = e.button === 0 ? pivot ?? tileAt(e.clientX, e.clientY) : null;
    let grab: Grab | null = null;
    if (t) for (const fn of grabs) { grab = fn(t); if (grab) break; }
    down(grab ? 'grab' : 'pan', e, pivot, grab);
  };
  const onCompassDown = (e: PointerEvent) => down('compass', e, null);
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch' && onTouchMove(e)) return;
    if (!drag && e.currentTarget === svg) { hover(e.buttons ? null : tileAt(e.clientX, e.clientY)); return; }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, f = drag.from;
    if (Math.hypot(dx, dy) >= STILL_PX) drag.moved = true;
    if (!drag.moved) return;
    if (drag.grab) drag.grab.move(e.clientX, e.clientY);
    else if (drag.mode === 'pan') { const s = unitsPerPx(); setNow({ ...cam, cx: f.cx - dx * s, cy: f.cy - dy * s }); }
    else if (drag.mode === 'orbit') setNow({ ...cam, yaw: f.yaw - dx * .4, pitch: f.pitch + dy * .35 });
    else setNow({ ...cam, yaw: f.yaw - dx * .9, pitch: f.pitch + dy * .5 });
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch') onTouchUp(e);
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    svg.style.cursor = '';
    if (d.moved) { d.grab?.drop(e.clientX, e.clientY); return; }
    d.grab?.cancel();
    if (d.mode === 'compass') { reset(); return; }
    const click: BoardClick = { tile: tileAt(e.clientX, e.clientY), pivot: d.pivot, button: d.button, event: e };
    for (const fn of clicks) fn(click);
  };
  const onWheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * .0015), toView(e.clientX, e.clientY)); };
  const noMenu = (e: Event) => e.preventDefault();
  svg.addEventListener('pointerdown', onSvgDown);
  compass.addEventListener('pointerdown', onCompassDown);
  for (const el of [svg, compass]) {
    el.addEventListener('pointermove', onMove as EventListener);
    el.addEventListener('pointerup', onUp as EventListener);
    el.addEventListener('pointercancel', (e: Event) => { onTouchUp(e as PointerEvent); drag?.grab?.cancel(); drag = null; svg.style.cursor = ''; });
  }
  svg.addEventListener('pointerleave', () => { if (!drag) hover(null); });
  svg.addEventListener('wheel', onWheel, { passive: false });
  svg.addEventListener('contextmenu', noMenu);
  const reset = () => flyTo({ ...home }, 450);
  tilt.addEventListener('click', () => flyTo({ pitch: goal.pitch > 80 ? home.pitch : 90 }));
  zoomIn.addEventListener('click', () => flyTo({ k: goal.k * 1.5 }, 250));
  zoomOut.addEventListener('click', () => flyTo({ k: goal.k / 1.5 }, 250));

  // ── The loop ──
  const paint = (now: number) => {
    root.innerHTML = drawScene(scene, cam, overlays.size ? g => [...overlays].map(fn => fn(g, now)).join('') : undefined);
    root.setAttribute('transform', shake ? `translate(${shake * unitsPerPx()} 0)` : '');
    svg.setAttribute('viewBox', viewBox().map(n => n.toFixed(2)).join(' '));
    svg.dataset.yaw = String(Math.round(cam.yaw));
    svg.dataset.pitch = String(Math.round(cam.pitch));
    svg.dataset.zoom = String(Math.round(cam.k * 100) / 100);
    needle.setAttribute('transform', `rotate(${HOME.yaw - cam.yaw} 20 20)`);
    const label = goal.pitch > 80 ? '3D' : '2D';
    if (tilt.textContent !== label) tilt.textContent = label;
  };
  let raf = 0;
  const frame = (now: number) => {
    if (tween) {
      const a = clamp((now - tween.t0) / tween.ms, 0, 1), e = 1 - Math.pow(1 - a, 3), { from, to } = tween;
      const L = (k: keyof Camera) => from[k] + (to[k] - from[k]) * e;
      cam = { yaw: L('yaw'), pitch: L('pitch'), k: L('k'), cx: L('cx'), cy: L('cy') };
      if (a >= 1) { cam = to; tween = null; }
      dirty = true;
    }
    if (frames.size) { for (const fn of frames) fn(now); dirty = true; }
    if (dirty) { dirty = false; paint(now); }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  const rescene = () => {
    const next = levelScene(level, build);
    scene = { ...next, preview: scene.preview, hint: scene.hint, requests: scene.requests, down: scene.down, marks: scene.marks, motion: scene.motion, spotlight: scene.spotlight };
    dirty = true;
  };

  return {
    setBuild(b) { build = b; rescene(); },
    setPreview(p) { scene.preview = p; dirty = true; },
    setHint(p) {
      scene.hint = p; dirty = true;
      if (p) svg.dataset.stroke = 'start'; else delete svg.dataset.stroke;
    },
    setRequests(r) { scene.requests = r; dirty = true; },
    setDown(m) { scene.down = new Set(m); dirty = true; },
    setMarks(m) { scene.marks = m; dirty = true; },
    addOverlay(fn) { overlays.add(fn); dirty = true; return () => { overlays.delete(fn); dirty = true; }; },
    setMotion(m) { scene.motion = m; dirty = true; },
    setSpotlight(sp) { scene.spotlight = sp; dirty = true; },
    setShake(dx) { shake = dx; dirty = true; },
    tileAt,
    tilePoint,
    onClick(fn) { clicks.add(fn); return () => clicks.delete(fn); },
    onGrab(fn) { grabs.add(fn); return () => { grabs.delete(fn); }; },
    onHover(fn) { hovers.add(fn); return () => { hovers.delete(fn); }; },
    onFrame(fn) { frames.add(fn); return () => frames.delete(fn); },
    camera: { get: () => ({ ...cam }), flyTo, reset },
    destroy() {
      cancelAnimationFrame(raf);
      resize.disconnect();
      svg.remove(); nav.remove();
      clicks.clear(); frames.clear(); overlays.clear(); grabs.clear(); hovers.clear();
    },
  };
}
