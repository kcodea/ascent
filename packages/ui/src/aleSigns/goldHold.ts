/**
 * THE GOLD COUNTER COUNTS THE COINS IN (R-FX-GOLDEN-ALE-01). A Golden Ale you cast pays at once, and that Gold can be spent at once; only
 * the number on the counter waits, and goes up as each coin lands on it.
 *
 * It can never lie for long or in the wrong direction: the number shown is the real one less what is still in the air, so it is only ever
 * too LOW, and only while the real Gold has not moved since the cast. The moment anything else changes it (a buy, a refresh, a sale) the
 * counter shows the truth again.
 */
import { useSyncExternalStore } from 'react';

/** A cast whose coins never came (its repeat was dropped, the page was hidden) stops holding after this long. */
const MAX_MS = 5000;
let real = -1, held = 0, wall: ReturnType<typeof setTimeout> | undefined;
const subs = new Set<() => void>();
const tell = (): void => { for (const f of subs) f(); };

/** What the counter shows for `gold` really in the purse. */
export const shownGold = (gold: number): number => (held > 0 && gold === real ? Math.max(0, gold - held) : gold);

/** `gain` Gold just came in, and `now` is the purse with it. A cast still in the air is held on to when nothing but this gain has moved. */
export function holdGold(now: number, gain: number): void {
  if (!(gain > 0)) return;
  held = (held > 0 && real === now - gain ? held : 0) + gain;
  real = now;
  clearTimeout(wall);
  wall = setTimeout(dropGoldHold, MAX_MS);
  tell();
}
/** A coin worth `n` landed (or will not be drawn). */
export function landGold(n: number): void {
  if (held === 0 || !(n > 0)) return;
  held = Math.max(0, held - n);
  tell();
}
/** Show the truth now. */
export function dropGoldHold(): void { if (held !== 0) { held = 0; tell(); } }

const subscribe = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };
const heldNow = (): number => held;
/** The counter's number. */
export function useShownGold(gold: number): number {
  useSyncExternalStore(subscribe, heldNow, heldNow);
  return shownGold(gold);
}
