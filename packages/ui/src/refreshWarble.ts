/**
 * SMART REFRESHES, how a helpful one is shown (R-S6-SMART-REFRESH-FX-01, R-FX-BOARD-LOOKS-01). Mike, 2026-12-22: "like the normal shop
 * appears then briefly it goes ... as everything warbles and refracts as the new minions emerge in their place". Since 2026-12-28 (his
 * pick on the effects page, "Threads and fuller mist"): threads leave the Refresh button in its own blue-violet and run into each
 * changed card, one after the other, nearest the button first. Where a thread lands a clear ring rolls out and a soft mist leaves the
 * rim, and the ordinary card fades off the real one. Every card can be read throughout.
 *
 * The engine has already decided the row; `helpfulRefresh.was` holds the offers it changed, as they were drawn. The row
 * shows those until `RW_SWAP_MS`, then the real cards with copies of the ordinary ones over them until their thread gets there. With
 * no changed offers on record, `helpfulRefreshFx.ts` plays the same effect on the whole row.
 *
 * It never blocks a click. The cards carry the real offers' uids the whole time, and a press anywhere takes the copies away and
 * shows the real row before anything else handles that press.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { HelpfulRefreshState } from '@game/sim';
import { HR_HIT_MS, sendThreads } from './helpfulRefreshFx';
import { warbles } from './refreshWarbleSwitch';
import { SMART_GAP } from './moveFx/looks';
import { snapshotOutgoing } from './shopDeal';

/** After the click: the first thread reaches the row and the real cards go in under their copies. */
export const RW_SWAP_MS = HR_HIT_MS;
/** How long a copy takes to fade once its thread lands. */
export const RW_FADE_MS = 120;
/** Nothing of the old row is left by now, however wide the row. */
export const RW_END_MS = RW_SWAP_MS + 490;

/** Copies of the changed cards, lying over the real ones; each fades `after` ms from now. */
function cover(row: HTMLElement, changed: readonly string[]): { fade: (uid: string, after: number) => void; remove: () => void } {
  const kept = [...row.querySelectorAll<HTMLElement>(':scope > .card[data-uid]')].map((c) => c.dataset.uid!);
  const had = new Set(row.querySelectorAll('.shopdeal-ghost'));
  const copies = snapshotOutgoing(row, RW_END_MS - RW_SWAP_MS);
  // `snapshotOutgoing` appends one copy for each card, in the row's order.
  const made = [...row.querySelectorAll<HTMLElement>('.shopdeal-ghost')].filter((g) => !had.has(g));
  const of = new Map(kept.map((uid, i) => [uid, made[i]] as const));
  for (const g of made) g.style.animation = 'none';
  copies.removeFor(kept.filter((u) => !changed.includes(u)));
  return {
    fade: (uid, after) => { of.get(uid)?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: RW_FADE_MS, delay: after, easing: 'ease-out', fill: 'forwards' }); },
    remove: copies.remove,
  };
}

function play(row: HTMLElement, changed: readonly string[], swap: () => void): { drop: () => void; stop: () => void } {
  let pressed = false, covers: ReturnType<typeof cover> | null = null;
  const threads = sendThreads(row, changed, (order) => {
    if (!pressed) covers = cover(row, changed);
    swap(); // the real row is on the page, under the copies
    order.forEach((uid, i) => covers?.fade(uid, SMART_GAP * Math.min(i, 6)));
  });
  return {
    drop: () => { pressed = true; covers?.remove(); },
    stop: () => { threads(); covers?.remove(); },
  };
}

/** True while the row should still show the offers as they were drawn (`helpful.was`). The count it mounted with never plays. */
export function useRefreshWarble(helpful: HelpfulRefreshState | undefined, rowRef: RefObject<HTMLElement>): boolean {
  const n = helpful?.shown?.n ?? 0;
  const [settled, setSettled] = useState(n);
  const cancel = useRef<(() => void) | null>(null);
  const changed = useRef<readonly string[]>([]);
  changed.current = helpful?.was?.map((o) => o.uid) ?? [];
  const showing = n > settled && warbles(helpful);
  const settle = useCallback(() => setSettled(n), [n]);
  useLayoutEffect(() => {
    if (!showing || !rowRef.current) return;
    const row = rowRef.current;
    cancel.current?.();
    const p = play(row, changed.current, () => flushSync(settle));
    const press = (): void => { p.drop(); flushSync(settle); };
    window.addEventListener('pointerdown', press, true);
    const over = setTimeout(() => window.removeEventListener('pointerdown', press, true), RW_END_MS); // the copies outlive the swap
    cancel.current = () => { clearTimeout(over); window.removeEventListener('pointerdown', press, true); p.stop(); };
  }, [showing, settle, rowRef]);
  // A Refresh the flash plays (or an ordinary one) counts as seen, so turning the switch on later plays nothing old.
  useEffect(() => { if (n !== settled && !warbles(helpful)) setSettled(n); }, [n, settled, helpful]);
  useEffect(() => () => cancel.current?.(), []);
  return showing;
}
