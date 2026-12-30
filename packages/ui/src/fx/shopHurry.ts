import { shopActionEpoch } from './actionPressure';

/**
 * WHAT A PLAY SETS OFF, BROUGHT FORWARD (R-PLAY-FREE-FALL-01, owner 2026-12-30: "if the unit is grabbed in the time of the
 * animation and before it lands, the effects should go off the moment it is grabbed").
 *
 * A Shop action's effects are scheduled as it commits, each with the wait for its minion already inside its delay. When that
 * minion is picked up early, `hurryShop` takes what is left of the wait off everything the action scheduled: the timers set
 * with `shopTimeout` (`shopFxLater` included), every clock that asked with `onShopHurry` (the withheld numbers, the drawn
 * summons, the Shop's stirs, the destroy beat), and any CSS or Web Animation still in its delay. Their order and the gaps
 * between them stay as they were. A later action's effects are never touched.
 */

/** Was this scheduled by the action being brought forward? `epoch` = `shopActionEpoch()` and `at` = `performance.now()` when it was. */
export type HurriedAction = (epoch: number, at: number) => boolean;
const takers = new Set<(ms: number, mine: HurriedAction) => void>();
/** A clock of its own that holds delayed starts: move those that are `mine` `ms` earlier (never before now). */
export function onShopHurry(fn: (ms: number, mine: HurriedAction) => void): void { takers.add(fn); }

interface Wait { fn: () => void; due: number; at: number; epoch: number; timer: ReturnType<typeof setTimeout> }
/** Keyed by the first timer's own id, so it sits in a list beside plain timers. */
const waits = new Map<number, Wait>();
const now = (): number => performance.now();

/** `setTimeout` for a step of the current Shop action that `hurryShop` can bring forward. Cancel it with `clearShopTimeout`. */
export function shopTimeout(fn: () => void, ms: number): number {
  let id = 0;
  const run = (): void => { waits.delete(id); fn(); };
  const timer = setTimeout(run, ms), at = now();
  id = timer as unknown as number;
  waits.set(id, { fn: run, due: at + ms, at, epoch: shopActionEpoch(), timer });
  return id;
}
/** Cancels a `shopTimeout`, or a plain timer out of the same list. */
export function clearShopTimeout(id: number | undefined): void {
  if (id === undefined) return;
  const w = waits.get(id);
  waits.delete(id);
  clearTimeout(w ? w.timer : id);
}

/** Bring everything the action up to `epoch` scheduled since `since` forward by `ms`. */
export function hurryShop(ms: number, epoch: number, since: number): void {
  if (ms <= 0) return;
  const mine: HurriedAction = (e, at) => e <= epoch && at >= since, t = now();
  for (const w of [...waits.values()].filter((x) => mine(x.epoch, x.at)).sort((a, b) => a.due - b.due)) {
    clearTimeout(w.timer);
    w.due = Math.max(t, w.due - ms);
    w.timer = setTimeout(w.fn, w.due - t);
  }
  for (const f of takers) f(ms, mine);
  // Pictures that hold their first frame through a delay (a destroyed minion's ghost, a token's pop).
  if (shopActionEpoch() > epoch || typeof document === 'undefined' || typeof document.getAnimations !== 'function') return;
  for (const a of document.getAnimations()) {
    const delay = a.effect?.getTiming().delay ?? 0, cur = a.currentTime;
    if (delay <= 0 || typeof cur !== 'number' || cur >= delay || typeof a.startTime !== 'number' || a.startTime < since) continue;
    a.currentTime = Math.min(delay, cur + ms);
  }
}
