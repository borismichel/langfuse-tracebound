// The board's place in the product chrome. The board renderer (src/board/) draws into `host`
// imperatively with its own rAF loop, so its animation never re-renders Preact. Children (the
// piece list, the toast) sit over the board in the same slot.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { createBoard, type Board } from '../../board/board.ts';
import type { ShippedLevel } from '../levels.ts';

type Props = {
  level: ShippedLevel;
  /** Hands the live board to whoever drives it (building, runs); called with null on unmount. */
  onBoard?: (board: Board | null) => void;
  children?: ComponentChildren;
};

export function BoardSlot({ level, onBoard, children }: Props) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const board = createBoard(host.current!, level);
    onBoard?.(board);
    return () => { onBoard?.(null); board.destroy(); };
  }, [level]);
  return (
    <div class="board-slot" data-testid="board-slot" data-level={level.id}>
      <div class="board-host" ref={host} />
      {children}
    </div>
  );
}
