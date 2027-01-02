/**
 * The shop REFRESH "deal" orchestration for the Recruit screen (design: docs/superpowers/specs/2026-12-02-shop-refresh-
 * deal-design.md). Kept out of Recruit.tsx so the 11k-line screen only wires three things: the tavern row's ref, the
 * per-offer `dealIndex`, and `dealRefresh` around the Refresh button's roll.
 *
 * ONLY `dealRefresh` (the player's Refresh button, Harlan's Buyout, the Shard Weaver's own spells, and an End-of-Turn effect that refreshes the Shop) and the DEV tuner's test event start a deal. A Start-of-Turn shop,
 * a Shop Madness refill, a single-offer swap, Discover or a bot's roll change `run.shop` without passing through here,
 * so they never deal. Only the uids a roll brought IN deal: a survivor (Starform, a Layaway `kept` offer, an unchanged
 * spell) holds its slot. The shop spell rerolls with the row and sits at its right end, so when it changed it deals first.
 *
 * Cost: one `deal` state, set once per Refresh and cleared once (timeout or interrupt). No per-frame work; the copies
 * read the offset* boxes in one batched pass at the press.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { applyFanOut, dealtUids, snapshotOutgoing, startDeal, type OutgoingCopies, type ShopDealHandle } from './shopDeal';
import { getShopDealConfig, type ShopDealConfig } from './shopDealConfig';
import { sfx } from './sfx';
import { useGame } from './store';

/** The DEV tuner's "Deal" button fires this; Recruit replays a deal on the current shop (DEV builds only). */
export const SHOP_DEAL_TEST_EVENT = 'ascent:shopdeal-test';

/** The tavern row's uids left to right: the minion offers, then the shop spell (it sits at the right end). */
const liveShopUids = (): string[] => {
  const run = useGame.getState().run;
  const uids = run.shop.map((o) => o.uid);
  if (run.spell?.uid) uids.push(run.spell.uid);
  return uids;
};
const sameUids = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((u, i) => u === b[i]);

export interface ShopDeal {
  /** uid -> delay index (rightmost 0) while a deal runs; undefined otherwise. Stable between deals. */
  dealOrder: ReadonlyMap<string, number> | undefined;
  /** The tavern `.row` (the cards' offset host: `position: relative`, so the copies sit out of its flex flow). */
  shopRowRef: RefObject<HTMLDivElement>;
  /** Snap a running deal to its end: copies gone, pending thuds cancelled, `.deal` cleared. Idempotent. */
  finishDeal: () => void;
  /** Wrap the Refresh button's roll: snapshot the old offers, roll, and deal the new ones (a refused roll deals nothing).
   *  `rows`: an End-of-Turn refresh, whose row is on screen before the run holds it (R-SHOP-EOT-REFRESH-01). */
  dealRefresh: (roll: () => void, rows?: { before: readonly string[]; after: readonly string[] }) => void;
}

