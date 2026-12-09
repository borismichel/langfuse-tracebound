// A level inside the Langfuse product chrome, in planning: the campaign sidebar, the top bar
// chips, the incoming-request panel, the board slot and the trace panel.
import { useState } from 'preact/hooks';
import type { Board } from '../../board/board.ts';
import type { Outage } from '../../sim/level.gen.ts';
import { MODELS } from '../../sim/models.ts';
import { BestStars } from '../BestStars.tsx';
import { Building } from '../Building.tsx';
import type { ShippedLevel } from '../levels.ts';
import { ModelLogo } from '../models.tsx';
import { useProgress } from '../progress.ts';
import { RequestList } from '../RequestList.tsx';
import { BoardSlot } from '../slots/BoardSlot.tsx';
import { TracePanel } from '../slots/TracePanel.tsx';

type Props = {
  level: ShippedLevel;
  levels: readonly ShippedLevel[];
  onPlay: (id: number) => void;
  onExit: () => void;
};

/** The planning chip for an outage. `to` is exclusive, so the last down tick is `to - 1`. */
export function outageChipText(o: Outage): string {
  const name = MODELS[o.model].name;
  return o.to === undefined ? `${name} down from t${o.from}` : `${name} down t${o.from}–t${o.to - 1}`;
}

export function LevelScreen({ level, levels, onPlay, onExit }: Props) {
  const progress = useProgress();
  const [board, setBoard] = useState<Board | null>(null);
  return (
    <div class="product">
      <aside class="sidebar" aria-label="Campaign">
        <button type="button" class="sidebar-brand" onClick={onExit}>Back to title</button>
        <ol class="sidebar-levels">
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
      </aside>

      <div class="workspace">
        <header class="topbar">
          <div class="topbar-title">
            <span class="topbar-level">Level <span class="mono">{level.id}</span></span>
            <h1>{level.name}</h1>
          </div>
          <div class="topbar-chips">
            <span class="chip" data-testid="tick-chip">Tick <span class="mono">t0</span></span>
            <span class="chip" data-testid="budget-chip">Budget <span class="mono">$0</span> of <span class="mono">${level.keyBudget}</span></span>
            <span class="chip" data-testid="resolved-chip">
              Resolved <span class="mono">0</span> of <span class="mono">{level.requests.length}</span>
            </span>
            {(level.outages ?? []).map((o, i) => (
              <span key={i} class="chip chip-outage" data-testid="outage-chip">
                <ModelLogo model={o.model} size={12} />{outageChipText(o)}
              </span>
            ))}
          </div>
          <button type="button" class="topbar-button" disabled title="Briefing decks aren't built yet">How to play</button>
        </header>

        <div class="planning">
          <RequestList level={level} />
          <BoardSlot level={level} onBoard={setBoard}><Building level={level} board={board} /></BoardSlot>
          <TracePanel level={level} />
        </div>
      </div>
    </div>
  );
}
