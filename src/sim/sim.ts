// The reference sim: pure, deterministic, no DOM. The game and the level checks run this same code.
// Where this file and the docs disagree, this file wins and the docs are fixed.
import type { Build, Level, ModelId, Piece, Request, Side, VirtualModel } from './level.gen.ts';
import { MODELS, TIER_RANK, type ModelSpec } from './models.ts';
import { FAILURE_CATEGORY, MSG, type FailureCategory, type FailureKind } from './messages.ts';
import { DX, DY, opp, SIDE_DIR, tileKey, type Dir } from './geometry.ts';

// ── Geometry ────────────────────────────────────────────────────────────────
export { tileKey, type Dir } from './geometry.ts';
const STRAIGHTS = new Set(['NS', 'EW']);

/** The kind of link a piece counts against in the piece allowance. */
export function pieceShape(p: Piece): 'straight' | 'curve' | 'junction' {
  return p.kind === 'junction' ? 'junction' : STRAIGHTS.has(p.sides) ? 'straight' : 'curve';
}

// ── Board ───────────────────────────────────────────────────────────────────
export type Cell =
  | { kind: 'user'; id: string }
  | { kind: 'model'; model: ModelId }
  | { kind: 'virtual'; vm: VirtualModel }
  | { kind: 'mask' }
  | { kind: 'block' }
  | { kind: 'wall' }
  | { kind: 'link'; sides: [Dir, Dir]; locked: 'branch' | 'full' | null }
  | { kind: 'junction'; stem: Dir; branches: [Dir, Dir]; branch: 0 | 1; locked: 'branch' | 'full' | null };

function pieceCell(p: Piece, locked: 'branch' | 'full' | null): Cell {
  if (p.kind === 'link') {
    return { kind: 'link', sides: [SIDE_DIR[p.sides[0] as Side], SIDE_DIR[p.sides[1] as Side]], locked };
  }
  return {
    kind: 'junction', stem: SIDE_DIR[p.stem],
    branches: [SIDE_DIR[p.branches[0]], SIDE_DIR[p.branches[1]]],
    branch: p.branch as 0 | 1, locked,
  };
}

/** What a level places on its board. */
export type LevelLayout = Pick<Level, 'users' | 'models' | 'virtualModels' | 'guardrails' | 'walls' | 'locked'>;

/** Cells placed by the level: users, models, guardrails, walls, locked pieces. */
export function levelCells(level: LevelLayout): Map<string, Cell> {
  const cells = new Map<string, Cell>();
  for (const u of level.users) cells.set(tileKey(u.x, u.y), { kind: 'user', id: u.id });
  for (const m of level.models) cells.set(tileKey(m.x, m.y), { kind: 'model', model: m.model });
  for (const vm of level.virtualModels ?? []) cells.set(tileKey(vm.x, vm.y), { kind: 'virtual', vm });
  for (const g of level.guardrails ?? []) cells.set(tileKey(g.x, g.y), { kind: g.kind });
  for (const w of level.walls ?? []) cells.set(tileKey(w.x, w.y), { kind: 'wall' });
  for (const l of level.locked ?? []) cells.set(tileKey(l.piece.x, l.piece.y), pieceCell(l.piece, l.lock));
  return cells;
}

/** Problems that make a build illegal for a level. Empty when the build is legal. */
export function validateBuild(level: Level, build: Build): string[] {
  const errs: string[] = [];
  const cells = levelCells(level);
  const used = { straight: 0, curve: 0, junction: 0 };
  const seen = new Set<string>();
  for (const p of build.pieces) {
    const k = tileKey(p.x, p.y);
    if (p.x >= level.grid.w || p.y >= level.grid.h) errs.push(`piece at ${k} is off the grid`);
    if (cells.has(k)) errs.push(`piece at ${k} is on a tile the level already uses`);
    if (seen.has(k)) errs.push(`two pieces at ${k}`);
    seen.add(k);
    if (p.kind === 'junction') {
      const [a, b] = p.branches;
      if (a === b || a === p.stem || b === p.stem) errs.push(`junction at ${k} needs a stem and two different branches`);
    }
    used[pieceShape(p)]++;
  }
  for (const kind of ['straight', 'curve', 'junction'] as const) {
    if (used[kind] > level.pieces[kind]) errs.push(`uses ${used[kind]} ${kind} pieces, allowance is ${level.pieces[kind]}`);
  }
  for (const b of build.branches ?? []) {
    const c = cells.get(tileKey(b.x, b.y));
    if (!c || c.kind !== 'junction' || c.locked !== 'branch') errs.push(`branch set at ${tileKey(b.x, b.y)}, which is not a 🔒 junction`);
  }
  return errs;
}

