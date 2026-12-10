// The trace panel, floating on the right of a level, drawn like Langfuse's trace view: one card
// per trace. The shown trace's card is open with its evals, its tree and a detail pane for the
// selected row; the other cards are folded to one line with their evals' marks. It shows whatever
// `traceView` holds (see src/shell/trace/traceView.ts) and follows the latest event until the
// player clicks a card to pin its trace.
import { useEffect, useState } from 'preact/hooks';
import '../trace/trace.css';
import type { Observation, ObservationLevel, ScoreName, Trace, TraceScore } from '../../sim/sim.ts';
import type { ShippedLevel } from '../levels.ts';
import { ModelLogo } from '../models.tsx';
import { installDevHook } from '../trace/devHook.ts';
import { TypeIcon, TypeTile, type ObservationType } from '../trace/icons.tsx';
import { latestRow, latestTrace, traceView, useTraceView, type RowRef } from '../trace/traceView.ts';

type Props = { level: ShippedLevel };

const LEVEL_LABEL: Record<ObservationLevel, string | null> = { DEFAULT: null, WARNING: 'Warning', ERROR: 'Error' };
const STATUS_LABEL: Record<Trace['status'], string> = { running: 'running', answered: 'answered', blocked: 'blocked', failed: 'failed' };
const SCORE_LABEL: Record<ScoreName, string> = { quality: 'Quality', 'right-sized': 'Right-sized', 'latency-target': 'Latency target' };

const ticks = (from: number, to: number) => `${Math.max(0, to - from)}t`;
const dollars = (n: number) => `$${n}`;

function LevelBadge({ level }: { level: ObservationLevel }) {
  const label = LEVEL_LABEL[level];
  return label ? <span class={`level-badge level-${level.toLowerCase()}`} data-testid="level-badge">{label}</span> : null;
}

/**
 * An eval's mark: a pass, a fail, or a flag for an over-provisioned answer (right-sized at 0 while
 * quality passes), which a run can't fail on. An under-routed answer fails both.
 */
function scoreState(s: TraceScore, all: readonly TraceScore[]): 'pass' | 'fail' | 'flag' {
  if (s.value) return 'pass';
  return s.name === 'right-sized' && all.find(x => x.name === 'quality')?.value === 1 ? 'flag' : 'fail';
}
const MARK = { pass: '✓', fail: '✗', flag: '!' } as const;

/** The evals' marks on a folded card. */
function ScoreMarks({ scores }: { scores: readonly TraceScore[] }) {
  return (
    <span class="score-marks" data-testid="score-marks">
      {scores.map(s => {
        const state = scoreState(s, scores);
        return <span key={s.name} class={`score-mark score-${state}`} title={`${SCORE_LABEL[s.name]}: ${s.comment}`}
          aria-label={`${SCORE_LABEL[s.name]} ${s.value}`}>{MARK[state]}</span>;
      })}
    </span>
  );
}

/** The evals of an open card: each named for its goal, with its value and comment. */
function Evals({ scores }: { scores: readonly TraceScore[] }) {
  return (
    <section class="trace-evals" aria-label="Evals">
      <h3>Evals</h3>
      <ul>
        {scores.map(s => {
          const state = scoreState(s, scores);
          return (
          <li key={s.name} class={`trace-eval score-${state}`} data-testid="eval-score" data-score={s.name}>
            <span class="score-mark" aria-hidden="true">{MARK[state]}</span>
            <span class="trace-eval-name">{SCORE_LABEL[s.name]}</span>
            <span class="trace-eval-value mono">{s.value}</span>
            <span class="trace-eval-comment">{s.comment}</span>
          </li>
          );
        })}
      </ul>
    </section>
  );
}

/** One row of the tree: the trace root, or an observation. */
interface Row {
  ref: RowRef;
  type: ObservationType;
  name: string;
  level: ObservationLevel;
  start: number;
  end: number;
  cost: number | undefined;
  obs: Observation | null;
}

function rowsOf(t: Trace, label: string): Row[] {
  return [
    { ref: 'trace', type: 'TRACE', name: label, level: t.level, start: t.start, end: t.end, cost: t.cost, obs: null },
    ...t.observations.map((o, i): Row => ({
      ref: i, type: o.type, name: o.name, level: o.level, start: o.start, end: o.end, cost: o.cost, obs: o,
    })),
  ];
}

