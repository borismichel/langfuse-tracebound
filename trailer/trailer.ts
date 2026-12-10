// Tracebound's 45-second trailer: motion graphics with no sound, drawn by the game's own board
// renderer from the game's own sim and levels. One clock drives every shot, so the page can play
// in a browser or be stepped frame by frame for a video (scripts/record-trailer.ts, `?capture`).
//
// Continuity: every cut is the same right-to-left swipe with a directional blur, the board keeps
// one orientation from shot to shot, and the camera only moves on action moments, with eased
// whip-pans that blur with their speed. The hero's captions are ink cards that slide in from
// whichever corner is free, so each change registers. No level's solution is shown: the hero and
// trade-off boards are made up, the close-ups crop to one moment, and the levels show only names.
//
// 0–2 "Every chat message is a request." · 2–4.6 Ada's chat message becomes the request ·
// 3.9–13.8 how to play on the hero board: the links fall into place as the request runs, then
// the Mask and its sticker, a junction, Slopus, the trace · 13.8–22.5 the decisions: an attack,
// an outage, a collision, cheaper or faster · 22.5–27 ten levels, five bonus levels at 25 stars ·
// 27–34.6 the requests waiting, and the call to action.
import logoSvg from '../src/assets/logos/langfuse-by-clickhouse.svg?raw';
import { MODEL_LOGOS } from '../src/assets/models/logos.ts';
import { HOME, projection, type Camera } from '../src/board/camera.ts';
import { drawScene, drawTile, levelScene, type Pen, type RequestSprite, type Scene } from '../src/board/scene.ts';
import { modelForTier } from '../src/shell/models.tsx';
import { isDown, motionAt, overlayAt, spritesAt } from '../src/shell/runMotion.ts';
import { titleBackdrop } from '../src/shell/titleBackdrop.ts';
import type { Build, Level, ModelId } from '../src/sim/level.gen.ts';
import { buildTraces, FAILURE_TITLE, maskPii, pieceShape, playback, score, type Playback } from '../src/sim/index.ts';
import { HERO, HERO_BUILD, HERO_EMAIL, HERO_INPUT } from './hero.ts';
import { CHEAPER, FASTER, TRADE } from './tradeoff.ts';
import './trailer.css';

export const DURATION = 34.6;
const W = 1920, H = 1080, FPS = 30;

// ── Levels, read raw so their pressure builds come along ──
const rawLevels = import.meta.glob<string>('../levels/[0-9][0-9]-*.json', { eager: true, query: '?raw', import: 'default' });
const LEVELS: Level[] = Object.keys(rawLevels).sort().map(k => JSON.parse(rawLevels[k]!) as Level);
const CAMPAIGN = LEVELS.filter(l => !l.bonus);
const BONUS = LEVELS.filter(l => l.bonus);
const byId = (id: number) => LEVELS.find(l => l.id === id)!;
const solution = (l: Level): Build => l.solutions[0]!.build;
const plays = new Map<string, Playback>();
const playOf = (l: Level, b: Build, key = `${l.id}:${l.name}:${JSON.stringify(b).length}`) => {
  if (!plays.has(key)) plays.set(key, playback(l, b));
  return plays.get(key)!;
};
const ALL_MODELS: ModelId[] = ['tuna', 'sock', 'slopus'];

// ── Easing and timing ──
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0 before `a`, 1 after `b`; an infinite `a` never starts. */
const seg = (t: number, a: number, b: number) => (Number.isFinite(a) ? clamp01((t - a) / (b - a)) : 0);
const smooth = (k: number) => k * k * (3 - 2 * k);
const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);
const easeIn = (k: number) => k * k * k;
const quint = (k: number) => (k < .5 ? 16 * k ** 5 : 1 - (-2 * k + 2) ** 5 / 2);
const backOut = (k: number) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
/** Piecewise-linear through [time, value] keys. */
function keyed(keys: readonly (readonly [number, number])[], t: number): number {
  if (t <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i]!, [t0, v0] = keys[i - 1]!;
    if (t <= t1) return lerp(v0, v1, (t - t0) / (t1 - t0));
  }
  return keys[keys.length - 1]![1];
}
/** Eased through keyed poses: a quick move (a whip-pan) eases hard in and out, a slow one gently. */
function posed<T extends Record<string, number>>(keys: readonly [number, T][], t: number): T {
  if (t <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, b] = keys[i]!, [t0, a] = keys[i - 1]!;
    if (t <= t1) {
      const u = (t - t0) / (t1 - t0), k = t1 - t0 < .6 ? quint(u) : smooth(u), out = {} as Record<string, number>;
      for (const key of Object.keys(a)) out[key] = lerp(a[key]!, b[key]!, k);
      return out as T;
    }
  }
  return keys[keys.length - 1]![1];
}

