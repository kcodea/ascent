/**
 * The shop REFRESH "deal" orchestration for the Recruit screen (design: docs/superpowers/specs/2026-12-02-shop-refresh-
 * deal-design.md). Kept out of Recruit.tsx so the 11k-line screen only wires three things: the tavern row's ref, the
 * per-offer `dealIndex`, and `dealRefresh` around the Refresh button's roll.
 *
 * ONLY `dealRefresh` (the player's Refresh button) and the DEV tuner's test event start a deal. A Start-of-Turn shop,
 * a Shop Madness refill, a single-offer swap, Discover or a bot's roll change `run.shop` without passing through here,
 * so they never deal.
 *
 * Cost: one `deal` state, set once per Refresh and cleared once (timeout or interrupt). No per-frame work; the copies
 * read only offset* boxes, once, at the press.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { snapshotOutgoing, startDeal, type ShopDealHandle } from './shopDeal';
import { getShopDealConfig, type ShopDealConfig } from './shopDealConfig';
import { sfx } from './sfx';
import { useGame } from './store';

/** The DEV tuner's "Deal" button fires this; Recruit replays a deal on the current shop (DEV builds only). */
export const SHOP_DEAL_TEST_EVENT = 'ascent:shopdeal-test';

const liveShopUids = (): string[] => useGame.getState().run.shop.map((o) => o.uid);
const sameUids = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((u, i) => u === b[i]);

export interface ShopDeal {
  /** uid -> delay index (rightmost 0) while a deal runs; undefined otherwise. Stable between deals. */
  dealOrder: ReadonlyMap<string, number> | undefined;
  /** The tavern `.row` (the cards' offset host: `position: relative`, so the copies sit out of its flex flow). */
  shopRowRef: RefObject<HTMLDivElement>;
  /** Snap a running deal to its end: copies gone, pending thuds cancelled, `.deal` cleared. Idempotent. */
  finishDeal: () => void;
  /** Wrap the Refresh button's roll: snapshot the old offers, roll, and deal the new ones (a refused roll deals nothing). */
  dealRefresh: (roll: () => void) => void;
}

export function useShopDeal(): ShopDeal {
  const [deal, setDeal] = useState<{ seq: number; order: Map<string, number> } | null>(null);
  const dealRef = useRef<ShopDealHandle | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqRef = useRef(0);
  const shopRowRef = useRef<HTMLDivElement>(null);

  const finishDeal = useCallback((): void => {
    if (timerRef.current !== null) { clearTimeout(timerRef.current); timerRef.current = null; }
    if (!dealRef.current) return;
    dealRef.current.finish();
    dealRef.current = null;
    setDeal(null);
  }, []);

  /** Begin the deal of `uids` with copies already taken (`outgoing`). */
  const begin = useCallback((uids: readonly string[], outgoing: (() => void) | null, cfg: ShopDealConfig): void => {
    const h = startDeal({ row: null, outgoing: outgoing ?? undefined, newUids: uids, cfg, tick: () => sfx.shopDealTick() });
    if (!h) { outgoing?.(); return; }
    dealRef.current = h;
    seqRef.current += 1;
    setDeal({ seq: seqRef.current, order: h.order });
    timerRef.current = setTimeout(finishDeal, h.totalMs);
  }, [finishDeal]);

  const dealRefresh = useCallback((roll: () => void): void => {
    // `interrupt: 'finish'` (the only mode built): a Refresh mid-deal snaps the running one to its end first.
    finishDeal();
    const cfg = getShopDealConfig();
    if (!cfg.enabled) { roll(); return; }
    const before = liveShopUids();
    // Snapshot BEFORE the roll, while the DOM is certain to still show the old offers.
    const row = shopRowRef.current;
    const outgoing = row ? snapshotOutgoing(row, cfg.fadeOutMs) : null;
    roll(); // synchronous store dispatch
    const after = liveShopUids();
    if (sameUids(before, after)) { outgoing?.(); return; } // the roll was refused: nothing to deal
    begin(after, outgoing, cfg);
  }, [finishDeal, begin]);

  // Unmount: no copies or thuds outlive the screen.
  useEffect(() => finishDeal, [finishDeal]);

  // DEV: the tuner's "Deal" button replays a deal on the CURRENT shop without rolling. The cards fade out as copies
  // and the same cards drop back in, one frame later so a deal already running restarts its drop.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let raf = 0;
    const onTest = (): void => {
      finishDeal();
      cancelAnimationFrame(raf);
      const cfg = getShopDealConfig();
      if (!cfg.enabled) return;
      const row = shopRowRef.current;
      const outgoing = row ? snapshotOutgoing(row, cfg.fadeOutMs) : null;
      raf = requestAnimationFrame(() => begin(liveShopUids(), outgoing, cfg));
    };
    window.addEventListener(SHOP_DEAL_TEST_EVENT, onTest);
    return () => { window.removeEventListener(SHOP_DEAL_TEST_EVENT, onTest); cancelAnimationFrame(raf); };
  }, [finishDeal, begin]);

  return { dealOrder: deal?.order, shopRowRef, finishDeal, dealRefresh };
}
