// A run played back over time: every tick's state, when the outcome lands, what happens at each
// tick, and where each request is between ticks. Pure, like the rest of the sim; the game's run
// view draws the board, chats and traces from it.
import type { Build, Level, ModelId } from './level.gen.ts';
import type { FailureKind } from './messages.ts';
import { MODELS } from './models.ts';
import { createRun, step, type RunState } from './sim.ts';

/**
 * Something that happens on the board at tick `t`, with the tile it happens on. Each has an
 * effect on the board and in the chat (spec: Board, art and motion → Motion).
 */
export type PlaybackEvent =
  | { t: number; kind: 'sent'; request: number; x: number; y: number }
  /** A request entered the Mask; `masked` lists the PII labels it masked (empty: nothing to mask). */
  | { t: number; kind: 'masked'; request: number; x: number; y: number; masked: string[] }
  | { t: number; kind: 'blocked'; request: number; x: number; y: number }
  /** A request reached a model, which charged the key and started generating. */
  | { t: number; kind: 'charged'; request: number; x: number; y: number; model: ModelId; cost: number }
  /** The model finished generating: the answer lands. */
  | { t: number; kind: 'answered'; request: number; x: number; y: number; model: ModelId; overProvisioned: boolean }
  /** A request entered a junction by its stem, which now points at `branch`. */
  | { t: number; kind: 'junction'; x: number; y: number; branch: 0 | 1 }
  /** The run failed; `request` is the culprit, or null for a timeout with nothing in flight. */
  | { t: number; kind: 'failed'; request: number | null; failure: FailureKind };

export interface Playback {
  /** `states[t]` is the run after tick `t`; the last one is `final`. */
  states: RunState[];
  final: RunState;
  /** The tick the outcome lands: the failing tick, or for a win the tick the last answer is generated (the score's latency). */
  end: number;
  /** Everything that happens, in tick order. */
  events: PlaybackEvent[];
  /** Each request's stays on tiles, by request id. Read positions with `requestAt`. */
  visits: Visit[][];
}

const ORDER: Record<PlaybackEvent['kind'], number> = { answered: 0, masked: 1, blocked: 2, charged: 3, junction: 4, sent: 5, failed: 6 };

export function playback(level: Level, build: Build): Playback {
  const states = [createRun(level, build)];
  while (states[states.length - 1]!.status === 'running') states.push(step(states[states.length - 1]!));
  const final = states[states.length - 1]!;
  const events: PlaybackEvent[] = [];
  const at = (id: number, t: number) => { const r = states[Math.min(t, final.tick)]!.requests[id]!; return { x: r.x, y: r.y }; };
  for (const r of final.requests) {
    const request = r.id;
    for (const e of r.events) {
      const { t } = e;
      if (e.kind === 'sent') events.push({ t, kind: 'sent', request, ...at(request, t) });
      else if (e.kind === 'redacted') events.push({ t, kind: 'masked', request, ...at(request, t), masked: e.masked });
      else if (e.kind === 'blocked') events.push({ t, kind: 'blocked', request, ...at(request, t) });
      else if (e.kind === 'generation') {
        const pos = at(request, t);
        events.push({ t, kind: 'charged', request, ...pos, model: e.model, cost: e.cost });
        if (r.status === 'answered') {
          events.push({ t: t + MODELS[e.model].genTicks, kind: 'answered', request, ...pos, model: e.model, overProvisioned: r.overProvisioned });
        }
      }
    }
  }
  for (let t = 1; t < states.length; t++) {
    for (const [key, c] of states[t]!.cells) {
      const before = states[t - 1]!.cells.get(key);
      if (c.kind !== 'junction' || before?.kind !== 'junction' || before.branch === c.branch) continue;
      const [x, y] = key.split(',').map(Number) as [number, number];
      events.push({ t, kind: 'junction', x, y, branch: c.branch });
    }
  }
  if (final.failure) events.push({ t: final.tick, kind: 'failed', request: final.failure.request, failure: final.failure.kind });
  events.sort((a, b) => a.t - b.t || ORDER[a.kind] - ORDER[b.kind]
    || ('request' in a ? a.request ?? -1 : -1) - ('request' in b ? b.request ?? -1 : -1));
  return { states, final, end: final.score ? final.score.latency : final.tick, events, visits: final.requests.map(r => visitsOf(states, r.id)) };
}

// ── Where requests are between ticks ────────────────────────────────────────
type Dir = 0 | 1 | 2 | 3; // N E S W
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

