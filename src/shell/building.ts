// The player's board in planning: the sim's Build for the open level, with undo and redo.
// A module store like `progress`: the piece list and the board write to it, and a run reads
// `building.get().build` and hands it to the sim unchanged. `lock()` freezes it during a run.
import { useEffect, useState } from 'preact/hooks';
import type { Build } from '../sim/level.gen.ts';

export type BuildingState = {
  /** The level being built, or null before any level opens. */
  levelId: number | null;
  /** The player's pieces and the starting branches of 🔒 junctions: what `run(level, build)` takes. */
  build: Build;
  /** True during a run: every edit, undo and redo is ignored. */
  locked: boolean;
  canUndo: boolean;
  canRedo: boolean;
};

const EMPTY: Build = { pieces: [] };
let levelId: number | null = null;
let build: Build = EMPTY;
let locked = false;
let undo: Build[] = [];
let redo: Build[] = [];
const listeners = new Set<() => void>();
const notify = () => { for (const l of listeners) l(); };

export const building = {
  get(): BuildingState {
    return { levelId, build, locked, canUndo: undo.length > 0, canRedo: redo.length > 0 };
  },
  /** Opens a level with an empty board and no history. Called when the level screen mounts or changes level. */
  start(id: number): void {
    levelId = id; build = EMPTY; locked = false; undo = []; redo = [];
    notify();
  },
  /** Records one edit as one undo step. */
  commit(next: Build): void {
    if (locked || next === build) return;
    undo.push(build); redo = []; build = next;
    notify();
  },
  undo(): void {
    if (locked || !undo.length) return;
    redo.push(build); build = undo.pop()!;
    notify();
  },
  redo(): void {
    if (locked || !redo.length) return;
    undo.push(build); build = redo.pop()!;
    notify();
  },
  /** Clears the player's pieces and puts 🔒 junctions back on their default branch, as one undoable step. */
  reset(): void {
    if (!build.pieces.length && !build.branches?.length) return;
    building.commit(EMPTY);
  },
  /** Freezes the board for a run. */
  lock(): void { locked = true; notify(); },
  /** Back to planning: the board can be edited again, with its history intact. */
  unlock(): void { locked = false; notify(); },
  /** Calls `fn` after every change. Returns the unsubscribe. */
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

/** The current board state, re-rendering the calling component on every change. */
export function useBuilding(): BuildingState {
  const [state, setState] = useState(building.get);
  useEffect(() => { setState(building.get()); return building.subscribe(() => setState(building.get())); }, []);
  return state;
}
