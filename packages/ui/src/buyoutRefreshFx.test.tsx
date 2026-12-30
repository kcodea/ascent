// @vitest-environment jsdom
/** R-FX-BUYOUT-REFRESH-01: Harlan's Buyout, pressed on the real screen, deals the new Shop in as a Refresh does; with the Ancient of
 *  Bonds the helpful Refresh's threads also run, from the hero power button. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
  class NoopObserver { observe(): void {} unobserve(): void {} disconnect(): void {} takeRecords(): unknown[] { return []; } }
  const g = globalThis as Record<string, unknown>;
  g.ResizeObserver ??= NoopObserver;
  g.IntersectionObserver ??= NoopObserver;
});
const playLook = vi.hoisted(() => vi.fn((..._a: unknown[]) => () => undefined));
vi.mock('./moveFx/moveFx', async (orig) => ({ ...(await orig<object>()), playLook }));

import { act } from 'react';
import { CARD_INDEX } from '@game/content';
import { createRun, enableAncients, type AncientId, type BoardCard, type RunState } from '@game/sim';
import { mount, type Mounted } from './renderedText.mount';
import { useGame } from './store';
import { Recruit } from './Recruit';
import { StatusBar } from './StatusBar';

const offsetDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent');
beforeAll(() => { Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get(this: HTMLElement) { return this.parentElement; } }); });
afterAll(() => { if (offsetDesc) Object.defineProperty(HTMLElement.prototype, 'offsetParent', offsetDesc); });

let ui: Mounted | null = null;
beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); playLook.mockClear(); });
afterEach(() => { ui?.unmount(); ui = null; vi.useRealTimers(); });

const beast = (): BoardCard => { const d = CARD_INDEX.b2_packmother!; return { uid: 'pack', cardId: d.id, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false }; };
function show(picked?: AncientId, board: BoardCard[] = [beast()]): void {
  act(() => { useGame.getState().newRun(4242); });
  let run: RunState = { ...createRun(4242, 'harlan', 'practice', undefined, 'set2'), embers: 60, board, hand: [] };
  if (picked) { run = enableAncients(run); run = { ...run, ancients: { ...run.ancients!, picked } }; }
  act(() => { useGame.setState({ run }); });
  ui = mount(<><Recruit /><StatusBar /></>);
}
const button = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('.heropowerbtn[data-spec="heropower"]')!;
const buyout = (): void => { act(() => { button().dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); }); };
const threads = (): unknown[][] => playLook.mock.calls.filter((c) => c[0] === 'smart-refresh');

describe('Buyout looks like a Refresh (R-FX-BUYOUT-REFRESH-01)', () => {
  it('the old offers fade and every new one is dealt in, with no threads', () => {
    show();
    const before = useGame.getState().run.shop.map((o) => o.uid);
    buyout();
    const after = useGame.getState().run.shop.map((o) => o.uid);
    expect(after).not.toEqual(before);
    expect(useGame.getState().run.hand).toHaveLength(before.length);
    const dealt = [...document.querySelectorAll<HTMLElement>('.card.deal')].map((c) => c.dataset.uid);
    for (const u of after) expect(dealt).toContain(u);
    expect(document.querySelectorAll('.shopdeal-ghost').length).toBeGreaterThanOrEqual(before.length);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(threads()).toHaveLength(0);
  });
  it('BONDS: the threads leave the hero power button and reach every new offer', () => {
    show('bonds');
    vi.spyOn(button(), 'getBoundingClientRect').mockReturnValue({ left: 100, top: 700, width: 60, height: 40, right: 160, bottom: 740, x: 100, y: 700, toJSON: () => ({}) } as DOMRect);
    buyout();
    expect(document.querySelectorAll('.card.deal').length).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(threads()).toHaveLength(1);
    const shot = threads()[0]![1] as { from: { x: number; y: number }; to: { card: HTMLElement }[] };
    expect(shot.from).toEqual({ x: 130, y: 720 });
    const reached = shot.to.map((t) => t.card.dataset.uid);
    for (const o of useGame.getState().run.shop) expect(reached).toContain(o.uid);
  });
  it('BONDS with no type on the board: the normal animation alone', () => {
    show('bonds', []);
    buyout();
    expect(document.querySelectorAll('.card.deal').length).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(threads()).toHaveLength(0);
  });
});
