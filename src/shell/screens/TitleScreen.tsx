// Title screen: the Langfuse wordmark, the name and subtitle, the version, and the level select,
// over a backdrop of routes running in from the edges, with requests travelling along them. Every campaign level is
// open and shows its best stars; the bonus levels follow, open once the player holds enough stars.
import wordmark from '../../assets/logos/langfuse-by-clickhouse.svg?raw';
import { titleBackdrop } from '../titleBackdrop.ts';
import { BestStars } from '../BestStars.tsx';
import { BonusLevels } from '../BonusLevels.tsx';
import type { ShippedLevel } from '../levels.ts';
import { useProgress } from '../progress.ts';

type Props = {
  /** The campaign levels; the bonus levels are listed after them. */
  levels: readonly ShippedLevel[];
  onPlay: (id: number) => void;
};

/** Drawn once: the backdrop never changes. */
const backdrop = titleBackdrop();

export function TitleScreen({ levels, onPlay }: Props) {
  const progress = useProgress();
  return (
    <main class="title">
      <div class="title-board" aria-hidden="true" dangerouslySetInnerHTML={{ __html: backdrop }} />
      <div class="title-brand" role="img" aria-label="Langfuse by ClickHouse"
        dangerouslySetInnerHTML={{ __html: wordmark }} />
      <h1 class="title-name">Tracebound</h1>
      <p class="title-subtitle" data-testid="subtitle">A Langfuse AI Gateway puzzle</p>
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
      <BonusLevels variant="level-select" item={(level, open) => (
        <button type="button" class="level-select-item" disabled={!open} onClick={() => onPlay(level.id)}>
          <span class="level-select-number">{String(level.id).padStart(2, '0')}</span>
          <span class="level-select-name">{level.name}</span>
          <BestStars stars={progress.get(level.id).stars} />
        </button>
      )} />
    </main>
  );
}
