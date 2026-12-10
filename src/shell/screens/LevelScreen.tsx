// A level inside the Langfuse product chrome, in planning: the campaign sidebar, the top bar
// chips, the incoming-request panel, the board slot and the trace panel.
import { useEffect, useState } from 'preact/hooks';
import type { Board } from '../../board/board.ts';
import { BestStars } from '../BestStars.tsx';
import { BonusLevels } from '../BonusLevels.tsx';
import { Building } from '../Building.tsx';
import { Deck } from '../Deck.tsx';
import type { ShippedLevel } from '../levels.ts';
import { useProgress } from '../progress.ts';
import { RequestList } from '../RequestList.tsx';
import { Run } from '../Run.tsx';
import { RunChips, RunControls } from '../RunBar.tsx';
import { running, useRunning } from '../running.ts';
import { BoardSlot } from '../slots/BoardSlot.tsx';
import { TracePanel } from '../slots/TracePanel.tsx';

type Props = {
  level: ShippedLevel;
  /** The campaign levels; the bonus levels are listed after them. */
  levels: readonly ShippedLevel[];
  onPlay: (id: number) => void;
  onExit: () => void;
  /** Opens campaign complete; offered after winning the last campaign level. */
  onComplete: () => void;
};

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
  return (
    <div class="product">
      <aside class="sidebar" aria-label="Campaign">
        <button type="button" class="sidebar-brand" onClick={onExit}>Back to title</button>
        <ol class="sidebar-levels" aria-label="Campaign levels">
          {levels.map(l => (
            <li key={l.id}>
              <button type="button" class="sidebar-level" aria-current={l.id === level.id ? 'page' : undefined}
                onClick={() => onPlay(l.id)}>
                <span class="mono sidebar-level-number">{String(l.id).padStart(2, '0')}</span>
                <span class="sidebar-level-name">{l.name}</span>
                <BestStars stars={progress.get(l.id).stars} />
              </button>
            </li>
          ))}
        </ol>
        <BonusLevels variant="sidebar" item={(l, open) => (
          <button type="button" class="sidebar-level" disabled={!open} aria-current={l.id === level.id ? 'page' : undefined}
            onClick={() => onPlay(l.id)}>
            <span class="mono sidebar-level-number">{String(l.id).padStart(2, '0')}</span>
            <span class="sidebar-level-name">{l.name}</span>
            <BestStars stars={progress.get(l.id).stars} />
          </button>
        )} />
      </aside>

      <div class="workspace">
        <header class="topbar">
          <div class="topbar-title">
            <span class="topbar-level">Level <span class="mono">{level.id}</span></span>
            <h1>{level.name}</h1>
          </div>
          <div class="topbar-chips"><RunChips level={level} /></div>
          <RunControls />
          <button type="button" class="topbar-button" disabled={!level.deck || !planning}
            title={level.deck ? undefined : 'Nothing new to learn here: this is the final exam'}
            onClick={() => setDeckOpen(true)}>How to play</button>
        </header>

        <div class="planning">
          <RequestList level={level} />
          <BoardSlot level={level} onBoard={setBoard}>
            <Building level={level} board={board} />
            <Run level={level} board={board} onNext={next ? () => onPlay(next.id) : undefined}
              onComplete={next || level.bonus ? undefined : onComplete} />
          </BoardSlot>
          <TracePanel level={level} />
        </div>
      </div>
      {deckOpen && level.deck && <Deck key={level.id} level={{ ...level, deck: level.deck }} onClose={closeDeck} />}
    </div>
  );
}
