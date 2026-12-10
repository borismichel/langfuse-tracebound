// A run on the board: each frame moves the run clock on and draws the requests, the pieces'
// motion (desk flash, Mask roof, cap jump and bob, Block glow, pivot swing), the outage look and
// the floating labels, all from the playback (spec: Board, art and motion → Motion). Then the win
// card with its confetti and success toast, or a failed run's board effects and failure card
// (src/shell/Failure.tsx).
import { useEffect, useState } from 'preact/hooks';
import type { Board } from '../board/board.ts';
import { MODEL_COLOUR, type CellMotion, type Pen, type RequestSprite } from '../board/scene.ts';
import type { ModelId } from '../sim/level.gen.ts';
import { MODELS } from '../sim/models.ts';
import { requestAt, type Playback, type PlaybackEvent } from '../sim/playback.ts';
import { tileKey } from '../sim/sim.ts';
import type { ShippedLevel } from './levels.ts';
import { FailureCard, failureSprites, frozenAt, shakeAt, spotlightAt } from './Failure.tsx';
import { modelForTier } from './models.tsx';
import { OUTCOME_TEXT } from './outcomes.ts';
import { running, useRunning } from './running.ts';
import './run.css';

type Props = { level: ShippedLevel; board: Board | null; onNext?: () => void; onComplete?: () => void };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const f1 = (n: number) => n.toFixed(1);
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** 0 at `t0`, 1 after `dur` ticks; null before `t0`. */
const age = (now: number, t0: number, dur: number) => (now < t0 ? null : clamp01((now - t0) / dur));

function isDown(level: ShippedLevel, model: ModelId, tick: number): boolean {
  return (level.outages ?? []).some(o => o.model === model && tick >= o.from && (o.to === undefined || tick < o.to));
}

/** The pieces' motion at run time `now`. */
function motionAt(p: Playback, now: number): Map<string, CellMotion> {
  const m = new Map<string, CellMotion>();
  const at = (x: number, y: number) => { const k = tileKey(x, y); if (!m.has(k)) m.set(k, {}); return m.get(k)!; };
  for (const e of p.events) {
    if (e.t > now + .5) break;
    if (e.kind === 'sent') { const a = age(now, e.t, 1.1); if (a !== null && a < 1) at(e.x, e.y).flash = 1 - a; }
    else if (e.kind === 'masked') {
      // The roof flashes as the request enters, then pulses while it's inside the tunnel.
      const a = age(now, e.t, 1.3);
      if (a === null) continue;
      const inside = now < e.t + 1.5 ? .25 + .25 * Math.sin(now * 12) : 0, c = at(e.x, e.y);
      c.glow = Math.max(c.glow ?? 0, 1 - a, inside);
    } else if (e.kind === 'charged') {
      const a = age(now, e.t, 1.3);
      if (a === null) continue;
      const done = e.t + MODELS[e.model].genTicks, busy = now < done, c = at(e.x, e.y);
      c.capLift = 4 * Math.sin(a * Math.PI) + (busy ? 1 + Math.sin(now * 14) : 0);
      c.glow = Math.max(c.glow ?? 0, 1 - a);
      if (busy) c.busy = true;
    } else if (e.kind === 'blocked') { const a = age(now, e.t, 1.7); if (a !== null && a < 1) at(e.x, e.y).glow = 1 - a; }
    else if (e.kind === 'junction') {
      // The request is on the junction's centre at the tick it toggles; the pivot swings once it has left.
      const a = age(now, e.t + .5, .35);
      if (a !== null) Object.assign(at(e.x, e.y), { branch: e.branch, swing: a });
    }
  }
  return m;
}