/** `onLandRef.current(uid)` is called as each dealt card lands, with its thud (Recruit plays the landing dust there). */
export function useShopDeal(onLandRef?: RefObject<(uid: string) => void>): ShopDeal {
  const [deal, setDeal] = useState<{ order: Map<string, number>; handle: ShopDealHandle } | null>(null);
  const dealRef = useRef<ShopDealHandle | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // DEV tuner: a test deal waits one frame (rAF) holding copies it already took; cancelled with everything else.
  const pendingTestRef = useRef<{ raf: number; outgoing: OutgoingCopies | null } | null>(null);
  const shopRowRef = useRef<HTMLDivElement>(null);

  const cancelPendingTest = useCallback((): void => {
    const p = pendingTestRef.current;
    if (!p) return;
    pendingTestRef.current = null;
    cancelAnimationFrame(p.raf);
    p.outgoing?.remove();
  }, []);

  const finishDeal = useCallback((): void => {
    cancelPendingTest();
    if (timerRef.current !== null) { clearTimeout(timerRef.current); timerRef.current = null; }
    if (!dealRef.current) return;
    dealRef.current.finish();
    dealRef.current = null;
    setDeal(null);
  }, [cancelPendingTest]);

  /** Begin the deal of `uids` with copies already taken (`outgoing`). The thuds and the clear timer start post-commit. */
  const begin = useCallback((uids: readonly string[], outgoing: OutgoingCopies | null, cfg: ShopDealConfig): void => {
    // Never overwrite a live handle: its copies and thuds would leak.
    if (dealRef.current) finishDeal();
    // Landing i belongs to the card whose delay index is i (rightmost first), read back out of the handle's order.
    const landed: string[] = [];
    const h = startDeal({ row: null, outgoing: outgoing?.remove, newUids: uids, cfg, tick: (i) => {
      sfx.shopDealTick();
      const uid = landed[i];
      if (uid) onLandRef?.current?.(uid);
    } });
    if (!h) { outgoing?.remove(); return; }
    for (const [uid, i] of h.order) landed[i] = uid;
    dealRef.current = h;
    setDeal({ order: h.order, handle: h });
  }, [finishDeal, onLandRef]);

  // POST-COMMIT: the dealt cards' `.deal` (and so their drop animations) is on the DOM now, so the landing thuds and the
  // end-of-deal clear are timed from here, not from the click (which ran a render earlier).
  useLayoutEffect(() => {
    if (!deal || dealRef.current !== deal.handle) return;
    applyFanOut(shopRowRef.current, deal.order.keys(), getShopDealConfig().fanOut);
    deal.handle.start();
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(finishDeal, deal.handle.totalMs);
  }, [deal, finishDeal]);

  const dealRefresh = useCallback((roll: () => void, rows?: { before: readonly string[]; after: readonly string[] }): void => {
    // `interrupt: 'finish'` (the only mode built): a Refresh mid-deal snaps the running one (or a pending test) to its end.
    finishDeal();
    const cfg = getShopDealConfig();
    if (!cfg.enabled) { roll(); return; }
    const before = rows?.before ?? liveShopUids();
    // Snapshot BEFORE the roll, while the DOM is certain to still show the old offers.
    const row = shopRowRef.current;
    const outgoing = row ? snapshotOutgoing(row, cfg.fadeOutMs) : null;
    roll(); // synchronous store dispatch
    const after = rows?.after ?? liveShopUids();
    if (sameUids(before, after)) { outgoing?.remove(); return; } // the roll was refused: nothing to deal
    // SURVIVORS (a Starform pinned in place, Layaway `kept` offers, an unchanged spell) keep their slot: no drop, and
    // no copy fading over them. Only the newcomers deal, indexed right to left among themselves (the spell, rightmost,
    // goes first when it changed).
    const dealt = dealtUids(before, after);
    const prev = new Set(before);
    outgoing?.removeFor(after.filter((u) => prev.has(u)));
    if (dealt.length === 0) { outgoing?.remove(); return; }
    begin(dealt, outgoing, cfg);
  }, [finishDeal, begin]);

  // Unmount: no copies or thuds outlive the screen.
  useEffect(() => finishDeal, [finishDeal]);

  // DEV: the tuner's "Deal" button replays a deal on the CURRENT shop without rolling. The cards fade out as copies
  // and the same cards drop back in, one frame later so a deal already running restarts its drop.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const onTest = (): void => {
      finishDeal();
      const cfg = getShopDealConfig();
      if (!cfg.enabled) return;
      const row = shopRowRef.current;
      const outgoing = row ? snapshotOutgoing(row, cfg.fadeOutMs) : null;
      const raf = requestAnimationFrame(() => {
        pendingTestRef.current = null;
        begin(liveShopUids(), outgoing, cfg);
      });
      pendingTestRef.current = { raf, outgoing };
    };
    window.addEventListener(SHOP_DEAL_TEST_EVENT, onTest);
    return () => { window.removeEventListener(SHOP_DEAL_TEST_EVENT, onTest); cancelPendingTest(); };
  }, [finishDeal, begin, cancelPendingTest]);

  return { dealOrder: deal?.order, shopRowRef, finishDeal, dealRefresh };
}
