// @vitest-environment jsdom
/**
 * SWAPPING TO YOUR TEAMMATE'S SCREEN AND BACK, on the real Recruit screen (R-DUOS-VIEW-NOREMOUNT-01). The swap puts
 * another run in the store under the same mounted screen. A saved state that rests on a fresh object (`drakkoOffers`,
 * v0.2.39 to v0.2.44) never counted as back at rest, so every swap re-rendered forever: React error 301, the Game paused
 * screen, and a reload that lost the round's purchases (player report 2026-12-25).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
  class NoopObserver { observe(): void {} unobserve(): void {} disconnect(): void {} takeRecords(): unknown[] { return []; } }
  const g = globalThis as Record<string, unknown>;
  g.ResizeObserver ??= NoopObserver;
  g.IntersectionObserver ??= NoopObserver;
});

import { act } from 'react';
import { createRun, type RunState } from '@game/sim';
import { mount, type Mounted } from './renderedText.mount';
import { useGame } from './store';
import { Recruit } from './Recruit';
import { useScreenSwapped, useSwapState } from './screenSwap';

let ui: Mounted | null = null;
beforeEach(() => { localStorage.clear(); act(() => { useGame.getState().newRun(4242); }); });
afterEach(() => { ui?.unmount(); ui = null; });

const show = (run: RunState): void => { act(() => { useGame.setState({ run }); }); };
const shopOnScreen = (): string[] => [...ui!.container.querySelectorAll<HTMLElement>('[data-zone="tavern"] .row > .card[data-uid]')].map((c) => c.dataset.uid!);

describe("swapping to a teammate's screen and back (Recruit)", () => {
  it('shows their Shop, then mine exactly as I left it, however often I swap', () => {
    const mine = useGame.getState().run;
    const theirs = createRun(777);
    ui = mount(<Recruit />);
    const myShop = shopOnScreen();
    expect(myShop.length).toBeGreaterThan(0);
    for (let i = 0; i < 3; i++) {
      show(theirs);
      expect(shopOnScreen()).toEqual(expect.arrayContaining(theirs.shop.map((o) => o.uid)));
      show(mine);
      expect(shopOnScreen()).toEqual(myShop);
    }
    expect(useGame.getState().run).toBe(mine);
  });
});

describe('a swap state that rests on a fresh object (screenSwap.ts)', () => {
  type V = { left: number; items: string[] };
  let set: (v: V) => void = () => undefined;
  const seen: V[] = [];
  function Screen({ id, left }: { id: string; left: number }): JSX.Element {
    const swapped = useScreenSwapped(id);
    const [v, setV] = useSwapState<V>(() => ({ left, items: [] }), swapped);
    set = setV;
    seen.push(v);
    return <div data-v={`${v.left}:${v.items.join(',')}`} />;
  }
  const text = (): string => ui!.container.querySelector('div')!.dataset.v!;
  it('resets once per swap, to that screen\'s own resting value, every time', () => {
    ui = mount(<Screen id="mine" left={1} />);
    act(() => set({ left: 1, items: ['busy'] }));
    expect(text()).toBe('1:busy');
    ui.render(<Screen id="theirs" left={2} />);
    expect(text()).toBe('2:');
    // Nothing touched it since the last reset: the next swap still takes the new screen's value.
    ui.render(<Screen id="mine" left={3} />);
    expect(text()).toBe('3:');
    seen.length = 0;
    ui.render(<Screen id="mine" left={9} />);
    expect(text(), 'no reset without a swap').toBe('3:');
  });
});
