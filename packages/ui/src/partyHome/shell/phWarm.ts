/**
 * WARM THE PAGE CHUNKS on idle: the shell's pages load lazily, so a first visit would otherwise show
 * empty backdrop while its chunk arrives. One module per idle slot, after the home has settled. A glob, so it covers
 * whichever pages this build has.
 */
const PAGES: Record<string, () => Promise<unknown>> = import.meta.glob(['./PhPageChrome.tsx', './PhBookNav.tsx', '../pages/**/*Ph.tsx', '../pages/Ph*.tsx', '../pages/**/Ph*.tsx', '../../progression/ph/*Ph.tsx', '!**/*.test.tsx']);

/** The page is gone (a test environment torn down mid-load): the chain ends instead of asking for another slot or load. */
const gone = (): boolean => typeof window === 'undefined';

let warmed = false;
export function warmPhPages(pages: Record<string, () => Promise<unknown>> = PAGES): void {
  if (warmed) return;
  warmed = true;
  const queue = Object.values(pages);
  const idle = (fn: () => void): void => { if (gone()) return; if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 2000 }); else setTimeout(fn, 200); };
  const next = (): void => {
    if (gone()) return;
    const load = queue.shift();
    if (!load) return;
    void load().catch(() => undefined).finally(() => idle(next));
  };
  idle(next);
}
