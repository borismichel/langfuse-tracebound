// Building the board in planning: the piece list card, drag-to-place, the piece bubbles a click on
// an empty tile opens, click to rotate or flip a starting branch, drag a placed piece to move it,
// strokes that lay links along a drag, right-click to remove, refusals, undo/redo and Reset. The rules are the sim's
// (src/sim/build.ts); this file turns pointer and key input into those edits and their feedback.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Board, Grab, Tile } from '../board/board.ts';
import { canDrawFrom, clickPiece, drawLinks, fitPiece, flipBranch, movePiece, piecesLeft, placePiece, removePiece, SHAPES, BUILD_MSG, type Edit, type Shape } from '../sim/build.ts';
import { levelCells, tileKey } from '../sim/sim.ts';
import type { Piece } from '../sim/level.gen.ts';
import { building, useBuilding } from './building.ts';
import type { ShippedLevel } from './levels.ts';
import './building.css';

type Props = { level: ShippedLevel; board: Board | null };

const RED = '#DC2626';
const SHAKE_MS = 450, RING_MS = 1200, TOAST_MS = 2200, FLOAT_MS = 1400;

// ── The piece list's small tiles, drawn in the board's default view ──
// Sides: N upper-right, E lower-right, S lower-left, W upper-left.
const M = [[33, 10.5], [33, 19.5], [15, 19.5], [15, 10.5]] as const;
const C = [24, 15] as const;
const seg = (a: number, b: number) => (a % 2 !== b % 2 ? `M${M[a]} Q${C} ${M[b]}` : `M${M[a]} L${M[b]}`);
const INK: Record<Shape, string> = {
  straight: `<path d="${seg(3, 1)}" stroke="#222220" stroke-width="3.6" fill="none"/>`,
  curve: `<path d="${seg(3, 2)}" stroke="#222220" stroke-width="3.6" fill="none"/>`,
  junction: `<path d="${seg(3, 2)}" stroke="#B4B4AE" stroke-width="2.4" stroke-dasharray="1 3.5" stroke-linecap="round" fill="none"/>`
    + `<path d="${seg(3, 1)}" stroke="#222220" stroke-width="3.6" fill="none"/>`
    + `<circle cx="24" cy="15" r="3.2" fill="#FBFF81" stroke="#222220" stroke-width="1"/>`,
};
const icon = (shape: Shape, w: number) => `<svg width="${w}" height="${w * 31 / 48}" viewBox="0 0 48 31" aria-hidden="true">`
  + `<polygon points="6,15 24,24 24,28 6,19" fill="#DEDED9" stroke="#A8A8A2" stroke-width=".6"/>`
  + `<polygon points="24,24 42,15 42,19 24,28" fill="#EFEFEB" stroke="#A8A8A2" stroke-width=".6"/>`
  + `<polygon points="24,6 42,15 24,24 6,15" fill="#fff" stroke="#A8A8A2" stroke-width=".7"/>${INK[shape]}</svg>`;

type Float = { x: number; y: number; text: string; t0: number };
type Drag = { shape: Shape; x: number; y: number; over: boolean };