// ── DOM helpers ──
const stage = document.getElementById('stage')!;
stage.innerHTML = `<svg width="0" height="0" style="position:absolute"><filter id="mb" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="0 0"/></filter></svg><div id="reel"></div>`;
const reel = document.getElementById('reel')!;
const blurNode = stage.querySelector('feGaussianBlur')!;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, html = '', parent: HTMLElement = reel) => {
  const e = document.createElement(tag); e.className = cls; e.innerHTML = html; parent.appendChild(e); return e;
};
const q = <E extends Element = HTMLElement>(root: Element, sel: string) => root.querySelector(sel) as E;
const qa = <E extends Element = HTMLElement>(root: Element, sel: string) => [...root.querySelectorAll(sel)] as E[];
const css = (e: HTMLElement | SVGElement, styles: Record<string, string | number>) => { for (const [k, v] of Object.entries(styles)) e.style.setProperty(k, String(v)); };
/** Words wrapped for a per-word pop; `*word*` is highlighted in chartreuse, `_word_` in coral, `~word~` in pink. */
const words = (text: string) => text.split(' ').map(w => {
  const m = /^([*_~])(.+)\1([.,?!]?)$/.exec(w);
  if (!m) return `<span class="w">${w}</span>`;
  const cls = m[1] === '*' ? 'mark' : m[1] === '_' ? 'coral' : 'pinkt';
  return `<span class="w"><span class="${cls}">${m[2]}</span>${m[3]}</span>`;
}).join(' ');
/** Pops each word in from below, `gap` seconds apart from `t0`; fades all out from `out`. */
function popWords(root: HTMLElement, t: number, t0: number, gap = .07, out = Infinity, dur = .32) {
  qa(root, '.w').forEach((w, i) => {
    const k = seg(t, t0 + i * gap, t0 + i * gap + dur), o = 1 - seg(t, out, out + .18);
    css(w, { opacity: k > 0 ? Math.min(1, k * 2.5) * o : 0, transform: `translateY(${(1 - backOut(k)) * 60 - (1 - o) * 30}px) scale(${.9 + .1 * backOut(k)})` });
    const mk = q<HTMLElement>(w, '.mark');
    if (mk) mk.style.setProperty('--mk', easeOut(seg(t, t0 + i * gap + .2, t0 + i * gap + .55)).toFixed(3));
  });
}
/** In from below with a little overshoot at `a`, out at `b`. */
function rise(e: HTMLElement, t: number, a: number, b = Infinity, dy = 40) {
  const k = seg(t, a, a + .38), o = 1 - seg(t, b, b + .2);
  css(e, { opacity: Math.min(1, k * 2) * o, transform: `translateY(${(1 - backOut(k)) * dy}px)` });
}
/** A chip popping in at `a`. */
function popChip(e: HTMLElement, t: number, a: number) {
  const k = seg(t, a, a + .3);
  css(e, { opacity: Math.min(1, k * 3), transform: `scale(${backOut(k) || .01})` });
}
/**
 * A caption card sliding in from the side it sits on (`l` or `r`) with a little overshoot, its
 * chartreuse rule sweeping across, out the same way at `b`.
 */
function card(e: HTMLElement, t: number, a: number, b: number, side: 'l' | 'r') {
  const k = seg(t, a, a + .4), o = seg(t, b, b + .22), dir = side === 'l' ? -1 : 1;
  css(e, { opacity: Math.min(1, k * 3) * (1 - o), transform: `translateX(${(dir * (1 - backOut(k)) * 180 + dir * easeIn(o) * 120).toFixed(1)}px) scale(${(.92 + .08 * backOut(k)).toFixed(3)})` });
  e.style.setProperty('--rule', easeOut(seg(t, a + .15, a + .55)).toFixed(3));
}
const chipLogo = (m: ModelId) => MODEL_LOGOS[m].replace('<svg ', '<svg width="24" height="24" ');

// ── The board, framed for the stage ──
/** The one orientation every level shot shares, so only the map changes from cut to cut. */
const YAW = 45, PITCH = 40;
type View = { yaw: number; pitch: number; zoom: number; focus?: [number, number, number]; pull?: number; dx?: number; dy?: number };
type Framed = { svg: string; toPx: (x: number, y: number, z?: number) => [number, number] };
/** The scene drawn for a camera, framed like the game's board at zoom 1 and optionally pulled towards a point. */
function frame(s: Scene, v: View, w = W, h = H, overlay?: (g: Pen) => string, after?: (upp: number, cam: Camera) => string): Framed {
  const cam: Camera = { ...HOME, yaw: v.yaw, pitch: v.pitch };
  const pr = projection(cam, s.w, s.h);
  const corners = [[0, 0], [s.w, 0], [0, s.h], [s.w, s.h]].flatMap(([x, y]) => [pr.P(x!, y!, -14), pr.P(x!, y!, 50)]);
  const xs = corners.map(c => c[0]), ys = corners.map(c => c[1]);
  const ext = { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  let cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const upp = Math.max(ext.w / w, ext.h / h) * 1.12 / v.zoom;
  if (v.focus) { const f = pr.P(v.focus[0], v.focus[1], v.focus[2]); cx = lerp(cx, f[0], v.pull ?? 1); cy = lerp(cy, f[1], v.pull ?? 1); }
  cx -= (v.dx ?? 0) * upp; cy -= (v.dy ?? 0) * upp;
  const x0 = cx - w * upp / 2, y0 = cy - h * upp / 2;
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" class="board" viewBox="${x0.toFixed(1)} ${y0.toFixed(1)} ${(w * upp).toFixed(1)} ${(h * upp).toFixed(1)}" width="${w}" height="${h}">${drawScene(s, cam, overlay)}${after ? after(upp, cam) : ''}</svg>`,
    toPx: (x, y, z = 0) => { const p = pr.P(x, y, z + 5); return [(p[0] - x0) / upp, (p[1] - y0) / upp]; },
  };
}
/** A level mid-run at time `now` (ticks): its build, cubes, motion and outages. */
function runScene(l: Level, now: number, b: Build, p: Playback = playOf(l, b)): Scene {
  const s = levelScene(l, b);
  s.requests = spritesAt(p, l, now);
  s.motion = motionAt(p, now);
  s.down = new Set(ALL_MODELS.filter(m => isDown(l, m, Math.floor(now))));
  return s;
}
/**
 * A level in planning with its requests waiting: each user's requests stacked on the desk in the
 * colour of their tier, dropping in from `t0`. Locked pieces show; no build, so no solution.
 */
function waitingScene(l: Level, t: number, t0: number): Scene {
  const s = levelScene(l);
  let n = 1;
  s.requests = l.users.flatMap((u, ui) => l.requests.filter(r => r.user === u.id).slice(0, 4).map((r, j): RequestSprite => {
    const drop = seg(t, t0 + ui * .06 + j * .07, t0 + .25 + ui * .06 + j * .07);
    return { n: n++, model: modelForTier(r.tier).id, safety: 'clean', x: u.x + .5, y: u.y + .5, scale: .59 * Math.min(1, drop * 1.5), lift: 9 + j * 11 + (1 - easeOut(drop)) * 50 };
  }));
  s.motion = new Map(l.users.map((u, i) => [`${u.x},${u.y}`, { flash: .35 + .35 * Math.sin(t * 9 + i * 1.7) }]));
  return s;
}

