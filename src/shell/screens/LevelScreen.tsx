// A level: the board fills the window, and everything else floats over it. The top bar (the level
// select menu, the level's name, the gauges, the run controls and How to play) runs along the top,
// the request timeline down the left, the trace panel down the right, and the piece list and the
// board's own controls sit on the board. A phone-sized window gets PhoneLevel instead.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Board } from '../../board/board.ts';
import { BestStars } from '../BestStars.tsx';
import { BonusLevels } from '../BonusLevels.tsx';
import { Building } from '../Building.tsx';
import { Deck } from '../Deck.tsx';
import type { ShippedLevel } from '../levels.ts';
import { useProgress } from '../progress.ts';
import { RequestTimeline } from '../RequestTimeline.tsx';
import { Run } from '../Run.tsx';
import { RunControls, RunGauges } from '../RunBar.tsx';
import { running, useRunning } from '../running.ts';
import { BoardSlot } from '../slots/BoardSlot.tsx';
import { TracePanel } from '../slots/TracePanel.tsx';
import '../level.css';
import { PhoneLevel, usePhone } from './PhoneLevel.tsx';

type Props = {
  level: ShippedLevel;
  /** The campaign levels; the bonus levels are listed after them. */
  levels: readonly ShippedLevel[];
  onPlay: (id: number) => void;
  onExit: () => void;
  /** Opens campaign complete; offered after winning the last campaign level. */
  onComplete: () => void;
};

/** The level select, in a menu from the top bar: the campaign levels, then the bonus levels, each with its best stars, and Back to title. */
export function LevelMenu({ level, levels, onPlay, onExit }: Pick<Props, 'level' | 'levels' | 'onPlay' | 'onExit'>) {
  const progress = useProgress();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  // A press anywhere outside closes it, and so does Escape. A layout effect, so the listeners are
  // in place as soon as the menu shows rather than after the next paint.
  useLayoutEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('pointerdown', away, true);
    addEventListener('keydown', key, true);
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('keydown', key, true); };
  }, [open]);
  return (
    <div class="level-menu" ref={root}>
      <button type="button" class="topbar-icon" aria-expanded={open} aria-label="Levels" title="Levels" onClick={() => setOpen(!open)}>☰</button>
      {open && (
        <div class="level-menu-pop" role="region" aria-label="Level menu">
          <button type="button" class="level-menu-item level-menu-title" onClick={onExit}>Back to title</button>
          <ol class="level-menu-list" aria-label="Campaign levels">
            {levels.map(l => (
              <li key={l.id}>
                <button type="button" class="level-menu-item" aria-current={l.id === level.id ? 'page' : undefined}
                  onClick={() => { setOpen(false); onPlay(l.id); }}>
                  <span class="mono level-menu-number">{String(l.id).padStart(2, '0')}</span>
                  <span class="level-menu-name">{l.name}</span>
                  <BestStars stars={progress.get(l.id).stars} />
                </button>
              </li>
            ))}
          </ol>
          <BonusLevels variant="level-menu" item={(l, unlocked) => (
            <button type="button" class="level-menu-item" disabled={!unlocked} aria-current={l.id === level.id ? 'page' : undefined}
              onClick={() => { setOpen(false); onPlay(l.id); }}>
              <span class="mono level-menu-number">{String(l.id).padStart(2, '0')}</span>
              <span class="level-menu-name">{l.name}</span>
              <BestStars stars={progress.get(l.id).stars} />
            </button>
          )} />
        </div>
      )}
    </div>
  );
}

export function LevelScreen({ level, levels, onPlay, onExit, onComplete }: Props) {
  const progress = useProgress();
  const [board, setBoard] = useState<Board | null>(null);
  useEffect(() => { running.open(level); return () => running.back(); }, [level]);
  // The briefing deck opens the first time a level is played; How to play reopens it in planning.
  const [deckOpen, setDeckOpen] = useState(() => !!level.deck && !progress.get(level.id).deckSeen);
  useEffect(() => { setDeckOpen(!!level.deck && !progress.get(level.id).deckSeen); }, [level]);
  const closeDeck = () => { progress.markDeckSeen(level.id); setDeckOpen(false); };
  const planning = useRunning().phase === 'planning';
  // Next level stays within the campaign or within the bonus levels; only the campaign ends in campaign complete.
  const next = level.bonus ? undefined : levels.find(l => l.id > level.id);
  const complete = next || level.bonus ? undefined : onComplete;
  const deck = deckOpen && level.deck && <Deck key={level.id} level={{ ...level, deck: level.deck }} onClose={closeDeck} />;
  const stage = (
    <BoardSlot level={level} onBoard={setBoard}>
      <Building level={level} board={board} />
      <Run level={level} board={board} onNext={next ? () => onPlay(next.id) : undefined} onComplete={complete} />
    </BoardSlot>
  );
  // A phone-sized window gets the phone layout: the same parts, as peek cards over a whole board.
  const phone = usePhone();
  if (phone) {
    return (
      <div class="level">
        <PhoneLevel level={level} levels={levels} onPlay={onPlay} onExit={onExit} onHowToPlay={() => setDeckOpen(true)} stage={stage} />
        {deck}
      </div>
    );
  }
  return (
    <div class="level">
      {stage}

      <header class="topbar">
        <LevelMenu level={level} levels={levels} onPlay={onPlay} onExit={onExit} />
        <div class="topbar-title">
          <span class="topbar-level">Level <span class="mono">{level.id}</span></span>
          <h1>{level.name}</h1>
        </div>
        <div class="topbar-gauges"><RunGauges level={level} /></div>
        <RunControls />
        <button type="button" class="topbar-button" disabled={!level.deck || !planning}
          title={level.deck ? undefined : 'Nothing new to learn here: this is the final exam'}
          onClick={() => setDeckOpen(true)}>How to play</button>
      </header>

      <RequestTimeline level={level} />
      <TracePanel level={level} />
      {deck}
    </div>
  );
}
