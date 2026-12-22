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

let keptFrame: number | undefined;
const kept = new Map<string, UnitFrameRead | null>();

function measure(selector: string): UnitFrameRead | null {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  const boxes = new Map<string, UnitElementLike | null>();
  const part = (sel: string): UnitElementLike | null => {
    const kept = boxes.get(sel);
    if (kept !== undefined) return kept;
    const r = el.querySelector(sel)?.getBoundingClientRect();
    const box: UnitElementLike | null = r ? { getBoundingClientRect: () => r, querySelector: () => null } : null;
    boxes.set(sel, box);
    return box;
  };
  return { el, rect, parts: { getBoundingClientRect: () => rect, querySelector: part } };
}

export function unitFrameRead(selector: string, frame: number | undefined): UnitFrameRead | null {
  if (frame === undefined) return measure(selector);
  if (frame !== keptFrame) {
    kept.clear();
    keptFrame = frame;
  }
  let read = kept.get(selector);
  if (read === undefined) {
    read = measure(selector);
    kept.set(selector, read);
  }
  return read;
}

/** Drop the kept boxes, so a finished fight's cards are not held until the next effect. */
export function clearUnitFrameReads(): void {
  kept.clear();
  keptFrame = undefined;
}