// ── Motion blur: the camera's own speed, plus the swipes between shots ──
let camBlur: [number, number] = [0, 0];
/** How far a point the camera is watching moved on screen since the last frame, as a blur. */
function cameraBlur(f: Framed, now: [number, number, number], before: [number, number, number], zoomRate = 0) {
  const a = f.toPx(...now), b = f.toPx(...before);
  const r = Math.min(4, Math.abs(zoomRate) * 160);
  camBlur = [Math.min(10, Math.abs(a[0] - b[0]) * .08 + r), Math.min(10, Math.abs(a[1] - b[1]) * .08 + r)];
}

// ── Shots ──
type Shot = { a: number; b: number; root: HTMLElement; draw: (t: number) => void };
const shots: Shot[] = [];
function shot(a: number, b: number, cls: string, html: string, draw: (t: number, root: HTMLElement) => void) {
  const root = el('section', `shot ${cls}`, html);
  shots.push({ a, b, root, draw: t => draw(t, root) });
}
/** Backdrops whose SMIL animation the trailer clock drives. */
const smil: SVGSVGElement[] = [];
const backdrop = (parent: HTMLElement, opacity: number) => {
  const d = el('div', 'layer', titleBackdrop(), parent);
  d.style.opacity = String(opacity);
  const svg = q<SVGSVGElement>(d, 'svg');
  svg.classList.add('fill-svg');
  smil.push(svg);
  parent.prepend(d);
};

// ── Timeline ──
const T = {
  chat: 2.0, hero: 3.9, block: 13.8, outage: 15.5, collision: 17.2, trade: 18.9,
  levels: 22.5, routed: 27.0, end: 30.2,
} as const;

// A · 0–2 · "Every chat message" / "is a request."
shot(0, T.chat, '', `
  <h1 class="headline h1" style="left:0;right:0;top:400px;text-align:center;font-size:150px">${words('Every chat message')}</h1>
  <h1 class="headline h2" style="left:0;right:0;top:400px;text-align:center;font-size:150px">${words('is a *request.*')}</h1>`, (t, root) => {
  if (!root.dataset.bd) { root.dataset.bd = '1'; backdrop(root, .45); }
  const h1 = q(root, '.h1'), h2 = q(root, '.h2');
  popWords(h1, t, .08, .08, .92);
  h1.style.transform = `translateY(${-easeOut(seg(t, .92, 1.15)) * 120}px)`;
  popWords(h2, t, 1.0, .09);
  h2.style.transform = `scale(${1 + seg(t, 1.1, 2.0) * .05})`;
});

// B · 2–4.6 · Ada's chat message, read and judged, folds into her desk as a request cube.
const hero = playOf(HERO, HERO_BUILD);
/** Trailer seconds to hero ticks: the run only plays through the action moments, and skips between them. */
const HERO_TICKS = [
  [4.3, -.3], [4.9, .3], [5.3, .6], [7.4, 4.3], // spawn, then the links fall in as the request runs
  [9.0, 7.0], [9.12, 7.4], [10.0, 9.0], // the Mask, then the junction
  [10.12, 10.3], [11.5, 14.3], [13.8, 15.5], // Slopus, then the trace
] as const;
const heroTick = (t: number) => keyed(HERO_TICKS, t);
type HeroPose = { yaw: number; pitch: number; zoom: number; fx: number; fy: number; dx: number };
const HERO_CAM: [number, HeroPose][] = [
  [3.9, { yaw: 40, pitch: 38, zoom: 3.0, fx: .5, fy: 2.5, dx: -480 }],
  [4.95, { yaw: 42, pitch: 38, zoom: 2.8, fx: .5, fy: 2.5, dx: -200 }],
  [5.35, { yaw: YAW, pitch: 42, zoom: 1.18, fx: 4.5, fy: 2.5, dx: 0 }], // whip out to the whole board
  [7.25, { yaw: YAW + 2, pitch: 42, zoom: 1.28, fx: 4.5, fy: 2.5, dx: 0 }],
  [7.55, { yaw: YAW, pitch: 34, zoom: 2.9, fx: 4.5, fy: 3.5, dx: 0 }], // the Mask
  [8.95, { yaw: YAW + 2, pitch: 34, zoom: 3.15, fx: 4.6, fy: 3.5, dx: 0 }],
  [9.2, { yaw: YAW, pitch: 36, zoom: 3.0, fx: 6.5, fy: 3.2, dx: 0 }], // the junction
  [9.95, { yaw: YAW + 2, pitch: 36, zoom: 3.2, fx: 6.5, fy: 3.1, dx: 0 }],
  [10.2, { yaw: YAW, pitch: 40, zoom: 2.6, fx: 8.5, fy: 2.5, dx: 0 }], // Slopus
  [11.45, { yaw: YAW + 2, pitch: 40, zoom: 2.85, fx: 8.5, fy: 2.5, dx: 0 }],
  [11.9, { yaw: YAW + 4, pitch: 42, zoom: 1.4, fx: 4.5, fy: 2.5, dx: -360 }], // pull back for the trace
  [13.8, { yaw: YAW + 6, pitch: 43, zoom: 1.5, fx: 4.5, fy: 2.5, dx: -380 }],
];
const heroView = (t: number): View & { f: [number, number, number] } => {
  const c = posed(HERO_CAM, t), f: [number, number, number] = [c.fx, c.fy, 12];
  return { yaw: c.yaw, pitch: c.pitch, zoom: c.zoom, focus: f, pull: 1, dx: c.dx, f };
};

