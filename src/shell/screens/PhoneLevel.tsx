// A level on a phone (a window 760px wide or narrower). The board stays whole and the panels shrink
// to peek cards: the newest chat floats under the top bar, and the followed trace floats folded
// above the dock. Tapping a peek card opens its full panel over the board; ✕ or Escape closes it.
// The dock holds the piece list (shapes and counts only) and Run, at the same height. The request
// timeline and trace panel are the same components as on a wide screen, so chats and traces behave
// alike; only where they live changes.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { ShippedLevel } from '../levels.ts';
import { RequestTimeline } from '../RequestTimeline.tsx';
import { RunControls, RunGauges } from '../RunBar.tsx';
import { useRunning } from '../running.ts';
import { TracePanel } from '../slots/TracePanel.tsx';
import { LevelMenu } from './LevelScreen.tsx';
import '../phone.css';

/** The widest window that gets the phone layout. */
export const PHONE_MAX_PX = 760;

/** Whether the window is phone-sized, following it as it resizes or turns. */
export function usePhone(): boolean {
  const query = `(max-width: ${PHONE_MAX_PX}px)`;
  const [phone, setPhone] = useState(() => typeof matchMedia === 'function' && matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query), on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return phone;
}

type Props = {
  level: ShippedLevel;
  levels: readonly ShippedLevel[];
  onPlay: (id: number) => void;
  onExit: () => void;
  onHowToPlay: () => void;
  /** The board slot, with the building and the run in it. */
  stage: ComponentChildren;
};

export function PhoneLevel({ level, levels, onPlay, onExit, onHowToPlay, stage }: Props) {
  const planning = useRunning().phase === 'planning';
  const [open, setOpen] = useState<null | 'requests' | 'traces'>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [open]);
  return (
    <div class="phone" data-open={open ?? 'none'}>
      {stage}
      <header class="topbar phone-topbar">
        <div class="phone-topbar-row">
          <LevelMenu level={level} levels={levels} onPlay={onPlay} onExit={onExit} />
          <div class="topbar-title"><span class="topbar-level">Level <span class="mono">{level.id}</span></span><h1>{level.name}</h1></div>
          <button type="button" class="topbar-icon" aria-label="How to play" title="How to play" disabled={!level.deck || !planning} onClick={onHowToPlay}>?</button>
        </div>
        <div class="topbar-gauges phone-gauges"><RunGauges level={level} /></div>
      </header>
      <div class="peek-card peek-requests" data-testid="peek-requests" onClick={() => !open && setOpen('requests')}>
        <RequestTimeline level={level} />
        {!open && <span class="peek-more">All requests ›</span>}
      </div>
      <div class="peek-card peek-traces" data-testid="peek-traces" onClick={() => !open && setOpen('traces')}>
        <TracePanel level={level} />
        {!open && <span class="peek-more">All traces ›</span>}
      </div>
      {open && <button type="button" class="peek-close" onClick={() => setOpen(null)} aria-label="Close">✕</button>}
      <div class="phone-run"><RunControls /></div>
    </div>
  );
}