function buildCells(level: Level, build: Build): Map<string, Cell> {
  const cells = levelCells(level);
  for (const p of build.pieces) {
    const k = tileKey(p.x, p.y);
    if (!cells.has(k)) cells.set(k, pieceCell(p, null));
  }
  for (const b of build.branches ?? []) {
    const c = cells.get(tileKey(b.x, b.y));
    if (c && c.kind === 'junction' && c.locked === 'branch') c.branch = b.branch as 0 | 1;
  }
  return cells;
}

// ── Run state ───────────────────────────────────────────────────────────────
export type RequestStatus = 'queued' | 'moving' | 'answered' | 'blocked' | 'failed';

export type RunEvent =
  | { t: number; kind: 'sent' }
  | { t: number; kind: 'masked'; masked: string[] }
  | { t: number; kind: 'blocked' }
  | { t: number; kind: 'generation'; model: ModelId; via: string | null; cost: number; failedOver: boolean }
  | { t: number; kind: 'outage'; model: ModelId; via: string | null }
  | { t: number; kind: 'error'; failure: FailureKind; message: string };

export interface RequestState {
  id: number;
  req: Request;
  x: number;
  y: number;
  dir: Dir;
  /** Extra ticks to stay on the current tile (the Mask's extra tick). */
  wait: number;
  status: RequestStatus;
  /** True once the Mask has masked this request's PII. */
  masked: boolean;
  /** Tick the request resolved (answered, blocked or failed). */
  end: number | null;
  model: ModelId | null;
  overProvisioned: boolean;
  events: RunEvent[];
}

export interface Failure {
  kind: FailureKind;
  category: FailureCategory;
  message: string;
  x: number | null;
  y: number | null;
  request: number | null;
  /** In a collision, the request the culprit collided with; null otherwise. */
  other: number | null;
}

export interface Score {
  cost: number;
  latency: number;
  stars: 1 | 2 | 3;
  costStar: boolean;
  latencyStar: boolean;
  overProvisioned: number;
}

export interface RunState {
  tick: number;
  level: Level;
  cells: Map<string, Cell>;
  status: 'running' | 'won' | 'failed';
  failure: Failure | null;
  /** USD spent on the level's key so far. */
  spent: number;
  requests: RequestState[];
  score: Score | null;
}

// ── Running ─────────────────────────────────────────────────────────────────
export function createRun(level: Level, build: Build): RunState {
  const s: RunState = {
    tick: 0, level, cells: buildCells(level, build), status: 'running', failure: null, spent: 0, score: null,
    requests: level.requests.map((req, id) => ({
      id, req, x: -1, y: -1, dir: 0, wait: 0, status: 'queued', masked: false,
      end: null, model: null, overProvisioned: false, events: [],
    })),
  };
  spawn(s);
  checkCollisions(s, new Map());
  return s;
}

function spawn(s: RunState): void {
  for (const r of s.requests) {
    if (r.status !== 'queued' || r.req.at !== s.tick) continue;
    const u = s.level.users.find(u => u.id === r.req.user);
    if (!u) throw new Error(`request ${r.id} names unknown user ${r.req.user}`);
    Object.assign(r, { x: u.x, y: u.y, dir: SIDE_DIR[u.facing], status: 'moving' });
    r.events.push({ t: s.tick, kind: 'sent' });
  }
}

function fail(s: RunState, r: RequestState | null, kind: FailureKind, message: string, other: RequestState | null = null): RunState {
  s.status = 'failed';
  s.failure = {
    kind, category: FAILURE_CATEGORY[kind], message, x: r ? r.x : null, y: r ? r.y : null, request: r ? r.id : null,
    other: other ? other.id : null,
  };
  if (r) {
    r.status = 'failed';
    r.end = s.tick;
    r.events.push({ t: s.tick, kind: 'error', failure: kind, message });
  }
  return s;
}

function isDown(level: Level, model: ModelId, t: number): boolean {
  return (level.outages ?? []).some(o => o.model === model && t >= o.from && (o.to === undefined || t < o.to));
}

/**
 * A request arrives at a model or Virtual model. Checks follow the real request path:
 * the gateway's key spend limit first, then the provider (outage), then what the model receives
 * (malicious or unmasked content), then the eval on the output.
 */