/** One stay of a request on a tile, from tick `a` to tick `b` (later than `a` only in the Mask). */
export interface Visit {
  x: number;
  y: number;
  a: number;
  b: number;
  /** The side it came in by, or null on its user's tile. */
  from: Dir | null;
  /** The side it leaves by, or null where it ends (a model, the Block, its failure tile, or the run's end). */
  to: Dir | null;
  /** How the request's journey ends on this tile, for its last visit. */
  ends: 'answered' | 'blocked' | 'failed' | null;
}

function visitsOf(states: RunState[], id: number): Visit[] {
  const out: Visit[] = [];
  for (const s of states) {
    const r = s.requests[id]!;
    if (r.status === 'queued' || (r.status !== 'moving' && r.end !== s.tick)) continue;
    const last = out[out.length - 1];
    if (last && last.x === r.x && last.y === r.y) { last.b = s.tick; continue; }
    out.push({ x: r.x, y: r.y, a: s.tick, b: s.tick, from: null, to: null, ends: null });
  }
  for (let i = 1; i < out.length; i++) {
    const p = out[i - 1]!, v = out[i]!;
    const d = ([0, 1, 2, 3] as Dir[]).find(d => p.x + DX[d]! === v.x && p.y + DY[d]! === v.y) ?? null;
    p.to = d;
    v.from = d === null ? null : ((d + 2) % 4) as Dir;
  }
  const r = states[states.length - 1]!.requests[id]!;
  const last = out[out.length - 1];
  if (last && r.status !== 'moving') last.ends = r.status as Visit['ends'];
  return out;
}

const side = (x: number, y: number, d: Dir): [number, number] => [x + .5 + DX[d]! * .5, y + .5 + DY[d]! * .5];
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** A request's place on the board at time `tick` (fractional), in tile coordinates; null when it isn't on the board. */
export interface RequestPose {
  x: number;
  y: number;
  /** 0–1: grows out of its user's desk, shrinks into a model's plinth. */
  scale: number;
  /** Below 0 while it drops through the Block's grate. */
  lift: number;
  /** The request the run failed on. */
  failed: boolean;
}

/**
 * Where request `id` is at time `tick`. It sits on its tile's centre on each tick it occupies the
 * tile, and runs at a constant speed along the link between (half speed through the Mask, which
 * holds it a tick). A failed run freezes at its end.
 */
export function requestAt(p: Playback, id: number, tick: number): RequestPose | null {
  const visits = p.visits[id] ?? [];
  const t = p.final.status === 'failed' ? Math.min(tick, p.end) : tick;
  for (let i = 0; i < visits.length; i++) {
    const v = visits[i]!, first = i === 0, isLast = i === visits.length - 1;
    const tIn = first ? v.a : v.a - .5;
    if (t < tIn) return null;
    const C: [number, number] = [v.x + .5, v.y + .5];
    if (v.to === null) {
      // Comes in to the centre, then ends here.
      const E = v.from === null ? C : side(v.x, v.y, v.from);
      const u = clamp01((t - tIn) / Math.max(.5, v.a - tIn));
      const pose = { x: E[0] + (C[0] - E[0]) * u, y: E[1] + (C[1] - E[1]) * u, scale: first ? clamp01((t - v.a) / .4) : 1, lift: 0, failed: false };
      if (v.ends === 'failed' && t >= v.a) return { ...pose, failed: true };
      if (t <= v.a || v.ends === null || v.ends === 'failed') return pose;
      if (v.ends === 'answered') { const k = 1 - clamp01((t - v.a) / .45); return k > 0 ? { ...pose, scale: k } : null; }
      const d = clamp01((t - v.a) / .5);
      return d < 1 ? { ...pose, scale: 1 - .7 * d, lift: -5 * d } : null;
    }
    const tOut = v.b + .5;
    if (t > tOut && !isLast) continue;
    const X = side(v.x, v.y, v.to);
    if (v.from === null) {
      const u = clamp01((t - v.a) / .5);
      return { x: C[0] + (X[0] - C[0]) * u, y: C[1] + (X[1] - C[1]) * u, scale: clamp01((t - v.a) / .4), lift: 0, failed: false };
    }
    const E = side(v.x, v.y, v.from), u = clamp01((t - tIn) / (tOut - tIn)), k = 1 - u;
    return {
      x: k * k * E[0] + 2 * k * u * C[0] + u * u * X[0],
      y: k * k * E[1] + 2 * k * u * C[1] + u * u * X[1],
      scale: 1, lift: 0, failed: false,
    };
  }
  return null;
}