export function TracePanel({ level }: Props) {
  const view = useTraceView();
  useEffect(() => {
    traceView.clear();
    return installDevHook(level);
  }, [level.id]);

  const userName = (id: string) =>
    view.userNames?.[id] ?? level.users.find(u => u.id === id)?.name ?? id;
  const label = (t: Trace) => `#${t.id + 1} ${userName(t.user)}`;

  const pinned = view.pinned === null ? null : view.traces.find(t => t.id === view.pinned) ?? null;
  const trace = pinned ?? latestTrace(view.traces);
  const selected: RowRef | null = trace ? (pinned && view.row !== null ? view.row : latestRow(trace)) : null;

  return (
    <section class="trace-panel" aria-label="Traces" data-testid="trace-panel" data-level={level.id}>
      <header class="trace-heading">
        <h2>Traces</h2>
        {pinned
          ? <button type="button" class="trace-follow" onClick={() => traceView.follow()}>Follow latest</button>
          : view.traces.length > 0 && <span class="trace-following">Following latest</span>}
      </header>
      {view.traces.length === 0 || !trace
        ? <p class="panel-empty">Each request's trace opens here when it is sent.</p>
        : (
          <ol class="trace-list" aria-label="Trace list">
            {view.traces.map(t => {
              const open = t.id === trace.id;
              return (
                <li key={t.id} class={`trace-card trace-card-${t.status}`} data-open={String(open)}>
                  <button type="button" class="trace-item" data-testid="trace-item" aria-pressed={open} aria-expanded={open}
                    onClick={() => traceView.pin(t.id)}>
                    <span class="trace-caret" aria-hidden="true">{open ? '▾' : '▸'}</span>
                    <TypeIcon type="TRACE" size={14} />
                    <span class="trace-item-name">{label(t)}</span>
                    <LevelBadge level={t.level} />
                    <span class="trace-item-metrics mono">{ticks(t.start, t.end)} {dollars(t.cost)}</span>
                    {!open && t.scores.length > 0 && <ScoreMarks scores={t.scores} />}
                    <span class={`trace-item-status trace-status-${t.status}`}>{STATUS_LABEL[t.status]}</span>
                  </button>
                  {open && (
                    <div class="trace-card-body">
                      {t.scores.length > 0 && <Evals scores={t.scores} />}
                      <TraceTree trace={t} label={label(t)} selected={selected} pulse={view.pulse} />
                      <Detail trace={t} row={rowsOf(t, label(t)).find(r => r.ref === selected)!} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
    </section>
  );
}

function TraceTree({ trace, label, selected, pulse }: {
  trace: Trace; label: string; selected: RowRef | null; pulse: { trace: number; row: RowRef; seq: number } | null;
}) {
  const rows = rowsOf(trace, label);
  const overProvisioned = trace.tags.includes('over-provisioned');
  return (
    <div class="trace-tree" role="tree" aria-label="Trace tree">
      {rows.map((r, i) => {
        const pulsing = pulse !== null && pulse.trace === trace.id && pulse.row === r.ref;
        const child = r.ref !== 'trace';
        return (
          <div key={pulsing ? `${r.ref}-${pulse.seq}` : String(r.ref)} role="treeitem" aria-selected={r.ref === selected}
            aria-level={child ? 2 : 1} data-testid="trace-row" data-pulse={pulsing ? 'true' : undefined}
            class={`tree-row${child ? ' tree-child' : ''}${i === rows.length - 1 ? ' tree-last' : ''}${pulsing ? ' tree-pulse' : ''}`}
            onClick={() => traceView.pin(trace.id, r.ref)}>
            {child && <span class="tree-indent" aria-hidden="true" />}
            <TypeIcon type={r.type} />
            <span class="tree-body">
              <span class="tree-line">
                <span class="tree-name">{r.name}</span>
                <LevelBadge level={r.level} />
              </span>
              <span class="tree-metrics mono">
                <span data-testid="duration">{ticks(r.start, r.end)}</span>
                {r.cost !== undefined && <span data-testid="cost">{dollars(r.cost)}</span>}
                {r.type === 'GENERATION' && overProvisioned && <span class="tag" data-testid="row-tag">over-provisioned</span>}
              </span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

type IOMode = 'formatted' | 'raw';

function Detail({ trace, row }: { trace: Trace; row: Row }) {
  const [mode, setMode] = useState<IOMode>('formatted');
  const o = row.obs;
  const input = o ? o.input : trace.input;
  const output = o ? o.output : trace.output ?? undefined;
  const metadata: Record<string, string> = o ? { ...o.metadata } : { user: trace.user };
  return (
    <div class="trace-detail" role="region" aria-label="Observation detail">
      <div class="detail-head">
        <TypeTile type={row.type} />
        <span class="detail-name">{row.name}</span>
        <LevelBadge level={row.level} />
      </div>
      <div class="detail-chips">
        <span class="chip">start <span class="mono">t{row.start}</span></span>
        <span class="chip">latency <span class="mono">{ticks(row.start, row.end)}</span></span>
        {row.cost !== undefined && <span class="chip">cost <span class="mono">{dollars(row.cost)}</span></span>}
        {o?.model && <span class="chip" data-testid="model-chip"><ModelLogo model={o.model} size={12} />{row.name}</span>}
        {row.ref === 'trace' && trace.tags.map(t => <span key={t} class="chip tag" data-testid="trace-tag">{t}</span>)}
        {o?.type === 'GENERATION' && trace.tags.includes('over-provisioned') && <span class="chip tag">over-provisioned</span>}
      </div>
      {o?.statusMessage && <p class={`detail-status level-${o.level.toLowerCase()}`} data-testid="status-message">{o.statusMessage}</p>}
      {(input !== undefined || output !== undefined) && (
        <div class="io-toggle" role="group" aria-label="Input and output view">
          <button type="button" aria-pressed={mode === 'formatted'} onClick={() => setMode('formatted')}>Formatted</button>
          <button type="button" aria-pressed={mode === 'raw'} onClick={() => setMode('raw')}>Raw</button>
        </div>
      )}
      {input !== undefined && <IOSection title="Input" role="user" text={input} mode={mode} />}
      {output !== undefined && <IOSection title="Output" role="assistant" text={output} mode={mode} />}
      {Object.keys(metadata).length > 0 && (
        <section class="detail-section" aria-label="Metadata">
          <h3>Metadata</h3>
          <dl class="detail-metadata">
            {Object.entries(metadata).map(([k, v]) => <div key={k}><dt class="mono">{k}</dt><dd class="mono">{v}</dd></div>)}
          </dl>
        </section>
      )}
    </div>
  );
}

function IOSection({ title, role, text, mode }: { title: string; role: 'user' | 'assistant'; text: string; mode: IOMode }) {
  return (
    <section class="detail-section" aria-label={title}>
      <h3>{title}</h3>
      {mode === 'formatted'
        ? <div class={`bubble bubble-${role}`}><span class="bubble-role">{role}</span><p>{text}</p></div>
        : <pre class="raw mono" data-testid="raw">{JSON.stringify(role === 'user' ? { messages: [{ role, content: text }] } : { role, content: text }, null, 2)}</pre>}
    </section>
  );
}