// The links fall in along the route, each one landing just before the request reaches it.
const firstVisit = new Map<string, number>();
for (const vs of hero.visits) for (const v of vs) { const k = `${v.x},${v.y}`; firstVisit.set(k, Math.min(firstVisit.get(k) ?? Infinity, v.a)); }
const tickTime = (tick: number) => { for (let t = 4.3; t < T.block; t += .01) if (heroTick(t) >= tick) return t; return T.block; };
const DROPS = HERO_BUILD.pieces
  .map(p => ({ p, arrive: tickTime((firstVisit.get(`${p.x},${p.y}`) ?? 30) - .55) }))
  .sort((a, b) => a.arrive - b.arrive)
  .map((d, i) => ({ ...d, land: Math.min(5.3 + i * .14, d.arrive - .1) }));
const FALL = .42;
const heroFull = levelScene(HERO, HERO_BUILD);

function heroFrame(t: number): Framed & { cube: RequestSprite | undefined; tick: number } {
  const tick = heroTick(t), landed = DROPS.filter(d => t >= d.land), falling = DROPS.filter(d => t >= d.land - FALL && t < d.land);
  const build: Build = { pieces: landed.map(d => d.p) };
  const s = runScene(HERO, tick, build, hero), cube = s.requests[0];
  // A piece in the air falls in from above the frame; one that just landed sends out a ring.
  const after = (upp: number, cam: Camera) => {
    let o = '';
    for (const d of falling) {
      const k = seg(t, d.land - FALL, d.land), drop = (1 - k * k) * 900 * upp;
      o += `<g transform="translate(0 ${(-drop).toFixed(1)})" opacity="${Math.min(1, k * 3).toFixed(2)}">${drawTile(heroFull, cam, d.p.x, d.p.y)}</g>`;
    }
    const pr = projection(cam, HERO.grid.w, HERO.grid.h);
    for (const d of landed) {
      const k = seg(t, d.land, d.land + .3);
      if (k >= 1) continue;
      const rr = .35 + k * .5, pts: string[] = [];
      for (let i = 0; i < 28; i++) { const an = i / 28 * Math.PI * 2, p = pr.P(d.p.x + .5 + Math.cos(an) * rr, d.p.y + .5 + Math.sin(an) * rr, 5); pts.push(`${p[0].toFixed(1)},${p[1].toFixed(1)}`); }
      o += `<polygon points="${pts.join(' ')}" fill="none" stroke="#18181b" stroke-width="${(2.5 * (1 - k)).toFixed(2)}" opacity="${(1 - k).toFixed(2)}"/>`;
    }
    return o;
  };
  const v = heroView(t);
  return { ...frame(s, v, W, H, (g: Pen) => overlayAt(g, hero, HERO, tick), after), cube, tick };
}

const piiHtml = (text: string) => text.replace(HERO_EMAIL, `<span class="pii">${HERO_EMAIL}</span>`);
shot(T.chat, 4.6, 'over', `
  <div class="chat-label">incoming request</div>
  <div class="chat">
    <div class="chat-head"><span class="avatar">A</span><span class="chat-name">Ada</span><span class="chat-n">#1</span>
      <span class="chip tier">${chipLogo('slopus')}Slopus</span><span class="chip chip-pii">🔒 PII</span></div>
    <div class="chat-text"></div>
    <div class="chat-cover"></div>
  </div>
  <div class="caption pos-bl"><div class="kicker">read the input</div><div class="line">Judge its <span class="mark">tier</span>.</div></div>`, (t, root) => {
  const chat = q(root, '.chat'), text = q(root, '.chat-text'), cover = q(root, '.chat-cover');
  const n = Math.round(HERO_INPUT.length * easeOut(seg(t, 2.15, 3.05)));
  const typed = HERO_INPUT.slice(0, n), lit = seg(t, 3.1, 3.3);
  text.innerHTML = (n >= HERO_INPUT.length ? piiHtml(typed) : typed) + (t < 3.1 ? '<span class="caret"></span>' : '');
  const pii = q<HTMLElement>(text, '.pii');
  if (pii) css(pii, { background: `rgba(249,168,212,${(.75 * lit).toFixed(2)})`, color: lit > .5 ? '#9d174d' : 'inherit' });
  const [tier, piiChip] = qa(root, '.chat-head .chip');
  popChip(piiChip!, t, 3.2);
  popChip(tier!, t, 3.35);
  card(q(root, '.caption'), t, 3.3, 3.9, 'l');
  rise(q(root, '.chat-label'), t, 2.05, 3.9, 20);
  // The card flies into Ada's desk and becomes the request.
  const m = smooth(seg(t, 3.9, 4.5)), f = heroFrame(t).toPx(.5, 2.5, 12);
  const intro = backOut(seg(t, T.chat, T.chat + .35));
  const x = lerp(0, f[0] - W / 2, m), y = lerp(0, f[1] - H / 2, m);
  css(chat, { transform: `translate(-50%,-50%) translate(${x}px, ${y + (1 - intro) * 120}px) scale(${lerp(1, .035, m)}) rotate(${m * 18}deg)`, opacity: Math.min(1, intro * 2) * (1 - seg(t, 4.45, 4.58)), 'border-radius': `${lerp(26, 140, m)}px` });
  cover.style.opacity = String(seg(t, 3.95, 4.35));
  root.style.background = `rgba(246,246,243,${(1 - seg(t, 3.9, 4.25)).toFixed(2)})`;
});

