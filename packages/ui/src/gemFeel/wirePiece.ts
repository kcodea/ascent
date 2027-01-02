/**
 * THE WIRING EVERY TACTILE PIECE SHARES (R-GEM-TACTILE-01, R-GLASS-TACTILE-01): the pointer drives the piece's springs, and a frame
 * loop draws it while it moves and stops at rest. `measure` reads layout, and is only called as a movement starts or the size changes.
 */
import type { GemSpring } from './gemSpring';
import { viewerPress } from '../viewerGuard';

/** A press whose stroke started this recently is the one its click belongs to (ms). */
const SAME_PRESS_MS = 600;

export interface Piece {
  /** It can be pressed: it answers the pointer. */
  enabled: boolean;
  /** The pointer is on it. */
  over: boolean;
  /** Start the frame loop, if it is not running. */
  wake: () => void;
  /** Draw it once where it stands (a picture came in, or its size changed). */
  settle: () => void;
  /** Push it in and let it go: a press that came without a pointer (a key, a press cue). Skipped when the pointer just did it. */
  tap: () => void;
  end: () => void;
}

export function wirePiece(btn: HTMLButtonElement, cv: HTMLCanvasElement, spring: GemSpring, { measure, draw, refused }: {
  /** Read the drawn size. False while it has none. */
  measure: () => boolean;
  draw: () => void;
  /** Asked as a press starts: the game will refuse it, so the piece does not go in (R-SHOP-REFUSED-FX-01). */
  refused: () => boolean;
}): Piece {
  let raf = 0, last = 0, gone = false, strokeAt = -1e9;
  const frame = (now: number): void => {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); // (a frame's own time can be before the wake's)
    last = now;
    const more = spring.advance(dt);
    draw();
    if (more) raf = requestAnimationFrame(frame);
  };
  const wake = (): void => {
    if (raf || gone || !measure()) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const settle = (): void => { if (!gone && measure() && !raf) draw(); };
  const me: Piece = {
    enabled: false, over: false, wake, settle,
    tap() {
      if (performance.now() - strokeAt < SAME_PRESS_MS) return;
      strokeAt = performance.now();
      spring.press(); spring.release();
      wake();
    },
    end() {
      gone = true;
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', settle);
      btn.removeEventListener('pointerenter', over);
      btn.removeEventListener('pointerleave', leave);
      btn.removeEventListener('pointerdown', down);
      btn.removeEventListener('pointerup', up);
      btn.removeEventListener('pointercancel', leave);
    },
  };
  const over = (e: PointerEvent): void => { if (e.pointerType === 'touch') return; me.over = true; if (me.enabled) { spring.setHover(true); wake(); } };
  const leave = (): void => { me.over = false; spring.setHover(false); spring.release(); wake(); };
  const down = (e: PointerEvent): void => { if (e.button || !me.enabled || viewerPress(btn) || refused()) return; strokeAt = performance.now(); spring.press(); wake(); };
  const up = (): void => { spring.release(); wake(); };
  btn.addEventListener('pointerenter', over);
  btn.addEventListener('pointerleave', leave);
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', leave);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(settle) : null;
  ro?.observe(cv);
  window.addEventListener('resize', settle);
  return me;
}

/** Tell the piece whether it can be pressed now, and whether the pointer is still on it. */
export function setEnabled(me: Piece, spring: GemSpring, btn: HTMLElement | null, enabled: boolean): void {
  me.enabled = enabled;
  // A disabled button may never report the pointer leaving it, so ask the page where the pointer is as it opens again.
  if (enabled && me.over && !btn?.matches(':hover')) me.over = false;
  spring.setHover(enabled && me.over);
  if (!enabled) spring.release();
}
export const stillMotion = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