/** A pill floating up from a point, like the prototype's labels. */
function float(g: Pen, x: number, y: number, z: number, text: string, colour: string, a: number): string {
  const pt = g.P(x, y, z + 34 * (1 - Math.pow(1 - a, 2))), w = text.length * 6.6 + 16, pop = a < .15 ? a / .15 : 1;
  return `<g data-float="${tileKey(Math.floor(x), Math.floor(y))}" opacity="${f1(a > .7 ? (1 - a) / .3 : 1)}" transform="translate(${f1(pt[0])} ${f1(pt[1])}) scale(${(.6 + .4 * pop).toFixed(2)})" pointer-events="none">`
    + `<rect x="${f1(-w / 2)}" y="-11" width="${f1(w)}" height="20" rx="10" fill="#fff" stroke="${colour}"/>`
    + `<text y="3.5" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11.5" font-weight="500" fill="${colour}">${esc(text)}</text></g>`;
}
function ring(g: Pen, x: number, y: number, colour: string, a: number, big = false): string {
  const rad = (big ? .3 : .2) + (big ? .9 : .45) * (1 - Math.pow(1 - a, 2)), pts: string[] = [];
  for (let i = 0; i < 28; i++) { const an = i / 28 * Math.PI * 2, q = g.P(x + Math.cos(an) * rad, y + Math.sin(an) * rad, 6); pts.push(`${f1(q[0])},${f1(q[1])}`); }
  return `<polygon points="${pts.join(' ')}" fill="none" stroke="${colour}" stroke-width="${f1(3 * (1 - a) + .5)}" opacity="${f1(1 - a)}" pointer-events="none"/>`;
}
function scraps(g: Pen, x: number, y: number, a: number): string {
  let o = '';
  for (let i = 0; i < 10; i++) {
    const an = i * 2.4, v = .35 + (i % 3) * .18, pt = g.P(x + Math.cos(an) * v * a, y + Math.sin(an) * v * a, 30 + 50 * a - 85 * a * a + (i % 4) * 4);
    o += `<rect x="${f1(pt[0] - 3)}" y="${f1(pt[1] - 2)}" width="6" height="4" fill="${i % 2 ? '#F9A8D4' : '#DB2777'}" opacity="${f1(1 - a)}" transform="rotate(${f1(i * 40 + a * 400)} ${f1(pt[0])} ${f1(pt[1])})" pointer-events="none"/>`;
  }
  return o;
}

/** The floating labels, rings and scraps at run time `now`. */
function overlayAt(g: Pen, p: Playback, level: ShippedLevel, now: number): string {
  let o = '';
  const fx = (e: PlaybackEvent, dur: number, draw: (a: number) => string) => {
    const a = age(now, e.t, dur);
    if (a !== null && a < 1) o += draw(a);
  };
  for (const e of p.events) {
    if (e.t > now) break;
    switch (e.kind) {
      case 'sent': {
        const model = modelForTier(level.requests[e.request]!.tier).id;
        fx(e, 1.7, a => ring(g, e.x + .5, e.y + .5, MODEL_COLOUR[model], a));
        break;
      }
      case 'masked':
        if (e.masked.length) {
          fx(e, 2, a => scraps(g, e.x + .5, e.y + .5, a));
          fx(e, 2.8, a => float(g, e.x + .5, e.y + .5, 44, OUTCOME_TEXT.masked(e.masked), '#9D174D', a));
        }
        break;
      case 'charged': {
        fx(e, 2.8, a => float(g, e.x + .5, e.y + .5, 50, OUTCOME_TEXT.charged(e.cost), '#27272A', a));
        fx(e, 1.8, a => ring(g, e.x + .5, e.y + .5, MODEL_COLOUR[e.model], a));
        break;
      }
      case 'answered': fx(e, 2.6, a => float(g, e.x + .5, e.y + .5, 66, OUTCOME_TEXT.answered, '#15803D', a)); break;
      case 'blocked':
        fx(e, 3.3, a => float(g, e.x + .5, e.y + .5, 30, OUTCOME_TEXT.blocked, '#9F0712', a));
        fx(e, 1.8, a => ring(g, e.x + .5, e.y + .5, '#DC2626', a));
        break;
      default: break;
    }
  }
  return o;
}

function spritesAt(p: Playback, level: ShippedLevel, now: number): RequestSprite[] {
  const out: RequestSprite[] = [];
  level.requests.forEach((req, id) => {
    const pose = requestAt(p, id, now);
    if (!pose) return;
    // A masked request leaves the tunnel without its PII tag, wearing the Mask's pink sticker instead.
    const masked = p.events.some(e => e.kind === 'masked' && e.request === id && e.masked.length && now >= e.t + 1);
    out.push({
      n: id + 1, model: modelForTier(req.tier).id, safety: masked ? 'clean' : req.safety, masked,
      x: pose.x, y: pose.y, scale: pose.scale, lift: pose.lift, failed: pose.failed,
    });
  });
  return out;
}

/** Confetti in the board's palette: chartreuse pivot, the three model colours, Mask pink, star gold. */
const CONFETTI = ['#FBFF81', '#C5603F', '#121214', '#0B8A6B', '#F9A8D4', '#E0A800'];
const PIECES = 44;

/**
 * The win's burst: a flash and two rings behind the win card, then confetti thrown up from it and
 * falling over the board. Pure CSS, laid out from each piece's index so every win looks the same.
 * It never takes a click.
 */
