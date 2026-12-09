// Title screen: the Langfuse wordmark, the version, and the level select. Every level is open
// and shows its best stars.
import wordmark from '../../assets/logos/langfuse-by-clickhouse.svg?raw';
import { BestStars } from '../BestStars.tsx';
import type { ShippedLevel } from '../levels.ts';
import { useProgress } from '../progress.ts';

type Props = { levels: readonly ShippedLevel[]; onPlay: (id: number) => void };

export function TitleScreen({ levels, onPlay }: Props) {
  const progress = useProgress();
  return (
    <main class="title">
      <div class="title-brand" role="img" aria-label="Langfuse by ClickHouse"
        dangerouslySetInnerHTML={{ __html: wordmark }} />
      <h1 class="title-name">Tracebound</h1>
      <p class="title-version" data-testid="version">{__TRACEBOUND_VERSION__}</p>
      <ol class="level-select" aria-label="Level select">
        {levels.map(level => (
          <li key={level.id}>
            <button type="button" class="level-select-item" onClick={() => onPlay(level.id)}>
              <span class="level-select-number">{String(level.id).padStart(2, '0')}</span>
              <span class="level-select-name">{level.name}</span>
              <BestStars stars={progress.get(level.id).stars} />
            </button>
          </li>
        ))}
      </ol>
    </main>
  );
}
