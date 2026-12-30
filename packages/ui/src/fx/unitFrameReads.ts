import { offSpot } from '../landingSpot';
import type { UnitElementLike } from './anchorParts';

/**
 * One reading of each card per frame, shared by every effect that rides it (R-PERF-FX-SHARED-READS-01).
 *
 * A play that follows a moving card needs that card's live box every frame. Each play used to look its cards up and
 * measure them itself, so ten effects on two cards cost twenty lookups and twenty layout reads a frame, and a `react`
 * layer writing styles between two of them made the browser redo layout each time. The first play to ask in a frame
 * pays; the rest get the same answer.
 *
 * `frame` is the overlay's frame number (`pixiFx.frameId()`). Undefined = no clock to key on, so nothing is kept.
 */
export interface UnitFrameRead {
  el: HTMLElement;
  rect: DOMRect;
  /** The unit as `readUnitPartPoints` reads it: its box and each part's box are measured once, on first ask. */
  parts: UnitElementLike;
}

interface Kept {
  read: UnitFrameRead | null;
  /** Asked for in this frame (not only measured ahead). */
  used: boolean;
  /** The parts asked for in this frame. */
  parts: Set<string>;
}

let keptFrame: number | undefined;
let kept = new Map<string, Kept>();

function measure(selector: string, asked?: Set<string>): UnitFrameRead | null {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return null;
  const off = offSpot(el), stood = (r: DOMRect): DOMRect => (off.x === 0 && off.y === 0 ? r : new DOMRect(r.left + off.x, r.top + off.y, r.width, r.height));
  const rect = stood(el.getBoundingClientRect());
  const boxes = new Map<string, UnitElementLike | null>();
  const part = (sel: string): UnitElementLike | null => {
    asked?.add(sel);
    const kept = boxes.get(sel);
    if (kept !== undefined) return kept;
    const at = el.querySelector(sel)?.getBoundingClientRect(), r = at && stood(at);
    const box: UnitElementLike | null = r ? { getBoundingClientRect: () => r, querySelector: () => null } : null;
    boxes.set(sel, box);
    return box;
  };
  return { el, rect, parts: { getBoundingClientRect: () => rect, querySelector: part } };
}

/**
 * A new frame: measure every card and part the last frame's effects used, in one go, before any of this frame's
 * effects moves something (R-PERF-FX-READS-FIRST-01). Measured one at a time between those moves, each card made the
 * browser lay the page out again. A card nobody asked for last frame is let go.
 */
function startFrame(): void {
  const last = kept;
  kept = new Map();
  for (const [selector, k] of last) {
    if (!k.used) continue;
    const parts = new Set<string>();
    const read = measure(selector, parts);
    if (read) for (const sel of k.parts) read.parts.querySelector(sel);
    parts.clear();
    kept.set(selector, { read, used: false, parts });
  }
}

export function unitFrameRead(selector: string, frame: number | undefined): UnitFrameRead | null {
  if (frame === undefined) return measure(selector);
  if (frame !== keptFrame) {
    keptFrame = frame;
    startFrame();
  }
  let k = kept.get(selector);
  if (!k) {
    const parts = new Set<string>();
    k = { read: measure(selector, parts), used: true, parts };
    kept.set(selector, k);
  }
  k.used = true;
  return k.read;
}

/** Drop the kept boxes, so a finished fight's cards are not held until the next effect. */
export function clearUnitFrameReads(): void {
  kept.clear();
  keptFrame = undefined;
}
