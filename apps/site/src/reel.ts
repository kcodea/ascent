/** A row that scrolls sideways: arrow buttons at each end move it a page at a time; it also drags and swipes natively. */

export interface ReelOptions {
  reducedMotion: boolean;
}

/** How much of the visible row one press of an arrow moves. A little under a full page keeps one item in view. */
const PAGE = 0.8;

/**
 * Wires every `[data-reel]`: its `[data-reel-track]` is the scrolling list, `[data-reel-prev]` / `[data-reel-next]` the
 * arrows. An arrow is disabled when there is nothing left that way, so it never looks pressable at an end.
 */
export function initReels(doc: Document, opts: ReelOptions): void {
  for (const reel of doc.querySelectorAll<HTMLElement>('[data-reel]')) {
    const track = reel.querySelector<HTMLElement>('[data-reel-track]');
    const prev = reel.querySelector<HTMLButtonElement>('[data-reel-prev]');
    const next = reel.querySelector<HTMLButtonElement>('[data-reel-next]');
    if (!track || !prev || !next) continue;

    const sync = (): void => {
      const max = track.scrollWidth - track.clientWidth;
      prev.disabled = track.scrollLeft <= 1;
      next.disabled = track.scrollLeft >= max - 1;
    };
    const page = (dir: 1 | -1): void => {
      track.scrollBy({ left: dir * track.clientWidth * PAGE, behavior: opts.reducedMotion ? 'auto' : 'smooth' });
    };

    prev.addEventListener('click', () => page(-1));
    next.addEventListener('click', () => page(1));
    track.addEventListener('scroll', sync, { passive: true });
    doc.defaultView?.addEventListener('resize', sync);
    sync();
  }
}