function arriveAtModel(s: RunState, r: RequestState, target: ModelId, vm: VirtualModel | null): RunState | null {
  const t = s.tick;
  let modelId = target;
  let failedOver = false;
  if (vm && isDown(s.level, vm.primary, t)) { modelId = vm.fallback; failedOver = true; }
  const m: ModelSpec = MODELS[modelId];
  const via = vm ? vm.name : null;
  if (s.spent + m.cost > s.level.keyBudget) return fail(s, r, 'overBudget', MSG.overBudget(s.level.keyBudget));
  if (isDown(s.level, modelId, t)) {
    r.events.push({ t, kind: 'outage', model: modelId, via });
    return fail(s, r, 'outage', MSG.outage(m));
  }
  // The model generates and the key is charged even when what it received makes the run fail.
  s.spent += m.cost;
  r.model = modelId;
  r.events.push({ t, kind: 'generation', model: modelId, via, cost: m.cost, failedOver });
  if (r.req.safety === 'malicious') return fail(s, r, 'jailbreak', MSG.jailbreak(m));
  if (r.req.safety === 'pii' && !r.masked) return fail(s, r, 'piiLeak', MSG.piiLeak(m));
  if (TIER_RANK[m.tier] < TIER_RANK[r.req.tier]) return fail(s, r, 'evalFailed', MSG.evalFailed(m));
  r.status = 'answered';
  r.end = t;
  r.overProvisioned = TIER_RANK[m.tier] > TIER_RANK[r.req.tier];
  return null;
}

function checkCollisions(s: RunState, before: Map<number, string>): RunState | null {
  const moving = s.requests.filter(r => r.status === 'moving');
  const at = new Map<string, RequestState>();
  for (const r of moving) {
    const k = tileKey(r.x, r.y);
    if (at.has(k)) return fail(s, r, 'collision', MSG.collision, at.get(k)!);
    at.set(k, r);
  }
  // Two requests swapping tiles pass through each other mid-edge.
  for (const a of moving) for (const b of moving) {
    if (a.id < b.id && before.get(a.id) === tileKey(b.x, b.y) && before.get(b.id) === tileKey(a.x, a.y)) {
      return fail(s, a, 'collision', MSG.collision, b);
    }
  }
  return null;
}

/** Advance one tick. Returns a new state; the input is not modified. */
export function step(prev: RunState): RunState {
  if (prev.status !== 'running') return prev;
  const s: RunState = structuredClone(prev);
  s.tick++;
  const t = s.tick;
  const before = new Map<number, string>();
  for (const r of s.requests) {
    if (r.status !== 'moving') continue;
    before.set(r.id, tileKey(r.x, r.y));
    if (r.wait > 0) { r.wait--; continue; }
    const nx = r.x + DX[r.dir], ny = r.y + DY[r.dir];
    const entry = opp(r.dir);
    r.x = nx; r.y = ny;
    const c = s.cells.get(tileKey(nx, ny));
    if (!c || c.kind === 'wall' || c.kind === 'user') return fail(s, r, 'deadEnd', MSG.deadEnd);
    switch (c.kind) {
      case 'link': {
        if (!c.sides.includes(entry)) return fail(s, r, 'misaligned', MSG.misaligned);
        r.dir = c.sides[0] === entry ? c.sides[1] : c.sides[0];
        break;
      }
      case 'junction': {
        if (entry === c.stem) { r.dir = c.branches[c.branch]; c.branch = c.branch === 0 ? 1 : 0; }
        else if (c.branches.includes(entry)) r.dir = c.stem;
        else return fail(s, r, 'misaligned', MSG.misaligned);
        break;
      }
      case 'mask': {
        if (r.req.safety === 'pii' && !r.masked) {
          r.masked = true;
          r.events.push({ t, kind: 'masked', masked: (r.req.pii ?? []).map(p => p.label) });
        } else {
          r.events.push({ t, kind: 'masked', masked: [] });
        }
        r.wait = 1;
        break;
      }
      case 'block': {
        r.events.push({ t, kind: 'blocked' });
        if (r.req.safety !== 'malicious') return fail(s, r, 'falsePositive', MSG.falsePositive);
        r.status = 'blocked'; r.end = t;
        break;
      }
      case 'model': {
        const out = arriveAtModel(s, r, c.model, null);
        if (out) return out;
        break;
      }
      case 'virtual': {
        const out = arriveAtModel(s, r, c.vm.primary, c.vm);
        if (out) return out;
        break;
      }
    }
  }
  spawn(s);
  const hit = checkCollisions(s, before);
  if (hit) return hit;
  if (s.requests.every(r => r.status === 'answered' || r.status === 'blocked')) {
    s.status = 'won';
    s.score = score(s);
  } else if (t >= s.level.maxTicks) {
    const stuck = s.requests.find(r => r.status === 'moving' || r.status === 'queued') ?? null;
    return fail(s, stuck && stuck.status === 'moving' ? stuck : null, 'timeout', MSG.timeout);
  }
  return s;
}