// C · 3.9–16 · How to play, on the hero board, then its trace.
const trace = buildTraces(hero.final)[0]!;
const EVAL_NAME = { quality: 'Quality', 'right-sized': 'Right-sized', 'latency-target': 'Latency target' } as const;
const masked = maskPii(HERO_INPUT, HERO.requests[0]!.pii).replace('[REDACTED:EMAIL]', '<span class="redacted">[REDACTED:EMAIL]</span>');
const gen = trace.observations.find(o => o.type === 'GENERATION')!, guard = trace.observations.find(o => o.type === 'GUARDRAIL')!;
const PIECE_ICON: Record<string, string> = {
  straight: '<svg viewBox="0 0 40 40" width="40" height="40"><rect x="4" y="4" width="32" height="32" rx="6" fill="#fff" stroke="#a8a8a2"/><path d="M4 20H36" stroke="#222220" stroke-width="5"/></svg>',
  curve: '<svg viewBox="0 0 40 40" width="40" height="40"><rect x="4" y="4" width="32" height="32" rx="6" fill="#fff" stroke="#a8a8a2"/><path d="M4 20Q20 20 20 36" fill="none" stroke="#222220" stroke-width="5"/></svg>',
  junction: '<svg viewBox="0 0 40 40" width="40" height="40"><rect x="4" y="4" width="32" height="32" rx="6" fill="#fff" stroke="#a8a8a2"/><path d="M4 20H20M20 20V4M20 20V36" fill="none" stroke="#222220" stroke-width="5"/><circle cx="20" cy="20" r="5" fill="#fbff81" stroke="#222220" stroke-width="2"/></svg>',
};
shot(T.hero, T.block, '', `
  <div class="layer boardhost"></div>
  <svg class="leader" width="${W}" height="${H}"><path d="" fill="none" stroke="#db2777" stroke-width="3" stroke-dasharray="6 6"/><circle r="7" fill="#db2777"/></svg>
  <div class="callout sticker-call"><span class="chip chip-pii">Pink sticker: masked</span></div>
  <div class="panel inspector"><h3>input · request #1</h3><p class="in"></p></div>
  <div class="panel pieces"><span class="ph">Pieces</span>${(['straight', 'curve', 'junction'] as const).map(k => `<span class="pc" data-shape="${k}">${PIECE_ICON[k]}<b class="mono">×${HERO.pieces[k]}</b><small>${k}</small></span>`).join('')}</div>
  <div class="panel trace">
    <div class="trace-top"><span class="tile t-trace">T</span><span class="name">${trace.input}</span><span class="status">answered</span></div>
    <div class="rows">
      <div class="row"><span class="tile t-trace">T</span><span class="nm">Ada</span><span class="meta"><span>t${trace.start}–t${trace.end}</span><span>$${trace.cost}</span></span></div>
      <div class="row indent"><span class="tile t-guard">G</span><span class="nm">${guard.name}</span><span class="meta"><span class="badge-warn">${guard.statusMessage}</span><span>t${guard.start}–t${guard.end}</span></span></div>
      <div class="row indent"><span class="tile t-gen">AI</span><span class="nm">${gen.name}</span><span class="meta"><span>${chipLogo('slopus')}</span><span>t${gen.start}–t${gen.end}</span><span>$${gen.cost}</span></span></div>
    </div>
    <div class="evals">${trace.scores.map(s => `<span class="chip ${s.value ? 'chip-pass' : 'chip-attack'}">${s.value ? '✓' : '✕'} ${EVAL_NAME[s.name]} <span class="mono">${s.value}</span></span>`).join('')}</div>
    <div class="trace-foot">${logoSvg}<span>Every request becomes a trace</span></div>
  </div>
  <div class="caption pos-tr c0"><div class="kicker">how to play</div><div class="line">Lay the links.</div><div class="sub">Requests run along them as they land.</div></div>
  <div class="caption pos-bl c1"><div class="kicker">guardrail · Mask</div><div class="line">Mask the <span class="pinkt">personal data</span>.</div></div>
  <div class="caption pos-tr c2"><div class="kicker">junction</div><div class="line">Switch the route.</div><div class="sub">Each request that passes flips its branch.</div></div>
  <div class="caption pos-tl c3"><div class="kicker">large tier</div><div class="line">Send it to <span class="coral">Slopus</span>.</div></div>
  <div class="caption pos-bl c4"><div class="kicker">observability</div><div class="line">Every request becomes a <span class="mark">trace</span>.</div></div>`, (t, root) => {
  const f = heroFrame(t);
  const host = q(root, '.boardhost');
  host.innerHTML = f.svg;
  host.style.opacity = String(seg(t, T.hero, T.hero + .4));
  const v0 = heroView(t), v1 = heroView(t - 1 / FPS);
  cameraBlur(f, v0.f, v1.f, Math.log(v0.zoom / v1.zoom));
  card(q(root, '.c0'), t, 5.35, 7.3, 'r');
  card(q(root, '.c1'), t, 7.55, 8.95, 'l');
  card(q(root, '.c2'), t, 9.15, 9.95, 'r');
  card(q(root, '.c3'), t, 10.15, 11.45, 'l');
  card(q(root, '.c4'), t, 11.9, Infinity, 'l');
  // The piece list counts down as each piece falls.
  rise(q(root, '.pieces'), t, 5.3, 7.3, 40);
  for (const pc of qa(root, '.pc')) {
    const shape = pc.dataset.shape as 'straight' | 'curve' | 'junction';
    q(pc, 'b').textContent = `×${HERO.pieces[shape] - DROPS.filter(d => pieceShape(d.p) === shape && t >= d.land - FALL).length}`;
  }
  // The inspector shows the input before and after the Mask.
  const insp = q(root, '.panel.inspector'), inP = q(root, '.in');
  rise(insp, t, 7.6, 8.95, 30);
  const html = f.tick >= 5.6 ? masked : HERO_INPUT.replace(HERO_EMAIL, `<span class="pii" style="background:rgba(249,168,212,.75);color:#9d174d">${HERO_EMAIL}</span>`);
  if (inP.innerHTML !== html) inP.innerHTML = html;
  const r = q<HTMLElement>(inP, '.redacted');
  if (r) { r.style.display = 'inline-block'; r.style.transform = `scale(${backOut(seg(f.tick, 5.6, 6.0)) || .01})`; }
  // The sticker callout: a dashed leader from the masked cube up to a pink chip.
  const call = q(root, '.sticker-call'), leader = q<SVGSVGElement>(root, '.leader');
  const showCall = f.cube?.masked ? seg(t, 8.35, 8.55) * (1 - seg(t, 8.85, 8.98)) : 0;
  if (f.cube && showCall > 0) {
    const [cx, cy] = f.toPx(f.cube.x, f.cube.y, 20), lx = cx + 150, ly = cy - 190;
    css(call, { opacity: showCall, transform: `translate(${lx}px, ${ly - 30}px) scale(${backOut(seg(t, 8.35, 8.6)) || .01})` });
    q<SVGPathElement>(leader, 'path').setAttribute('d', `M${cx},${cy} L${lx},${ly}`);
    const dot = q<SVGCircleElement>(leader, 'circle'); dot.setAttribute('cx', String(cx)); dot.setAttribute('cy', String(cy));
    leader.style.opacity = String(showCall);
  } else { call.style.opacity = '0'; leader.style.opacity = '0'; }
  // The trace slides in from the right, rows and evals one by one.
  const tr = q(root, '.panel.trace'), k = easeOut(seg(t, 11.75, 12.2));
  css(tr, { opacity: k, transform: `translateX(${(1 - k) * 220}px)` });
  qa(root, '.row').forEach((row, i) => rise(row, t, 12.1 + i * .16, Infinity, 20));
  qa(root, '.evals .chip').forEach((c, i) => popChip(c, t, 12.65 + i * .18));
});

