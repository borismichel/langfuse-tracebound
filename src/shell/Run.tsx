// A run on the board: each frame moves the run clock on and draws the requests, the pieces'
// motion (desk flash, Mask roof, cap jump and bob, Block glow, pivot swing), the outage look and
// the floating labels, all from the playback (spec: Board, art and motion → Motion). Then the win
// card with its confetti and success toast, or a failed run's board effects and failure card
// (src/shell/Failure.tsx).
import { useEffect, useState } from 'preact/hooks';
import type { Board } from '../board/board.ts';
import type { ModelId } from '../sim/level.gen.ts';
import type { Playback } from '../sim/playback.ts';
import type { ShippedLevel } from './levels.ts';
import { FailureCard, failureSprites, frozenAt, shakeAt, spotlightAt } from './Failure.tsx';
import { isDown, motionAt, overlayAt, spritesAt } from './runMotion.ts';
import { OUTCOME_TEXT } from './outcomes.ts';
import { running, useRunning } from './running.ts';
import './run.css';

type Props = { level: ShippedLevel; board: Board | null; onNext?: () => void; onComplete?: () => void };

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
