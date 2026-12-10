// The top bar's live part: the budget, latency and resolved gauges, the outage chips, and the run
// controls (Run; Pause or Resume and the speed during a run; Back to planning after it).
import type { ComponentChildren } from 'preact';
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

/** A gauge: a label, the number and a thin bar against its limit, with the star target marked on it. */
function Gauge({ label, value, fill, target, targetLabel, cls, testid }: {
  label: string; value: ComponentChildren; fill: number; target?: number; targetLabel?: string; cls: string; testid: string;
}) {
  const pct = (v: number) => `${Math.max(0, Math.min(1, v)) * 100}%`;
  return (
    <span class={cls} data-testid={testid}>
      <span class="gauge-top"><span class="gauge-label">{label}</span> <span class="gauge-value">{value}</span></span>
      <span class="gauge-bar" aria-hidden="true">
        <i style={{ width: pct(fill) }} />
        {target !== undefined && <b style={{ left: pct(target) }} title={targetLabel} />}
      </span>
    </span>
  );
}

/**
 * The top bar's gauges: the budget against the key budget (the cost target marked), the latency
 * (the run's tick, the latency target marked) and the resolved count, then the outage chips.
 */
export function RunGauges({ level }: { level: ShippedLevel }) {
  const run = useRunning();
  const p = run.playback, tick = run.tick;
  const spent = p ? p.states[Math.min(tick, p.final.tick)]!.spent : 0;
  // Over budget: the gauge turns red and shakes once the run fails.
  const over = run.phase === 'failed' && p?.final.failure?.kind === 'overBudget';
  const resolved = p ? p.events.filter(e => (e.kind === 'answered' || e.kind === 'blocked') && e.t <= tick).length : 0;
  const target = level.stars.latency, span = Math.max(target * 1.25, tick, 1);
  const budgetCls = ['gauge', over ? 'gauge-over' : spent ? 'gauge-flash' : '', spent > level.stars.cost ? 'gauge-missed' : ''];
  return (
    <>
      <Gauge key={over ? 'over' : spent} label="Budget" testid="budget-gauge" cls={budgetCls.filter(Boolean).join(' ')}
        fill={spent / level.keyBudget} target={level.stars.cost / level.keyBudget} targetLabel={`Cost target $${level.stars.cost}`}
        value={<><span class="mono">${spent}</span> of <span class="mono">${level.keyBudget}</span></>} />
      <Gauge label="Latency" testid="latency-gauge" cls={tick > target ? 'gauge gauge-missed' : 'gauge'}
        fill={tick / span} target={target / span} targetLabel={`Latency target t${target}`}
        value={<><span class="mono">t{tick}</span> <span class="gauge-target">target <span class="mono">t{target}</span></span></>} />
      <Gauge label="Resolved" testid="resolved-gauge" cls="gauge" fill={resolved / level.requests.length}
        value={<><span class="mono">{resolved}</span> of <span class="mono">{level.requests.length}</span></>} />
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
