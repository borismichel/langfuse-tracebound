// Campaign complete: opens after winning level 10. Each campaign level's level clock and failed runs,
// with "skipped" for levels the player hasn't cleared. Read from progress, on this machine only.
import { BestStars } from '../BestStars.tsx';
import type { ShippedLevel } from '../levels.ts';
import { useProgress } from '../progress.ts';

type Props = { levels: readonly ShippedLevel[]; onExit: () => void };

/** A level clock as m:ss. */
export function formatClock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const failed = (n: number) => `${n} failed ${n === 1 ? 'run' : 'runs'}`;

export function CampaignCompleteScreen({ levels, onExit }: Props) {
  const progress = useProgress();
  return (
    <main class="campaign-complete" aria-label="Campaign complete">
      <h1 class="campaign-complete-title">Campaign complete</h1>
      <table class="campaign-complete-table">
        <thead>
          <tr><th scope="col">Level</th><th scope="col">Stars</th><th scope="col">Time</th><th scope="col">Failed runs</th></tr>
        </thead>
        <tbody>
          {levels.map(l => {
            const p = progress.get(l.id);
            return (
              <tr key={l.id}>
                <th scope="row"><span class="mono campaign-complete-number">{String(l.id).padStart(2, '0')}</span> {l.name}</th>
                <td><BestStars stars={p.stars} /></td>
                <td class="mono" data-testid="level-time">{p.bestMs === null ? 'skipped' : formatClock(p.bestMs)}</td>
                <td class="mono">{p.bestMs === null ? '' : failed(p.failedRuns ?? 0)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button type="button" class="campaign-complete-exit" onClick={onExit}>Back to title</button>
    </main>
  );
}
