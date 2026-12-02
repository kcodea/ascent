// @vitest-environment jsdom
/**
 * THE SHOP REFRESH DEAL, on the real Recruit screen (2026-12-02, design: docs/superpowers/specs/2026-12-02-shop-refresh-
 * deal-design.md). Pressing Refresh fades the old offers out (absolutely positioned copies, `.shopdeal-ghost`) and deals
 * the new MINION offers in right to left (`.card.deal` with `--deal-i`, rightmost 0). The spell slot never deals.
 *
 * Pinned here: the order; the deal clears itself after `dealTotalMs`; a second Refresh finishes the first deal (only the
 * newest uids deal, never two sets of copies); pressing a shop card finishes it at once; and ONLY the player's Refresh
 * button deals: a roll from anywhere else (a Start-of-Turn shop, a bot's roll, any store-level shop swap) never does.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
  class NoopObserver { observe(): void {} unobserve(): void {} disconnect(): void {} takeRecords(): unknown[] { return []; } }
  const g = globalThis as Record<string, unknown>;
  g.ResizeObserver ??= NoopObserver;
  g.IntersectionObserver ??= NoopObserver;
});

import { act } from 'react';
import { createRun } from '@game/sim';
import { mount, type Mounted } from './renderedText.mount';
import { useGame } from './store';
import { Recruit } from './Recruit';
import { dealTotalMs } from './shopDeal';
import { getShopDealConfig } from './shopDealConfig';

// jsdom lays nothing out, so `offsetParent` is always null and no outgoing copy would ever be made. Give every element
// its parent as the offset host so the copies are really created (the real host is the tavern `.row`, position:relative).
const offsetDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent');
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get(this: HTMLElement) { return this.parentElement; } });
});
afterAll(() => {
  if (offsetDesc) Object.defineProperty(HTMLElement.prototype, 'offsetParent', offsetDesc);
});

let ui: Mounted | null = null;
beforeEach(() => {
  localStorage.clear();
  act(() => { useGame.getState().newRun(4242); });
  // Bank free rolls so every Refresh here is affordable.
  act(() => { useGame.setState({ run: { ...useGame.getState().run, freeRolls: 20 } }); });
  ui = mount(<Recruit />);
});
afterEach(() => {
  ui?.unmount();
  ui = null;
  vi.useRealTimers();
});

const shopUids = (): string[] => useGame.getState().run.shop.map((o) => o.uid);
const tavernCards = (): HTMLElement[] => [...ui!.container.querySelectorAll<HTMLElement>('[data-zone="tavern"] .row > .card[data-uid]')];
const dealing = (): HTMLElement[] => [...ui!.container.querySelectorAll<HTMLElement>('.card.deal')];
const ghosts = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.shopdeal-ghost')];
const refresh = (): void => { act(() => { ui!.container.querySelector<HTMLButtonElement>('button.rfbwrap')!.click(); }); };
const dealI = (el: HTMLElement): string => el.style.getPropertyValue('--deal-i').trim();

describe('the shop refresh deal (Recruit)', () => {
  it('refresh deals the new offers right to left; the spell card does not deal', () => {
    const before = shopUids();
    expect(before.length).toBe(3);
    refresh();
    const after = shopUids();
    expect(after).not.toEqual(before);
    const cards = tavernCards();
    const offers = after.map((u) => cards.find((c) => c.dataset.uid === u)!);
    expect(offers.every((c) => c?.classList.contains('deal'))).toBe(true);
    expect(offers.map(dealI)).toEqual(['2', '1', '0']);
    const spellUid = useGame.getState().run.spell?.uid;
    if (spellUid) {
      const spell = cards.find((c) => c.dataset.uid === spellUid)!;
      expect(spell.classList.contains('deal')).toBe(false);
    }
    // The old offers fade out as copies over the row.
    expect(ghosts().length).toBeGreaterThan(0);
  });

  it('the deal clears after its total duration', () => {
    vi.useFakeTimers();
    refresh();
    expect(dealing().length).toBe(3);
    act(() => { vi.advanceTimersByTime(dealTotalMs(3, getShopDealConfig())); });
    expect(dealing()).toHaveLength(0);
    expect(ghosts()).toHaveLength(0);
  });

  it('a second refresh finishes the first deal', () => {
    refresh();
    const first = shopUids();
    refresh();
    const second = shopUids();
    expect(second).not.toEqual(first);
    expect(dealing().map((c) => c.dataset.uid).sort()).toEqual([...second].sort());
    // Only the second refresh's copies (of the first deal's cards) are on screen: one set, never two.
    expect(ghosts().length).toBeLessThanOrEqual(first.length + 1);
  });

  it('pressing a shop card finishes the deal', () => {
    refresh();
    expect(dealing().length).toBe(3);
    const offer = tavernCards().find((c) => c.dataset.uid === shopUids()[0])!;
    act(() => { offer.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 10, clientY: 10 })); });
    expect(dealing()).toHaveLength(0);
    expect(ghosts()).toHaveLength(0);
  });

  it('a shop that changes without the Refresh button never deals (Start of Turn, a bot roll, a store swap)', () => {
    const before = shopUids();
    // A roll that does not come from the player's Refresh button (the versus bot driver dispatches exactly this).
    act(() => { useGame.getState().dispatch({ type: 'roll' }); });
    expect(shopUids()).not.toEqual(before);
    expect(dealing()).toHaveLength(0);
    expect(ghosts()).toHaveLength(0);
    // A fresh shop arriving with a new turn (a whole new shop replaces the old one in the store).
    const fresh = createRun(777).shop.map((o, i) => ({ ...o, uid: `sot${i}` }));
    act(() => { useGame.setState({ run: { ...useGame.getState().run, shop: fresh } }); });
    expect(tavernCards().some((c) => c.dataset.uid === 'sot0')).toBe(true);
    expect(dealing()).toHaveLength(0);
  });
});