// D · 16–21.4 · The decisions, as close-ups on one moment each, in the board's one orientation.
// The camera keeps the same slow push-in across the cuts, so the motion carries from shot to shot.
type Moment = { at: number; level: number; build: () => Build; line: string; sub: string; focus: [number, number]; dy: number; from: number; rate: number; ring?: [number, number] };
const pressure = (l: Level, name: string): Build => l.pressure!.find(p => p.name === name)!.build;
const MOMENTS: Moment[] = [
  { at: T.block, level: 7, build: () => solution(byId(7)), line: 'Block the attacks.', sub: '<span class="chip chip-attack">⚠ Attack</span> ends in the Block', focus: [6.3, .8], dy: 110, from: 7.0, rate: 2.2 },
  { at: T.outage, level: 8, build: () => solution(byId(8)), line: 'Sock is down. Now what?', sub: '<span class="chip chip-outage">Outage</span> a virtual model falls back to Slopus', focus: [8.4, 1.8], dy: 210, from: 12.0, rate: 2.2 },
  { at: T.collision, level: 5, build: () => pressure(byId(5), 'shortest lanes'), line: 'Mind the merge.', sub: 'Two requests on one tile fail the run', focus: [4.5, 3.4], dy: 110, from: 3.6, rate: 2.4, ring: [4, 3] },
];
const PUSH = (t: number) => lerp(2.25, 2.6, seg(t, T.block, T.trade));
for (const mo of MOMENTS) {
  const end = mo.at + 1.7, l = byId(mo.level);
  shot(mo.at, end, '', `<div class="layer boardhost"></div><div class="layer scrim"></div>
    <div class="callout fail-call"><span class="chip chip-attack">✕ ${FAILURE_TITLE.collision}</span></div>
    <div class="feature-title"><div class="line">${words(mo.line)}</div><div class="sub">${mo.sub}</div></div>`, (t, root) => {
    const b = mo.build(), p = playOf(l, b), now = Math.min(mo.from + (t - mo.at) * mo.rate, p.end + 2);
    const s = runScene(l, now, b, p);
    const failed = mo.ring && now >= p.end;
    if (failed) s.marks = [{ x: mo.ring![0], y: mo.ring![1], colour: '#DC2626' }];
    const f = frame(s, { yaw: YAW, pitch: PITCH, zoom: PUSH(t), focus: [mo.focus[0], mo.focus[1], 10], dy: mo.dy }, W, H, (g: Pen) => overlayAt(g, p, l, now));
    q(root, '.boardhost').innerHTML = f.svg;
    popWords(q(root, '.feature-title .line'), t, mo.at + .12, .06);
    rise(q(root, '.feature-title .sub'), t, mo.at + .35);
    const call = q(root, '.fail-call');
    if (failed) {
      const [x, y] = f.toPx(mo.ring![0] + .5, mo.ring![1] + .5, 40), k = seg(now, p.end, p.end + .4);
      css(call, { opacity: Math.min(1, k * 3), transform: `translate(${x - 90}px, ${y - 60}px) scale(${backOut(k) || .01})` });
    } else call.style.opacity = '0';
  });
}

// Cheaper, or faster? The same made-up board twice: merge Ben in behind Ana and both land on Tuna,
// or give him his own lane to Sock. Each earns one star, never both.
const SIDES = [
  { name: 'Cheaper', build: CHEAPER, star: 'cost' as const },
  { name: 'Faster', build: FASTER, star: 'latency' as const },
].map(sd => { const p = playOf(TRADE, sd.build, sd.name); return { ...sd, p, sc: score(p.final) }; });
shot(T.trade, T.levels, '', `
  ${SIDES.map((sd, i) => `<div class="half" style="left:${i * 960}px"><div class="boardhost"></div>
    <div class="half-label"><div class="big">${sd.name}</div>
      <div class="metrics"><span class="chip mono cost">$0</span><span class="chip mono lat">t0</span></div>
      <div class="earn"><span class="chip ${sd.star === 'cost' ? 'chip-pass' : ''}">${sd.star === 'cost' ? '★' : '☆'} Cost</span><span class="chip ${sd.star === 'latency' ? 'chip-pass' : ''}">${sd.star === 'latency' ? '★' : '☆'} Latency</span></div></div></div>`).join('')}
  <div class="divider"></div>
  <div class="feature-title center"><div class="line">${words('Cheaper, or faster? *You* pick.')}</div></div>`, (t, root) => {
  const now = Math.max(0, (t - T.trade - .3) * 3.1), u = seg(t, T.trade, T.levels);
  qa(root, '.half').forEach((half, i) => {
    const sd = SIDES[i]!;
    const s = runScene(TRADE, now, sd.build, sd.p);
    q(half, '.boardhost').innerHTML = frame(s, { yaw: YAW, pitch: PITCH + 4, zoom: lerp(1.0, 1.08, u) }, 960, 700, (g: Pen) => overlayAt(g, sd.p, TRADE, now)).svg;
    const spend = sd.p.events.reduce((sum, e) => sum + (e.kind === 'charged' && e.t <= now ? e.cost : 0), 0);
    q(half, '.cost').textContent = `$${spend}`;
    q(half, '.lat').textContent = `t${Math.min(sd.sc.latency, Math.floor(now))}`;
    rise(q(half, '.half-label .big'), t, T.trade + .2 + i * .1, Infinity, 30);
    rise(q(half, '.metrics'), t, T.trade + .3 + i * .1, Infinity, 20);
    const done = T.trade + .3 + sd.sc.latency / 3.1;
    qa(half, '.earn .chip').forEach((c, j) => popChip(c, t, done + j * .1));
  });
  q(root, '.divider').style.transform = `scaleY(${easeOut(seg(t, T.trade + .1, T.trade + .45))})`;
  popWords(q(root, '.feature-title .line'), t, T.trade + .15, .08);
});

