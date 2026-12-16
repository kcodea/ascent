/** The sliding category strip the Collection and Achievements share on a phone (or a short window). */
import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';

/** The shell's compact frame (a phone, or a short window; Title.tsx owns the attribute): the detail is a sheet there. */
const subscribeCompact = (cb: () => void): (() => void) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ph-compact'] });
  return () => mo.disconnect();
};
const readCompact = (): boolean => document.documentElement.hasAttribute('data-ph-compact');

/** COMPACT: the sideways category rail says there is more with an edge fade. Two 1px end markers and an IntersectionObserver
 *  turn each fade on and off, so nothing runs per scroll frame and no layout is read. */
export function useRailEdges(on: boolean): RefObject<HTMLElement> {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const rail = ref.current;
    if (!on || !rail || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) rail.toggleAttribute((e.target as HTMLElement).dataset.edge === 'end' ? 'data-more-r' : 'data-more-l', !e.isIntersecting);
    }, { root: rail });
    rail.querySelectorAll('.phc-railedge').forEach((el) => io.observe(el));
    return () => { io.disconnect(); rail.removeAttribute('data-more-l'); rail.removeAttribute('data-more-r'); };
  }, [on]);
  return ref;
}

export const useCompactShell = (): boolean => useSyncExternalStore(subscribeCompact, readCompact, readCompact);
