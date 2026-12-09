// Title screen: the Langfuse wordmark, the version, and the level select. Every level is open.
import wordmark from '../../assets/logos/langfuse-by-clickhouse.svg?raw';
import type { ShippedLevel } from '../levels.ts';

type Props = { levels: readonly ShippedLevel[]; onPlay: (id: number) => void };

export function TitleScreen({ levels, onPlay }: Props) {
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
            </button>
          </li>
        ))}
      </ol>
    </main>
  );
}
