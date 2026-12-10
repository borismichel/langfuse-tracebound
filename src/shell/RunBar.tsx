// The top bar's live part: the tick, budget and resolved chips, the outage chips, and the run
// controls (Run; Pause or Resume and the speed during a run; Back to planning after it).
import type { Outage } from '../sim/level.gen.ts';
import { MODELS } from '../sim/models.ts';
import { building } from './building.ts';
import type { ShippedLevel } from './levels.ts';
import { ModelLogo } from './models.tsx';
import { running, SPEEDS, useRunning } from './running.ts';

/**
 * An outage's chip. In planning (no tick) it gives the window, `to` being exclusive so the last
 * down tick is `to - 1`. During the outage in a run it says when the model is back.
 */
export function outageChipText(o: Outage, tick?: number): string {
  const name = MODELS[o.model].name;
  if (tick !== undefined && tick >= o.from && (o.to === undefined || tick < o.to)) {
    return o.to === undefined ? `${name} down` : `${name} down until t${o.to}`;
  }
  return o.to === undefined ? `${name} down from t${o.from}` : `${name} down t${o.from}–t${o.to - 1}`;
}

export function RunChips({ level }: { level: ShippedLevel }) {
  const run = useRunning();
  const p = run.playback, tick = run.tick;
  const spent = p ? p.states[Math.min(tick, p.final.tick)]!.spent : 0;
  // Over budget: the chip turns red and shakes once the run fails.
  const over = run.phase === 'failed' && p?.final.failure?.kind === 'overBudget';
  const resolved = p ? p.events.filter(e => (e.kind === 'answered' || e.kind === 'blocked') && e.t <= tick).length : 0;
  return (
    <>
      <span class="chip" data-testid="tick-chip">Tick <span class="mono">t{tick}</span></span>
      <span key={over ? 'over' : spent} class={over ? 'chip chip-over' : spent ? 'chip chip-flash' : 'chip'} data-testid="budget-chip">
        Budget <span class="mono">${spent}</span> of <span class="mono">${level.keyBudget}</span>
      </span>
      <span class="chip" data-testid="resolved-chip">
        Resolved <span class="mono">{resolved}</span> of <span class="mono">{level.requests.length}</span>
      </span>
      {(level.outages ?? []).map((o, i) => (
        <span key={i} class="chip chip-outage" data-testid="outage-chip">
          <ModelLogo model={o.model} size={12} />{outageChipText(o, p ? tick : undefined)}
        </span>
      ))}
    </>
  );
}

export function RunControls() {
  const run = useRunning();
  if (run.phase === 'planning') {
    return <button type="button" class="topbar-button topbar-run" onClick={() => running.start(building.get().build)}>Run</button>;
  }
  if (run.phase !== 'running') {
    return <button type="button" class="topbar-button" onClick={() => running.back()}>Back to planning</button>;
  }
  return (
    <div class="run-controls">
      <button type="button" class="topbar-button" onClick={() => running.togglePause()}>{run.paused ? 'Resume' : 'Pause'}</button>
      <div class="run-speed" role="group" aria-label="Speed">
        {SPEEDS.map(s => (
          <button key={s} type="button" aria-pressed={run.speed === s} onClick={() => running.setSpeed(s)}>{s}x</button>
        ))}
      </div>
    </div>
  );
}