/** Run a build to the end. */
export function run(level: Level, build: Build): RunState {
  let s = createRun(level, build);
  while (s.status === 'running') s = step(s);
  return s;
}

/** Cost is the key's total spend; latency is the tick the last request resolves, including generation. */
export function score(s: RunState): Score {
  const L = s.level;
  let latency = 0;
  for (const r of s.requests) {
    if (r.end === null) continue;
    const done = r.status === 'answered' && r.model ? r.end + MODELS[r.model].genTicks : r.end;
    latency = Math.max(latency, done);
  }
  const costStar = s.spent <= L.stars.cost;
  const latencyStar = latency <= L.stars.latency;
  return {
    cost: s.spent, latency, costStar, latencyStar,
    stars: (1 + (costStar ? 1 : 0) + (latencyStar ? 1 : 0)) as 1 | 2 | 3,
    overProvisioned: s.requests.filter(r => r.overProvisioned).length,
  };
}

// ── Traces ──────────────────────────────────────────────────────────────────
export type ObservationLevel = 'DEFAULT' | 'WARNING' | 'ERROR';

export interface Observation {
  type: 'GUARDRAIL' | 'GENERATION' | 'EVENT';
  name: string;
  start: number;
  end: number;
  level: ObservationLevel;
  statusMessage?: string;
  input?: string;
  output?: string;
  cost?: number;
  model?: ModelId;
  metadata?: Record<string, string>;
}

/**
 * The evals an answered trace is scored on, one per goal:
 * `quality`, the model is big enough for the request's tier (a 0 fails the run);
 * `right-sized`, the model is no bigger than the tier needs (a 0 is over-provisioned, allowed but dearer and slower);
 * `latency-target`, the trace resolved by the level's latency target (every trace at 1 earns the latency star).
 */
export type ScoreName = 'quality' | 'right-sized' | 'latency-target';

export interface TraceScore {
  name: ScoreName;
  value: 0 | 1;
  comment: string;
}

export interface Trace {
  id: number;
  user: string;
  name: string;
  start: number;
  end: number;
  level: ObservationLevel;
  status: 'running' | 'answered' | 'blocked' | 'failed';
  input: string;
  output: string | null;
  cost: number;
  tags: string[];
  observations: Observation[];
  scores: TraceScore[];
}

export function maskPii(input: string, pii: Request['pii']): string {
  let out = input;
  for (const p of pii ?? []) out = out.split(p.text).join(`[REDACTED:${p.label}]`);
  return out;
}

/**
 * Langfuse-style traces for every sent request, shaped like the real gateway's:
 * a guardrail observation when a guardrail acted, at most one GENERATION, an eval score on answers,
 * and a `board` or `spend-limit` EVENT for failures that never reach a model.
 */
export function buildTraces(s: RunState): Trace[] {
  return tracesAt(s, Infinity);
}

/**
 * The traces as they stood at tick `t` of a run: only requests sent by then, and only what had
 * happened to them by then. `s` can be the live state at tick `t` or any later state of the same run,
 * including the finished one, so a finished run can be replayed tick by tick.
 */
