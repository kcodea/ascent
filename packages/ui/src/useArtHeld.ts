import { useEffect, useState } from 'react';
import { artSettled, requestArtList, whenArtReady } from './artPreload';

/**
 * ALL AT ONCE OR NOT YET: true while any of `urls` is still loading, for a set of pictures that should appear together
 * (a stored board, the Collection's grid). They go to the front of the pipe. When they are all here on the first
 * render, which is the usual case, this is false from the start and nothing waits. R-PERF-GAME-ART-HOLD-01.
 * `urls` may be a new array every render: it is compared by content.
 */
export function useArtHeld(urls: readonly string[]): boolean {
  const pending = urls.filter((u) => !artSettled(u));
  const key = pending.join('|');
  const [, bump] = useState(0);
  useEffect(() => {
    if (!key) return;
    let live = true;
    const wait = key.split('|');
    requestArtList(wait, 'now');
    void whenArtReady(wait).then(() => { if (live) bump((n) => n + 1); });
    return () => { live = false; };
  }, [key]);
  return pending.length > 0;
}
