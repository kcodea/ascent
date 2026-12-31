/**
 * THREE BECOME ONE (R-FX-TRIPLE-BRAID-01): what plays when copies combine into a Gilded card. Mike's build "Ribbon and vapor", locked
 * 2026-12-30, in place of the `gild-trail` def of 2026-09-24 (which the Ancients' pick still uses). `gildTrailSources.ts` says where the
 * copies stood, `gildBraid/` draws and sounds it.
 */
import { playBraid } from './gildBraid/braidFx';
import type { GildSource } from './gildTrailSources';

const calm = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/**
 * Bring `sources` together into `card`, the real Gilded card, which is out of sight until they meet. `index`: which set of the same action
 * this is; each waits a moment for the one before. False when nothing is drawn (reduced motion, no renderer): the card simply shows.
 */
export function playGildTrail(sources: readonly GildSource[], card: HTMLElement, index = 0): boolean {
  if (typeof window === 'undefined' || !sources.length || calm()) return false;
  return playBraid(sources, card, { index });
}
