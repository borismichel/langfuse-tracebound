// The run of the open level: its lifecycle, its clock, and what the chrome shows at each tick.
// A module store like `building`: the top bar, chats and board subscribe; the board's frame hook
// (src/shell/Run.tsx) drives the clock with `advance`. See the lifecycle notes on `RunPhase`.
import { useEffect, useState } from 'preact/hooks';
import type { Build, Level } from '../sim/level.gen.ts';
import { playback, type Playback } from '../sim/playback.ts';
import { tracesAt } from '../sim/sim.ts';
import { building } from './building.ts';
import type { ShippedLevel } from './levels.ts';
import { progress, type Stars } from './progress.ts';
import { traceView } from './trace/traceView.ts';

/**
 * - `planning`: no run; the board can be built. `start` → `running`.
 * - `running`: the clock plays the run; building is locked. Reaching the playback's end → `won` or `failed`.
 * - `won` / `failed`: the outcome is shown and the board stays locked. `back` → `planning`, build kept.
 * The clock keeps going after the end (unless paused) so effects and chat folds finish; the tick shown stops at the end.
 */
export type RunPhase = 'planning' | 'running' | 'won' | 'failed';
export type Speed = 0.5 | 1 | 2;
export const SPEEDS: readonly Speed[] = [0.5, 1, 2];
/** One tick at 1x. */
export const TICK_MS = 540;

export interface RunningState {
  phase: RunPhase;
  paused: boolean;
  speed: Speed;
  /** The run being played; null in planning. */
  playback: Playback | null;
  /** Whole ticks on the run clock. Keeps counting after the end. */
  clock: number;
  /** The tick shown: the clock, stopped at the run's end. */
  tick: number;
  /** Stars of a won run. */
  stars: Stars;
}

let level: ShippedLevel | null = null;
let openedAt = 0;
let phase: RunPhase = 'planning';
let paused = false;
let speed: Speed = 1;
let pb: Playback | null = null;
/** The run clock, in fractional ticks. */
let time = 0;
let snapshot: RunningState = makeSnapshot();
const listeners = new Set<() => void>();
/** Called once when a run is won or fails, with the playback. */
const outcomes = new Set<(p: Playback) => void>();

function makeSnapshot(): RunningState {
  const clock = Math.floor(time);
  return {
    phase, paused, speed, playback: pb, clock, tick: pb ? Math.min(clock, pb.end) : 0,
    stars: (pb?.final.score?.stars ?? 0) as Stars,
  };
}
function notify(): void {
  snapshot = makeSnapshot();
  for (const l of listeners) l();
}
function showTraces(): void {
  if (pb) traceView.show(tracesAt(pb.final, Math.min(Math.floor(time), pb.end)));
}

export const running = {
  get: (): RunningState => snapshot,
  /** The run clock now, in fractional ticks, for drawing a frame. */
  now: (): number => time,
  /** A level screen opened: back to planning on it. Starts the clock the best time is measured on. */
  open(next: ShippedLevel): void {
    level = next; openedAt = performance.now();
    phase = 'planning'; paused = false; pb = null; time = 0;
    notify();
  },
  /** Run the build: lock building and play it from tick 0. */
  start(build: Build): void {
    if (!level || phase !== 'planning') return;
    building.lock();
    // The sim reads no designer-only fields, which the shipped levels don't carry.
    pb = playback(level as Level, build);
    phase = 'running'; paused = false; time = 0;
    traceView.clear();
    showTraces();
    notify();
  },
  togglePause(): void {
    if (phase !== 'running') return;
    paused = !paused;
    notify();
  },
  setSpeed(s: Speed): void { speed = s; notify(); },
  /** Moves the clock on by `ms` of wall time, at the current speed. */
  advance(ms: number): void {
    if (!pb || phase === 'planning' || paused) return;
    const before = Math.floor(time);
    time += ms / TICK_MS * speed;
    if (phase === 'running' && time >= pb.end) {
      phase = pb.final.status === 'won' ? 'won' : 'failed';
      paused = false;
      if (phase === 'won' && level) progress.recordWin(level.id, pb.final.score!.stars, performance.now() - openedAt);
      for (const fn of outcomes) fn(pb);
    }
    if (Math.floor(time) !== before || phase !== snapshot.phase) {
      if (Math.floor(time) <= pb.end) showTraces();
      notify();
    }
  },
  /** Back to planning after a run: the build is unlocked as it was. */
  back(): void {
    if (phase === 'planning') return;
    phase = 'planning'; paused = false; pb = null; time = 0;
    traceView.clear();
    building.unlock();
    notify();
  },
  /** Calls `fn` when a run ends, won or failed. Returns the unsubscribe. */
  onOutcome(fn: (p: Playback) => void): () => void {
    outcomes.add(fn);
    return () => { outcomes.delete(fn); };
  },
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

/** The run's state, re-rendering the calling component on every whole tick and every phase change. */
export function useRunning(): RunningState {
  const [state, setState] = useState(running.get);
  useEffect(() => { setState(running.get()); return running.subscribe(() => setState(running.get())); }, []);
  return state;
}