// E · 22.5–27 · Ten levels on one screen, cleared in a wave of stars; at 25 the five bonus levels open.
const LOCK = `<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2" fill="#fff" stroke="none"/><path class="shackle" d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
const STARS_AT = T.levels + 1.0, STAR_GAP = .035;
/** The moment the campaign's `k`th star (0-based) lights. */
const starAt = (k: number) => STARS_AT + k * STAR_GAP;
const OPEN_AT = starAt(24);
shot(T.levels, T.routed, '', `<div class="lv-wrap">
  <div class="lv-head">${words('10 levels. Route them *all.*')}</div>
  <div class="lv-grid">${CAMPAIGN.map(l => `<div class="lv"><span class="lv-n mono">${String(l.id).padStart(2, '0')}</span><span class="lv-name">${l.name}</span><span class="lv-stars">${'<i>★</i>'.repeat(3)}</span></div>`).join('')}</div>
  <div class="lv-bonus-head"><span>+5 bonus levels for proven routers</span><span class="chip mono lv-count">★ 0 / 25</span></div>
  <div class="lv-bonus">${BONUS.map(l => `<div class="lv"><span class="lv-n mono">${l.id}</span><span class="lv-name">${l.name}</span><div class="lv-cover">${LOCK}<span>Opens at 25 ★</span></div></div>`).join('')}</div>