export function Building({ level, board }: Props) {
  const state = useBuilding();
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  // The latest values, for the board's and the document's listeners.
  const live = useRef({ level, board, state });
  live.current = { level, board, state };

  useEffect(() => { building.start(level.id); }, [level]);
  useEffect(() => { board?.setBuild(state.build); }, [board, state.build]);

  // ── Feedback: toast, refusal (shake and red ring), floating "+1 <shape>" ──
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };
  useEffect(() => () => { for (const t of timers.current) clearTimeout(t); }, []);

  const say = (text: string) => {
    setToast(t => ({ text, n: (t?.n ?? 0) + 1 }));
  };
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(t => (t?.n === toast.n ? null : t)), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  const refuse = (message: string, tile: Tile | null) => {
    say(message);
    const b = live.current.board;
    if (!b || !tile) return;
    b.setMarks([{ ...tile, colour: RED }]);
    later(() => b.setMarks([]), RING_MS);
    const t0 = performance.now();
    const stop = b.onFrame(now => {
      const a = Math.min(1, (now - t0) / SHAKE_MS);
      b.setShake(a >= 1 ? 0 : Math.sin(a * 30) * 6 * (1 - a));
      if (a >= 1) stop();
    });
  };

  const floats = useRef<Float[]>([]);
  useEffect(() => {
    if (!board) return;
    return board.addOverlay((g, now) => floats.current.map(f => {
      const a = Math.min(1, (now - f.t0) / FLOAT_MS), [px, py] = g.P(f.x + .5, f.y + .5, 12);
      return `<text data-float="${tileKey(f.x, f.y)}" x="${px.toFixed(1)}" y="${(py - 28 * a).toFixed(1)}" text-anchor="middle" `
        + `font-family="IBM Plex Mono, monospace" font-size="13" font-weight="500" fill="#52525B" opacity="${(1 - a * a).toFixed(2)}" pointer-events="none">${f.text}</text>`;
    }).join(''));
  }, [board]);
  const float = (tile: Tile, text: string) => {
    const b = live.current.board;
    if (!b) return;
    const f: Float = { ...tile, text, t0: performance.now() };
    floats.current = [...floats.current, f];
    const stop = b.onFrame(now => {
      if (now - f.t0 < FLOAT_MS) return;
      floats.current = floats.current.filter(q => q !== f);
      stop();
    });
  };

  /** Commit an edit, or show why it was refused. */
  const apply = (edit: Edit | null, tile: Tile | null) => {
    if (!edit) return;
    if (edit.kind === 'refused') { refuse(edit.refusal.message, edit.refusal.kind === 'offBoard' ? null : tile); return; }
    building.commit(edit.build);
    if (edit.kind === 'removed' && tile) float(tile, `+1 ${edit.freed}`);
  };

  // ── Piece bubbles: a click on an empty tile offers each shape beside it ──
  const [pick, setPick] = useState<{ tile: Tile; x: number; y: number } | null>(null);
  const isFree = (t: Tile) => {
    const { level, state } = live.current;
    return t.x >= 0 && t.y >= 0 && t.x < level.grid.w && t.y < level.grid.h
      && !levelCells(level).has(tileKey(t.x, t.y)) && !state.build.pieces.some(p => p.x === t.x && p.y === t.y);
  };
  useEffect(() => { if (state.locked) setPick(null); }, [state.locked]);
  // Listening from mount, so the bubbles close even on a key or press straight after they open.
  useEffect(() => {
    const close = () => setPick(null);
    const onDown = (e: PointerEvent) => { if (!(e.target as Element | null)?.closest?.('.piece-bubbles')) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('wheel', close, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('wheel', close, true);
      document.removeEventListener('keydown', onKey);
    };
  }, []);
  const choose = (shape: Shape) => {
    const { level, state } = live.current;
    if (!pick || state.locked) return;
    if (piecesLeft(level, state.build)[shape] <= 0) { say(BUILD_MSG.exhausted(shape)); return; }
    setPick(null);
    apply(placePiece(level, state.build, shape, pick.tile.x, pick.tile.y), pick.tile);
  };

  // ── Clicks on the board: open the bubbles, rotate, flip a starting branch, remove ──
  useEffect(() => {
    if (!board) return;
    return board.onClick(({ tile, pivot, button }) => {
      const { level, state } = live.current;
      if (state.locked) return;
      if (pivot && button === 0) { apply(flipBranch(level, state.build, pivot.x, pivot.y), pivot); return; }
      if (!tile) return;
      if (button === 0 && isFree(tile)) setPick({ tile, ...board.tilePoint(tile) });
      else if (button === 0) apply(clickPiece(level, state.build, tile.x, tile.y), tile);
      else if (button === 2) apply(removePiece(level, state.build, tile.x, tile.y), tile);
    });
  }, [board]);

  // ── A stroke: a drag from a desk, or from an empty tile an open end points into, lays links ──
  /**
   * The board shows the stroke as it grows, without committing it; letting go commits it as one
   * undo step. Going back over the stroke takes its last tile up again. The sim's `drawLinks`
   * decides what each tile gets and where the stroke stops.
   */
  const strokeFrom = (b: Board, from: Tile): Grab => {
    let path: Tile[] = [from];
    let stroke = drawLinks(live.current.level, live.current.state.build, path);
    let said = '';
    const same = (p: Tile | undefined, q: Tile) => !!p && p.x === q.x && p.y === q.y;
    /** Walk the path to `to` one tile at a time, so a fast pointer never skips a tile. */
    const extend = (to: Tile) => {
      for (let n = 0; n < 64; n++) {
        const at = path[path.length - 1]!;
        if (same(at, to)) return;
        const dx = to.x - at.x, dy = to.y - at.y;
        const next = Math.abs(dx) >= Math.abs(dy) ? { x: at.x + Math.sign(dx), y: at.y } : { x: at.x, y: at.y + Math.sign(dy) };
        if (path.length > 1 && same(path[path.length - 2], next)) path = path.slice(0, -1);
        else if (path.some(p => same(p, next))) return;
        else path = [...path, next];
      }
    };
    const redraw = () => {
      const { level, state } = live.current;
      stroke = drawLinks(level, state.build, path);
      if (stroke.reach < path.length) path = path.slice(0, Math.max(1, stroke.reach));
      b.setBuild(stroke.build);
      const r = stroke.refusal, key = r ? `${tileKey(r.tile.x, r.tile.y)} ${r.refusal.kind}` : '';
      if (r && key !== said) refuse(r.refusal.message, r.tile);
      said = key;
    };
    const restore = () => b.setBuild(live.current.state.build);
    const move = (cx: number, cy: number) => {
      const t = b.tileAt(cx, cy);
      if (!t || live.current.state.locked) return;
      extend(t);
      redraw();
    };
    return {
      cursor: 'crosshair',
      move,
      drop(cx, cy) {
        move(cx, cy);
        if (live.current.state.locked || !stroke.laid.length) { restore(); return; }
        building.commit(stroke.build);
      },
      cancel: restore,
    };
  };

  // ── The stroke hint: over a tile a stroke can start from, a faint first link and the crosshair ──
  const hovered = useRef<Tile | null>(null);
  const hintAt = (t: Tile | null): Piece | null => {
    const { level, state } = live.current;
    if (!t || state.locked || !canDrawFrom(level, state.build, t)) return null;
    if (levelCells(level).get(tileKey(t.x, t.y))?.kind !== 'user') return drawLinks(level, state.build, [t]).laid[0] ?? null;
    // From a desk, the first link goes on the tile in front of it: the one neighbour a stroke lays on.
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
      const laid = drawLinks(level, state.build, [t, { x: t.x + dx, y: t.y + dy }]).laid[0];
      if (laid) return laid;
    }
    return null;
  };
  useEffect(() => {
    if (!board) return;
    return board.onHover(t => { hovered.current = t; board.setHint(pick ? null : hintAt(t)); });
  }, [board, pick]);
  useEffect(() => { board?.setHint(pick ? null : hintAt(hovered.current)); }, [board, state.build, state.locked, pick]);

  // ── Dragging a placed piece to another tile; a locked piece refuses when let go ──
  useEffect(() => {
    if (!board) return;
    return board.onGrab(from => {
      const { level, state } = live.current;
      if (state.locked) return null;
      const cell = levelCells(level).get(tileKey(from.x, from.y));
      const piece = state.build.pieces.find(p => p.x === from.x && p.y === from.y);
      const isLockedPiece = cell?.kind === 'link' || cell?.kind === 'junction';
      if (!piece && !isLockedPiece) return canDrawFrom(level, state.build, from) ? strokeFrom(board, from) : null;
      return {
        move(cx, cy) {
          if (!piece) return;
          const t = board.tileAt(cx, cy);
          board.setPreview(t && isFree(t) ? { ...piece, x: t.x, y: t.y } : null);
        },
        drop(cx, cy) {
          board.setPreview(null);
          const t = tileUnder(cx, cy), { level, state } = live.current;
          if (state.locked || (!t && piece)) return;
          const to = t ?? from;
          apply(movePiece(level, state.build, from, to), piece ? to : from);
        },
        cancel() { board.setPreview(null); },
      };
    });
  }, [board]);

  // ── Ctrl/Cmd+Z undoes, Shift+Ctrl/Cmd+Z redoes ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'z') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      e.preventDefault();
      if (e.shiftKey) building.redo(); else building.undo();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // ── Dragging a shape from the piece list onto the board ──
  /** The board tile under a page point, only where the point is on the board itself (not a card over it). */
  const tileUnder = (x: number, y: number): Tile | null => {
    const b = live.current.board;
    const el = document.elementFromPoint(x, y);
    return b && el?.closest('.board-svg') ? b.tileAt(x, y) : null;
  };
  const left = piecesLeft(level, state.build);
  const press = (shape: Shape) => {
    if (state.locked) return;
    if (left[shape] <= 0) say(BUILD_MSG.exhausted(shape));
  };
  /** Starts a drag. The listeners go on at once, so no early move or release is missed. */
  const grab = (shape: Shape, e: PointerEvent) => {
    if (state.locked || e.button !== 0 || left[shape] <= 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    const cells = levelCells(level);
    const isFree = (t: Tile) => !cells.has(tileKey(t.x, t.y)) && !live.current.state.build.pieces.some(p => p.x === t.x && p.y === t.y);
    const move = (ev: PointerEvent) => {
      const { board, state } = live.current, t = tileUnder(ev.clientX, ev.clientY);
      const p: Piece | null = t && isFree(t) ? fitPiece(level, state.build, shape, t.x, t.y) : null;
      board?.setPreview(p);
      setDrag({ shape, x: ev.clientX, y: ev.clientY, over: t !== null });
    };
    const end = (ev: PointerEvent | null) => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', cancel);
      live.current.board?.setPreview(null);
      setDrag(null);
      const t = ev && tileUnder(ev.clientX, ev.clientY), { state } = live.current;
      if (t && !state.locked) apply(placePiece(level, state.build, shape, t.x, t.y), t);
    };
    const up = (ev: PointerEvent) => end(ev);
    const cancel = () => end(null);
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', cancel);
    setDrag({ shape, x: e.clientX, y: e.clientY, over: false });
  };

  return (
    <>
      <section class="piece-list" aria-label="Pieces" data-locked={state.locked ? 'true' : undefined}>
        <h2 class="piece-list-heading">Pieces</h2>
        {SHAPES.map(shape => (
          <button key={shape} type="button" class="piece-row" data-shape={shape}
            aria-label={`${shape}, ${left[shape]} left`} data-empty={left[shape] <= 0 ? 'true' : undefined}
            title={left[shape] > 0 ? 'Drag onto the board' : undefined}
            onPointerDown={e => grab(shape, e)} onClick={() => press(shape)}>
            <span class="piece-icon" dangerouslySetInnerHTML={{ __html: icon(shape, 56) }} />
            <span class="piece-count mono">×{left[shape]}</span>
            <span class="piece-name">{shape}</span>
          </button>
        ))}
        <button type="button" class="piece-reset" disabled={state.locked} onClick={() => building.reset()}>Reset</button>
      </section>
      {pick && (
        <div class="piece-bubbles" role="group" aria-label="Place a piece" style={{ left: `${pick.x}px`, top: `${pick.y}px` }}>
          {SHAPES.map((shape, i) => (
            <button key={shape} type="button" class="piece-bubble" data-shape={shape} style={{ '--i': String(i - 1) }}
              aria-label={`${shape}, ${left[shape]} left`} data-empty={left[shape] <= 0 ? 'true' : undefined}
              title={left[shape] > 0 ? `Place a ${shape}` : undefined} onClick={() => choose(shape)}>
              <span class="piece-icon" dangerouslySetInnerHTML={{ __html: icon(shape, 40) }} />
            </button>
          ))}
        </div>
      )}
      {drag && (
        <div class="piece-ghost" style={{ left: `${drag.x}px`, top: `${drag.y}px`, opacity: drag.over ? '.35' : '.85' }}
          dangerouslySetInnerHTML={{ __html: icon(drag.shape, 64) }} />
      )}
      <div class="board-toast" role="status">
        {toast && <span key={toast.n} class="board-toast-text">{toast.text}</span>}
      </div>
    </>
  );
}
