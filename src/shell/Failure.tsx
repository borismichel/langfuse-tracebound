// A failed run (spec: Failure presentation). On the board: a shake, a red dashed ring on the
// failure tile, the culprit sliding in or bouncing off a model's plinth, then a freeze under a paper
// overlay with the culprit's route in red (both requests and routes in a collision). Under the
// board: the failure card, whose Show in trace pins the trace and pulses its Error row.
import type { RequestSprite, Spotlight } from '../board/scene.ts';
import { FAILURE_LESSON, FAILURE_TITLE, type FailureCategory } from '../sim/messages.ts';
import type { Playback } from '../sim/playback.ts';
import { tileKey } from '../sim/sim.ts';
import { traceView } from './trace/traceView.ts';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (u: number) => u * u * (3 - 2 * u);

/** Ticks after the failing tick: the shake and slide, then the freeze and dim fading in. */
export const SHAKE_TICKS = .9;
export const FREEZE_AT = .5;
const DIM_TICKS = .4;

/** The requests a failure lights: the culprit, and in a collision the request it hit. */
export function litRequests(p: Playback): number[] {
  const f = p.final.failure;
  if (!f) return [];
  return [f.request, f.other].filter((id): id is number => id !== null);
}

/** The board's sideways shake in pixels, `a` ticks after the failure. */
export function shakeAt(a: number): number {
  if (a < 0 || a >= SHAKE_TICKS) return 0;
  const k = a / SHAKE_TICKS;
  return Math.sin(k * 38) * 7 * (1 - k);
}

/** The clock time the board's motion and labels stop at: they freeze shortly after the failure. */
export function frozenAt(p: Playback, now: number): number {
  return p.final.status === 'failed' ? Math.min(now, p.end + FREEZE_AT) : now;
}

/** The ring, dim and lit route at run time `now`; null before the failure lands or for a win. */
export function spotlightAt(p: Playback, now: number): Spotlight | null {
  const f = p.final.failure;
  if (!f || f.x === null || f.y === null || now < p.end) return null;
  const lit = litRequests(p);
  return {
    ring: { x: f.x, y: f.y },
    dim: clamp01((now - p.end - FREEZE_AT) / DIM_TICKS),
    routes: lit.map(id => (p.visits[id] ?? []).map(v => ({ x: v.x, y: v.y }))),
    tiles: [tileKey(f.x, f.y)],
    requests: lit.map(id => id + 1),
  };
}

/**
 * Restyles the request sprites for a failure: the lit requests get a red outline, and a culprit that
 * failed at a model bounces back off its plinth towards the side it came in by.
 */
export function failureSprites(p: Playback, sprites: RequestSprite[], now: number): RequestSprite[] {
  const f = p.final.failure;
  if (!f || now < p.end) return sprites;
  const lit = litRequests(p).map(id => id + 1);
  const cell = f.x !== null && f.y !== null ? p.final.cells.get(tileKey(f.x, f.y)) : undefined;
  const atModel = cell?.kind === 'model' || cell?.kind === 'virtual';
  const last = f.request !== null ? p.visits[f.request]?.at(-1) : undefined;
  return sprites.map(s => {
    if (!lit.includes(s.n)) return s;
    if (s.n !== (f.request ?? -1) + 1 || !atModel || !last || last.from === null) return { ...s, failed: true };
    const a = clamp01((now - p.end) / .35), off = .32 * smooth(a);
    const dx = [0, 1, 0, -1][last.from]!, dy = [-1, 0, 1, 0][last.from]!;
    return { ...s, failed: true, x: s.x + dx * off, y: s.y + dy * off, lift: 8 * Math.sin(Math.PI * a) };
  });
}

const BADGE: Record<FailureCategory, string> = {
  Safety: 'failure-cat-safety', Quality: 'failure-cat-quality', Cost: 'failure-cat-cost', Provider: 'failure-cat-provider', 'Board rule': 'failure-cat-board',
};

/** The card docked at the bottom of the board after a failed run. */
export function FailureCard({ playback }: { playback: Playback }) {
  const f = playback.final.failure;
  if (!f) return null;
  const who = f.request === null ? '' : `request #${f.request + 1}, `;
  return (
    <div class="failure-card" role="dialog" aria-label="Run failed">
      <div class="failure-main">
        <div class="failure-head">
          <span class={`failure-cat ${BADGE[f.category]}`} data-testid="failure-category">{f.category}</span>
          <h2 class="failure-title">{FAILURE_TITLE[f.kind]}</h2>
          <span class="failure-where mono">{who}tick {playback.end}</span>
        </div>
        <p class="failure-text">{f.message}</p>
        <p class="failure-lesson">{FAILURE_LESSON[f.kind]}</p>
      </div>
      {f.request !== null && (
        <button type="button" class="failure-show" onClick={() => traceView.pulse(f.request!)}>Show in trace</button>
      )}
    </div>
  );
}