function Celebration() {
  const bits = Array.from({ length: PIECES }, (_, i) => {
    // A golden-angle fan spreads the pieces evenly without randomness.
    const an = i * 137.5 * Math.PI / 180, r = (i * 7919) % 97 / 97;
    const style = {
      '--c': CONFETTI[i % CONFETTI.length], '--dx': `${(Math.cos(an) * (120 + r * 260)).toFixed(0)}px`,
      '--up': `${-(70 + (i * 53) % 110)}px`, '--fall': `${(320 + r * 220).toFixed(0)}px`,
      '--spin': `${(i % 2 ? 1 : -1) * (360 + (i * 41) % 540)}deg`,
      '--delay': `${((i % 6) * .05).toFixed(2)}s`, '--dur': `${(2.1 + r * 1.1).toFixed(2)}s`,
    } as Record<string, string>;
    const shape = i % 5 === 0 ? 'star' : i % 3 === 0 ? 'dot' : 'strip';
    return <span key={i} data-confetti class={`win-bit win-bit-${shape}`} style={style}>{shape === 'star' ? '★' : null}</span>;
  });
  return (
    <div class="win-celebration" data-testid="win-celebration" aria-hidden="true">
      <span class="win-flash" />
      <span class="win-ring" />
      <span class="win-ring win-ring-2" />
      {bits}
    </div>
  );
}

const prefersStill = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The celebration (left out under reduced motion) and the success toast. */
function WinCelebration() {
  const [still] = useState(prefersStill);
  return (
    <>
      {!still && <Celebration />}
      <div class="win-toast" data-testid="win-toast" role="status">Level solved. Every request resolved.</div>
    </>
  );
}

export function Run({ level, board, onNext, onComplete }: Props) {
  const run = useRunning();
  const active = run.phase !== 'planning';

  useEffect(() => {
    if (!board || !active) return;
    let last: number | null = null;
    const models = [...new Set([...level.models.map(m => m.model), ...(level.virtualModels ?? []).flatMap(v => [v.primary, v.fallback])])];
    const stopFrame = board.onFrame(now => {
      running.advance(last === null ? 0 : Math.min(100, now - last));
      last = now;
      const p = running.get().playback, t = running.now();
      if (!p) return;
      const tick = Math.min(Math.floor(t), p.end);
      board.setRequests(failureSprites(p, spritesAt(p, level, t), t));
      board.setMotion(motionAt(p, frozenAt(p, t)));
      board.setSpotlight(spotlightAt(p, t));
      board.setShake(p.final.status === 'failed' ? shakeAt(t - p.end) : 0);
      board.setDown(models.filter(m => isDown(level, m, tick)));
    });
    const stopOverlay = board.addOverlay(g => {
      const p = running.get().playback;
      if (!p) return '';
      // A failed run freezes: its labels go with the dim.
      const t = running.now();
      return frozenAt(p, t) < t ? '' : overlayAt(g, p, level, t);
    });
    return () => {
      stopFrame(); stopOverlay();
      board.setRequests([]); board.setMotion(new Map()); board.setDown([]); board.setSpotlight(null); board.setShake(0);
    };
  }, [board, active, level]);

  if (run.phase === 'failed' && run.playback) return <FailureCard playback={run.playback} />;
  if (run.phase !== 'won' || !run.playback?.final.score) return null;
  const score = run.playback.final.score;
  return (
    <>
      <WinCelebration />
      <div class="win-card" role="dialog" aria-label="Level solved">
        <div class="win-stars" role="img" aria-label={`${score.stars} of 3 stars`}>
          {[0, 1, 2].map(i => <span key={i} class={i < score.stars ? 'win-star win-star-on' : 'win-star'}>★</span>)}
        </div>
        <h2 class="win-title">Level solved</h2>
        <ul class="win-lines">
          <li><span>Solved</span><span class="win-star-mark">★</span></li>
          <li><span>Spend <span class="mono">${score.cost}</span>, target <span class="mono">${level.stars.cost}</span></span>
            <span class="win-star-mark">{score.costStar ? '★' : '☆'}</span></li>
          <li><span>Latency <span class="mono">{score.latency}t</span>, target <span class="mono">{level.stars.latency}t</span></span>
            <span class="win-star-mark">{score.latencyStar ? '★' : '☆'}</span></li>
        </ul>
        <div class="win-actions">
          <button type="button" onClick={() => running.back()}>Back to planning</button>
          {onNext && <button type="button" class="win-next" onClick={onNext}>Next level</button>}
          {onComplete && <button type="button" class="win-next" onClick={onComplete}>Campaign complete</button>}
        </div>
      </div>
    </>
  );
}
