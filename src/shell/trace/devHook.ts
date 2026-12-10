// A dev hook to exercise the trace panel before the run drives it, from the console or a test:
//   tracebound.showRun()                         the open level, empty board, finished run
//   tracebound.showRun({ build, tick })          a build, traces as of a tick
//   tracebound.showRun({ level, build })         any level (its user names are shown)
//   tracebound.pulse(1)                          pin trace #2 and pulse its Error row
//   tracebound.plan(build)                       put a build on the board, still planning
//   tracebound.run(build)                        put a build on the board and press Run
// It runs the sim to the end, then shows `tracesAt(finished run, tick)`.
//
// The hook is not part of normal play: it is installed only when the page is opened with the
// test flag `#tracebound-test` in the URL hash (e.g. tracebound-v0.1.0.html#tracebound-test).
// The Playwright fixture (tests/e2e/built.ts) opens the built file with it.
import type { Build, Level } from '../../sim/level.gen.ts';
import { run, tracesAt } from '../../sim/sim.ts';
import type { ShippedLevel } from '../levels.ts';
import { building } from '../building.ts';
import { running } from '../running.ts';
import { traceView, type RowRef } from './traceView.ts';

export interface ShowRunOptions {
  level?: ShippedLevel;
  build?: Build;
  /** Show the traces as they stood at this tick; defaults to the end of the run. */
  tick?: number;
}

export interface DevHook {
  /** The id of the level the hook was installed for. */
  level: number;
  showRun(opts?: ShowRunOptions): void;
  /** `traceView.pulse`: pin a trace and pulse a row (by default its first Error row). */
  pulse(trace: number, row?: RowRef): void;
  /** Puts `build` on the open level's board, as one undoable edit, and stays in planning. */
  plan(build: Build): void;
  /** Puts `build` on the open level's board, as one undoable edit, and starts a run of it. */
  run(build: Build): void;
}

declare global {
  interface Window { tracebound?: DevHook }
}

/** The URL hash that installs the dev hook. */
export const TEST_FLAG = '#tracebound-test';

/** Installs `window.tracebound` for the open level, when the page has the test flag. Returns the uninstall. */
export function installDevHook(open: ShippedLevel): () => void {
  if (location.hash !== TEST_FLAG) return () => {};
  const hook: DevHook = {
    level: open.id,
    showRun({ level, build = { pieces: [] }, tick = Infinity } = {}) {
      // The sim reads no designer-only fields, which the shipped levels don't carry.
      const s = run((level ?? open) as Level, build);
      const names = level ? Object.fromEntries(level.users.map(u => [u.id, u.name])) : null;
      traceView.show(tracesAt(s, tick), names);
    },
    pulse: (trace, row) => traceView.pulse(trace, row),
    plan: build => building.commit(build),
    run(build) {
      building.commit(build);
      running.start(build);
    },
  };
  window.tracebound = hook;
  return () => { if (window.tracebound === hook) delete window.tracebound; };
}
