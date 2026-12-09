// Placeholder for a level. The Langfuse product chrome (#28) and the board (#29) replace the body.
import type { ShippedLevel } from '../levels.ts';

type Props = { level: ShippedLevel; onExit: () => void };

export function LevelScreen({ level, onExit }: Props) {
  return (
    <main class="level">
      <p class="level-number">Level {level.id}</p>
      <h1>{level.name}</h1>
      <p>The board for this level isn't built yet.</p>
      <button type="button" onClick={onExit}>Back to title</button>
    </main>
  );
}
