// The board's place in the product chrome. The board renderer (#29) mounts here:
// it owns this file and draws into `host` imperatively, outside Preact's re-renders.
import { useRef } from 'preact/hooks';
import type { ShippedLevel } from '../levels.ts';

type Props = { level: ShippedLevel };

export function BoardSlot({ level }: Props) {
  const host = useRef<HTMLDivElement>(null);
  return <div class="board-slot" data-testid="board-slot" data-level={level.id} ref={host} />;
}