</div>`, (t, root) => {
  q(root, '.lv-wrap').style.transform = `scale(${lerp(1, 1.035, smooth(seg(t, T.levels, T.routed)))})`;
  popWords(q(root, '.lv-head'), t, T.levels + .12, .07);
  qa(root, '.lv-grid .lv').forEach((c, i) => rise(c, t, T.levels + .25 + i * .04, Infinity, 30));
  qa(root, '.lv-grid .lv-stars i').forEach((s, k) => {
    const e = seg(t, starAt(k), starAt(k) + .16);
    s.classList.toggle('on', e > 0);
    s.style.transform = `scale(${e > 0 ? 1 + .6 * Math.sin(e * Math.PI) : 1})`;
  });
  const lit = Array.from({ length: 30 }, (_, k) => t >= starAt(k)).filter(Boolean).length;
  q(root, '.lv-count').textContent = lit >= 25 ? `★ ${lit} · open` : `★ ${lit} / 25`;
  q(root, '.lv-count').classList.toggle('chip-pass', lit >= 25);
  rise(q(root, '.lv-bonus-head'), t, T.levels + .7, Infinity, 24);
  qa(root, '.lv-bonus .lv').forEach((c, i) => {
    rise(c, t, T.levels + .8 + i * .05, Infinity, 30);
    const k = seg(t, OPEN_AT + i * .07, OPEN_AT + i * .07 + .3), cover = q(c, '.lv-cover');
    css(cover, { opacity: 1 - k, transform: `scale(${1 + k * .15})` });
    q<SVGPathElement>(cover, '.shackle').setAttribute('transform', `translate(0 ${-k * 3})`);
  });
});

// H · 27–30.2 · "There are requests waiting to be answered." Desks with their requests stacked up.
const QUEUE: Level = {
  ...HERO, grid: { w: 10, h: 6 },
  users: [
    { id: 'a', name: 'Ada', x: 0, y: 1, facing: 'E' }, { id: 'b', name: 'Bo', x: 0, y: 4, facing: 'E' },
    { id: 'c', name: 'Cy', x: 3, y: 0, facing: 'S' }, { id: 'd', name: 'Dee', x: 6, y: 5, facing: 'N' },
  ],
  models: [{ model: 'slopus', x: 9, y: 1 }, { model: 'sock', x: 9, y: 3 }, { model: 'tuna', x: 9, y: 5 }],
  guardrails: [{ kind: 'mask', x: 5, y: 2 }, { kind: 'block', x: 7, y: 0 }],
  // Stacks of mixed tiers on each desk: three or four requests apiece.
  requests: ([['a', 'large'], ['a', 'small'], ['a', 'medium'], ['a', 'small'], ['b', 'medium'], ['b', 'medium'], ['b', 'small'],
    ['c', 'small'], ['c', 'large'], ['c', 'medium'], ['c', 'small'], ['d', 'small'], ['d', 'medium'], ['d', 'large']] as const)
    .map(([user, tier]) => ({ ...HERO.requests[0]!, user, tier })),
} as unknown as Level;
shot(T.routed, T.end, '', `<div class="layer boardhost"></div>
  <div class="layer" style="background:radial-gradient(ellipse at center, rgba(246,246,243,.9) 0, rgba(246,246,243,.7) 26%, rgba(246,246,243,0) 52%)"></div>
  <h1 class="headline l1" style="left:0;right:0;top:360px;text-align:center;font-size:112px">${words('There are requests')}</h1>
  <h1 class="headline l2" style="left:0;right:0;top:500px;text-align:center;font-size:112px">${words('waiting to be *answered.*')}</h1>`, (t, root) => {
  const u = seg(t, T.routed, T.end);
  q(root, '.boardhost').innerHTML = frame(waitingScene(QUEUE, t, T.routed + .1), { yaw: YAW, pitch: PITCH + 4, zoom: lerp(1.0, 1.15, smooth(u)) }).svg;
  popWords(q(root, '.l1'), t, T.routed + .15, .08);
  popWords(q(root, '.l2'), t, T.routed + .6, .08);
});

// I · 30.2–34.6 · "Get started on Tracebound now."
shot(T.end, DURATION + .01, '', `
  <div class="end-brand">${logoSvg}</div>
  <h1 class="headline title" style="left:0;right:0;top:350px;text-align:center;font-size:150px">Tracebound</h1>
  <div class="end-sub">A Langfuse AI Gateway puzzle</div>
  <div class="cta">${words('Get started on *Tracebound* now.')}</div>`, (t, root) => {
  if (!root.dataset.bd) { root.dataset.bd = '1'; backdrop(root, .9); }
  rise(q(root, '.end-brand'), t, T.end + .15, Infinity, 30);
  const title = q(root, '.title'), k = seg(t, T.end + .25, T.end + .7);
  css(title, { opacity: Math.min(1, k * 2), transform: `scale(${lerp(1.25, 1, easeOut(k))})`, 'letter-spacing': `${lerp(-.01, -.045, easeOut(k))}em` });
  rise(q(root, '.end-sub'), t, T.end + .55, Infinity, 20);
  const cta = q(root, '.cta'), c = seg(t, T.end + .9, T.end + 1.3);
  css(cta, { opacity: Math.min(1, c * 2), transform: `translateX(-50%) translateY(${(1 - backOut(c)) * 50}px)` });
  popWords(cta, t, T.end + 1.05, .09);
});

// ── Swipes: every cut is the same right-to-left whip, eased into and out of, blurred with its speed ──
const SWIPES = [T.chat, T.block, T.outage, T.collision, T.trade, T.levels, T.routed, T.end];
const SWIPE = .16, SWIPE_PX = 520;
function swipeAt(t: number): { x: number; blur: number } {
  for (const c of SWIPES) {
    if (t >= c - SWIPE && t < c) { const k = (t - (c - SWIPE)) / SWIPE; return { x: -SWIPE_PX * easeIn(k), blur: 22 * k * k }; }
    if (t >= c && t < c + SWIPE) { const k = (t - c) / SWIPE; return { x: SWIPE_PX * (1 - easeOut(k)), blur: 22 * (1 - k) * (1 - k) }; }
  }
  return { x: 0, blur: 0 };
}

/** Draws the trailer at `t` seconds. */
export function render(t: number): void {
  camBlur = [0, 0];
  for (const s of shots) {
    const on = t >= s.a && t < s.b;
    s.root.style.display = on ? 'block' : 'none';
    if (on) s.draw(t);
  }
  for (const svg of smil) { svg.pauseAnimations(); svg.setCurrentTime(t); }
  const sw = swipeAt(t), bx = Math.min(36, sw.blur + camBlur[0]), by = Math.min(36, camBlur[1]);
  reel.style.transform = sw.x ? `translateX(${sw.x.toFixed(1)}px)` : '';
  blurNode.setAttribute('stdDeviation', `${bx.toFixed(2)} ${by.toFixed(2)}`);
  reel.style.filter = bx + by > .4 ? 'url(#mb)' : '';
}

// ── Player ──
const params = new URLSearchParams(location.search);
const capture = params.has('capture');
declare global { interface Window { trailer: { duration: number; fps: number; ready: Promise<unknown>; seek: (t: number) => void } } }
const ready = document.fonts.ready;
window.trailer = { duration: DURATION, fps: FPS, ready, seek: render };

function fit() { document.documentElement.style.setProperty('--fit', String(Math.min(innerWidth / W, innerHeight / H))); }
if (capture) {
  document.body.classList.add('capture');
  render(Number(params.get('t') ?? 0));
} else {
  fit();
  addEventListener('resize', fit);
  const bar = el('div', '', `<button type="button" class="pp">Pause</button><input type="range" min="0" max="${DURATION}" step="0.01" value="0"><span class="time">0.0s</span>`, document.body);
  bar.id = 'controls';
  const pp = q<HTMLButtonElement>(bar, '.pp'), range = q<HTMLInputElement>(bar, 'input'), time = q(bar, '.time');
  let playing = true, at = Number(params.get('t') ?? 0), last = performance.now();
  const toggle = () => { playing = !playing; pp.textContent = playing ? 'Pause' : 'Play'; last = performance.now(); if (playing && at >= DURATION) at = 0; };
  pp.addEventListener('click', toggle);
  stage.addEventListener('click', toggle);
  addEventListener('keydown', e => {
    if (e.key === ' ') { e.preventDefault(); toggle(); }
    if (e.key === 'ArrowLeft') at = Math.max(0, at - 1);
    if (e.key === 'ArrowRight') at = Math.min(DURATION, at + 1);
  });
  range.addEventListener('input', () => { at = Number(range.value); });
  const loop = (now: number) => {
    if (playing) { at += (now - last) / 1000; if (at >= DURATION) { at = DURATION; playing = false; pp.textContent = 'Replay'; } }
    last = now;
    render(Math.min(at, DURATION - .001));
    range.value = String(at);
    time.textContent = `${at.toFixed(1)}s`;
    requestAnimationFrame(loop);
  };
  void ready.then(() => requestAnimationFrame(loop));
}
