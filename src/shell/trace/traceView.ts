// What the trace panel shows: the traces, which one is pinned, which row is selected, and a pulse.
// The run feeds it traces each tick; the failure card's Show in trace calls `pulse`.
// The panel follows the latest event until a trace is pinned.
import { useEffect, useState } from 'preact/hooks';
import type { Trace } from '../../sim/sim.ts';

/** A row of a trace's tree: the trace root, or an index into its observations. */
export type RowRef = 'trace' | number;

export interface TraceViewState {
  traces: readonly Trace[];
  /** Display names by user id, when the traces come from a level other than the open one. */
  userNames: Readonly<Record<string, string>> | null;
  /** The pinned trace's id, or null while the panel follows the latest event. */
  pinned: number | null;
  /** The row selected in the pinned trace, or null for its latest row. */
  row: RowRef | null;
  /** The last pulse asked for; `seq` changes each time so a repeat pulse restarts. */
  pulse: { trace: number; row: RowRef; seq: number } | null;
}

const empty: TraceViewState = { traces: [], userNames: null, pinned: null, row: null, pulse: null };
let state = empty;
const listeners = new Set<() => void>();

function set(next: TraceViewState): void {
  state = next;
  for (const fn of listeners) fn();
}

/** The tick of the last thing that happened on a trace. */
function lastActivity(t: Trace): number {
  return Math.max(t.start, ...t.observations.flatMap(o => [o.start, o.end]));
}

/** The trace with the latest event; on a tie, the one sent last. */
export function latestTrace(traces: readonly Trace[]): Trace | null {
  let best: Trace | null = null;
  for (const t of traces) if (!best || lastActivity(t) >= lastActivity(best)) best = t;
  return best;
}

/** A trace's newest row: its last observation, or the root while it has none. */
export function latestRow(t: Trace): RowRef {
  return t.observations.length ? t.observations.length - 1 : 'trace';
}

/** The row a failure shows on: the first observation at Error, else the root. */
export function errorRow(t: Trace): RowRef {
  const i = t.observations.findIndex(o => o.level === 'ERROR');
  return i === -1 ? 'trace' : i;
}

export const traceView = {
  get: (): TraceViewState => state,
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
  /** Replace the traces shown (for example `tracesAt(state, tick)` each tick). Keeps the pin. */
  show(traces: readonly Trace[], userNames: Readonly<Record<string, string>> | null = null): void {
    set({ ...state, traces, userNames });
  },
  /** Back to the empty panel, following. */
  clear(): void { set(empty); },
  /** Pin a trace, optionally selecting one of its rows. */
  pin(trace: number, row: RowRef | null = null): void { set({ ...state, pinned: trace, row }); },
  /** Unpin and follow the latest event again. */
  follow(): void { set({ ...state, pinned: null, row: null }); },
  /**
   * Pin a trace, select a row (by default its first Error row) and pulse it three times.
   * This is what the failure card's Show in trace calls.
   */
  pulse(trace: number, row?: RowRef): void {
    const t = state.traces.find(x => x.id === trace);
    const r = row ?? (t ? errorRow(t) : 'trace');
    set({ ...state, pinned: trace, row: r, pulse: { trace, row: r, seq: (state.pulse?.seq ?? 0) + 1 } });
  },
};

/** Re-renders when the trace view changes. */
export function useTraceView(): TraceViewState {
  const [, force] = useState(0);
  useEffect(() => traceView.subscribe(() => force(n => n + 1)), []);
  return traceView.get();
}
