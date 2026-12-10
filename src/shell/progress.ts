// The player's progress, kept in localStorage on this machine only: per level, the best stars,
// the best level clock (with its failed runs), and whether its briefing deck has been seen.
// Nothing here ever leaves the machine. If storage is unavailable, progress lives for the session.
import { useEffect, useState } from 'preact/hooks';

export type Stars = 0 | 1 | 2 | 3;

export interface LevelProgress {
  /** Best stars earned on any win; 0 until cleared. */
  stars: Stars;
  /** Best level clock, in ms, from level load to the first star win; null until cleared. */
  bestMs: number | null;
  /** Failed runs on the way to the best level clock; null until cleared. */
  failedRuns: number | null;
  deckSeen: boolean;
}

/** What localStorage holds under STORAGE_KEY. Bump `version` if the shape ever changes. */
export interface StoredProgress {
  version: 1;
  levels: Record<string, Partial<LevelProgress>>;
}

export const STORAGE_KEY = 'tracebound.progress';

const EMPTY: LevelProgress = { stars: 0, bestMs: null, failedRuns: null, deckSeen: false };

function read(): StoredProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as StoredProgress) : null;
    if (parsed?.version === 1 && parsed.levels && typeof parsed.levels === 'object') return parsed;
  } catch { /* unavailable or corrupt: start fresh */ }
  return { version: 1, levels: {} };
}

let state = read();
const listeners = new Set<() => void>();

function write(levelId: number, next: LevelProgress): void {
  state = { ...state, levels: { ...state.levels, [levelId]: next } };
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* keep it in memory */ }
  for (const l of listeners) l();
}

export const progress = {
  get(levelId: number): LevelProgress {
    return { ...EMPTY, ...state.levels[levelId] };
  },
  /** Records a winning run's stars. Keeps the most seen so far. */
  recordWin(levelId: number, stars: Stars): void {
    const p = progress.get(levelId);
    write(levelId, { ...p, stars: Math.max(p.stars, stars) as Stars });
  },
  /** Records a level clock and its failed runs. Keeps the fastest seen so far, with its failed runs. */
  recordClock(levelId: number, ms: number, failedRuns: number): void {
    const p = progress.get(levelId);
    if (p.bestMs !== null && p.bestMs <= ms) return;
    write(levelId, { ...p, bestMs: ms, failedRuns });
  },
  markDeckSeen(levelId: number): void {
    write(levelId, { ...progress.get(levelId), deckSeen: true });
  },
  /** Calls `fn` after every change. Returns the unsubscribe. */
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

/** Re-renders the calling component whenever progress changes. */
export function useProgress(): typeof progress {
  const [, setVersion] = useState(0);
  useEffect(() => progress.subscribe(() => setVersion(v => v + 1)), []);
  return progress;
}
