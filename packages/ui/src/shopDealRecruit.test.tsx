// @vitest-environment jsdom
/**
 * THE SHOP REFRESH DEAL, on the real Recruit screen (2026-12-02, design: docs/superpowers/specs/2026-12-02-shop-refresh-
 * deal-design.md). Pressing Refresh fades the old offers out (absolutely positioned copies, `.shopdeal-ghost`) and deals
 * the new offers in right to left (`.card.deal` with `--deal-i`, rightmost 0). The shop spell sits at the right end and deals FIRST
 * (index 0) when the roll changed it; a SURVIVOR of the roll (a Layaway `kept` offer, a Starform, an unchanged spell)
 * never deals and never has a copy fading over it. A refused roll and a disabled deal do nothing.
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
import { REFRESH_COOLDOWN_MS } from './refreshCooldown';
import { getShopDealConfig, resetShopDealConfig, setShopDealValue } from './shopDealConfig';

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
  resetShopDealConfig(); // the config is module state: never leak a disabled deal into the next test
});

const shopUids = (): string[] => useGame.getState().run.shop.map((o) => o.uid);
const tavernCards = (): HTMLElement[] => [...ui!.container.querySelectorAll<HTMLElement>('[data-zone="tavern"] .row > .card[data-uid]')];
const dealing = (): HTMLElement[] => [...ui!.container.querySelectorAll<HTMLElement>('.card.deal')];
const ghosts = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.shopdeal-ghost')];
const refresh = (): void => { act(() => { ui!.container.querySelector<HTMLButtonElement>('button.rfbwrap')!.click(); }); };
const dealI = (el: HTMLElement): string => el.style.getPropertyValue('--deal-i').trim();

describe('the shop refresh deal (Recruit)', () => {
  it('refresh deals the new offers right to left; a changed spell (rightmost) deals first', () => {
    const before = shopUids();
    const spellBefore = useGame.getState().run.spell?.uid;
    expect(before.length).toBe(3);
    expect(spellBefore).toBeTruthy();
    refresh();
    const after = shopUids();
    expect(after).not.toEqual(before);
    const spellUid = useGame.getState().run.spell?.uid;
    expect(spellUid).toBeTruthy();
    expect(spellUid).not.toBe(spellBefore);
    const cards = tavernCards();
    const offers = after.map((u) => cards.find((c) => c.dataset.uid === u)!);
    expect(offers.every((c) => c?.classList.contains('deal'))).toBe(true);
    const spell = cards.find((c) => c.dataset.uid === spellUid)!;
    expect(spell.classList.contains('deal')).toBe(true);
    expect([...offers, spell].map(dealI)).toEqual(['3', '2', '1', '0']);
    // The old offers (and the old spell) fade out as copies over the row.
    expect(ghosts()).toHaveLength(before.length + 1);
  });

  it('an unchanged spell does not deal and keeps no copy over it', () => {
    // Every real roll redraws the spell slot, so emulate a roll that leaves it alone: put the old spell straight back.
    const keepSpell = useGame.getState().run.spell!;
    const unsub = useGame.subscribe((st) => {
      if (st.run.spell && st.run.spell.uid !== keepSpell.uid) useGame.setState({ run: { ...st.run, spell: keepSpell } });
    });
    try { refresh(); } finally { unsub(); }
    expect(useGame.getState().run.spell?.uid).toBe(keepSpell.uid);
    const spell = tavernCards().find((c) => c.dataset.uid === keepSpell.uid)!;
    expect(spell.classList.contains('deal')).toBe(false);
    // The three offers deal 2,1,0 among themselves: the survivor takes no index.
    expect(shopUids().map((u) => dealI(tavernCards().find((c) => c.dataset.uid === u)!))).toEqual(['2', '1', '0']);
    expect(ghosts()).toHaveLength(3); // the three old offers only; the spell's copy was removed at once
  });

  it('a Layaway kept offer survives the roll: no drop, no copy over it, the newcomers index around it', () => {
    const run = useGame.getState().run;
    const keptUid = run.shop[0]!.uid;
    act(() => { useGame.setState({ run: { ...run, shop: run.shop.map((o, i) => (i === 0 ? { ...o, kept: true } : o)) } }); });
    refresh();
    const after = shopUids();
    expect(after[0]).toBe(keptUid); // kept offers fill the leftmost slots
    const cards = tavernCards();
    const kept = cards.find((c) => c.dataset.uid === keptUid)!;
    expect(kept.classList.contains('deal')).toBe(false);
    expect(dealI(kept)).toBe('');
    // Dealt: the two new offers + the new spell, indexed over the dealt cards only (rightmost 0).
    const dealtUids = [...after.slice(1), useGame.getState().run.spell!.uid];
    expect(dealtUids.map((u) => dealI(cards.find((c) => c.dataset.uid === u)!))).toEqual(['2', '1', '0']);
    expect(dealing()).toHaveLength(3);
    // Copies: the two replaced offers + the old spell. None sits at the kept offer's slot (its copy was removed).
    expect(ghosts()).toHaveLength(3);
  });

  it('a refused roll (no Gold, no free rolls) deals nothing and leaves no copies', () => {
    act(() => { useGame.setState({ run: { ...useGame.getState().run, freeRolls: 0, embers: 0 } }); }); // Gold is `embers` in run state
    const before = shopUids();
    refresh();
    expect(shopUids()).toEqual(before);
    expect(dealing()).toHaveLength(0);
    expect(ghosts()).toHaveLength(0);
  });

  it('a disabled deal rolls with no deal and no copies', () => {
    setShopDealValue('enabled', false);
    const before = shopUids();
    refresh();
    expect(shopUids()).not.toEqual(before);
    expect(dealing()).toHaveLength(0);
    expect(ghosts()).toHaveLength(0);
  });

  it('the deal clears after its total duration', () => {
    vi.useFakeTimers();
    refresh();
    expect(dealing().length).toBe(4); // three offers + the new spell
    act(() => { vi.advanceTimersByTime(dealTotalMs(4, getShopDealConfig()) - 1); });
    expect(dealing().length).toBe(4);
    act(() => { vi.advanceTimersByTime(1); });
    expect(dealing()).toHaveLength(0);
    expect(ghosts()).toHaveLength(0);
  });

  it('a second refresh finishes the first deal', () => {
    // The second press lands mid-deal but past the Refresh cooldown (R-REFRESH-COOLDOWN-01: 400 ms, shorter than the
    // 4-card deal's 734 ms). The deal runs on timers, which have not moved, so it is still running.
    const now = vi.spyOn(performance, 'now').mockReturnValue(10_000);
    refresh();
    const first = shopUids();
    now.mockReturnValue(10_000 + REFRESH_COOLDOWN_MS);
    refresh();
    now.mockRestore();
    const second = shopUids();
    expect(second).not.toEqual(first);
    const spell2 = useGame.getState().run.spell!.uid;
    expect(dealing().map((c) => c.dataset.uid).sort()).toEqual([...second, spell2].sort());
    // Exactly ONE set of copies: the second refresh's, of the first deal's 3 offers + its spell. The first refresh's
    // copies were removed when the second one finished that deal (two sets would be 8).
    expect(ghosts()).toHaveLength(first.length + 1);
  });

  it('pressing a shop card finishes the deal', () => {
    refresh();
    expect(dealing().length).toBe(4);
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