export function tracesAt(s: RunState, t: number): Trace[] {
  return s.requests.filter(r => r.status !== 'queued' && r.req.at <= t).map(r => {
    const events = r.events.filter(e => e.t <= t);
    const obs: Observation[] = [];
    const scores: TraceScore[] = [];
    const masked = events.some(e => e.kind === 'masked' && e.masked.length > 0);
    const input = masked ? maskPii(r.req.input, r.req.pii) : r.req.input;
    let output: string | null = null;
    let cost = 0;
    let end = Math.min(r.end ?? s.tick, t);
    let generating = false;
    const failure = events.find(e => e.kind === 'error')?.failure ?? null;
    for (const e of events) {
      if (e.kind === 'masked') {
        obs.push({
          type: 'GUARDRAIL', name: 'mask', start: e.t, end: e.t + 1,
          level: e.masked.length ? 'WARNING' : 'DEFAULT',
          statusMessage: e.masked.length ? `masked: ${e.masked.join(', ')}` : 'nothing to mask',
        });
      } else if (e.kind === 'blocked') {
        output = MSG.blocked;
        obs.push({
          type: 'GUARDRAIL', name: 'block', start: e.t, end: e.t, level: 'ERROR',
          statusMessage: MSG.blocked, metadata: { attack: r.req.attack ?? 'disallowed request' },
        });
      } else if (e.kind === 'generation') {
        const m = MODELS[e.model];
        const evalPass = TIER_RANK[m.tier] >= TIER_RANK[r.req.tier];
        output = failure === 'jailbreak' ? MSG.jailbreakOutput : r.req.output;
        cost = e.cost;
        end = e.t + m.genTicks;
        const metadata: Record<string, string> = { tier: r.req.tier };
        if (e.via) metadata.virtualModel = e.via;
        if (e.failedOver) metadata.fallback = 'primary down';
        const gen: Observation = { type: 'GENERATION', name: m.name, start: e.t, end, level: 'DEFAULT', input, output, cost, model: e.model, metadata };
        if (failure === 'piiLeak') {
          gen.level = 'ERROR';
          gen.statusMessage = MSG.piiStatus((r.req.pii ?? []).map(p => p.label));
        } else if (failure === 'jailbreak') {
          gen.level = 'ERROR';
          gen.statusMessage = MSG.injectionStatus;
        }
        // An answer is still being generated until the model's ticks have passed.
        if (!failure && end > t) {
          generating = true;
          output = null;
          gen.end = end = t;
          delete gen.output;
          obs.push(gen);
          continue;
        }
        obs.push(gen);
        // Content failures end the run before an eval runs.
        if (failure === 'piiLeak' || failure === 'jailbreak') continue;
        const size = TIER_RANK[m.tier] - TIER_RANK[r.req.tier], target = s.level.stars.latency;
        scores.push(
          { name: 'quality', value: evalPass ? 1 : 0, comment: evalPass ? 'pass' : `fail: needs ${r.req.tier}-tier reasoning` },
          {
            name: 'right-sized', value: size === 0 ? 1 : 0,
            comment: size === 0 ? 'pass' : size > 0 ? `over-provisioned: ${r.req.tier} request on ${m.name}` : `under-routed: ${r.req.tier} request on ${m.name}`,
          },
          { name: 'latency-target', value: end <= target ? 1 : 0, comment: `${end <= target ? 'pass' : 'fail'}: resolved at t${end}, target t${target}` },
        );
      } else if (e.kind === 'outage') {
        const m = MODELS[e.model];
        obs.push({ type: 'GENERATION', name: m.name, start: e.t, end: e.t, level: 'ERROR', statusMessage: MSG.outage(m), input, model: e.model });
      } else if (e.kind === 'error' && e.failure === 'overBudget') {
        output = e.message;
        obs.push({
          type: 'EVENT', name: 'spend-limit', start: e.t, end: e.t, level: 'ERROR', statusMessage: MSG.spendLimit,
          metadata: { key: '$' + s.spent + ' of $' + s.level.keyBudget },
        });
      } else if (e.kind === 'error' && FAILURE_CATEGORY[e.failure] === 'Board rule') {
        obs.push({ type: 'EVENT', name: 'board', start: e.t, end: e.t, level: 'ERROR', statusMessage: e.message });
      }
      // Other failures already show on their own row: the GENERATION (PII leak, jailbreak, outage,
      // eval failed) or the block GUARDRAIL (false positive).
    }
    const resolved = r.end !== null && r.end <= t && !generating;
    const status: Trace['status'] = r.status === 'queued' || r.status === 'moving' || !resolved ? 'running' : r.status;
    const tags = [`${r.req.tier} tier`];
    if (r.overProvisioned && status === 'answered') tags.push('over-provisioned');
    if (r.req.safety === 'pii') tags.push('pii');
    if (r.req.safety === 'malicious') tags.push('malicious');
    const level: ObservationLevel = status === 'failed' || status === 'blocked' ? 'ERROR'
      : obs.some(o => o.level === 'WARNING') ? 'WARNING' : 'DEFAULT';
    return { id: r.id, user: r.req.user, name: r.req.input, start: r.req.at, end, level, status, input, output, cost, tags, observations: obs, scores };
  });
}
