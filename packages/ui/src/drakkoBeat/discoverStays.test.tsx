// @vitest-environment jsdom
/**
 * R-DISCOVER-STAYS-01 (owner 2026-12-19: "We want that discover menu to stay up. It shouldn't blink out and then blink again").
 * A Discover Shout that Drakko makes go off again gives two picks. The real Shop is mounted, the first pick is clicked, and the
 * menu on screen must be the very same element after it, on every commit in between, with his heart beating behind it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
  class NoopObserver { observe(): void {} unobserve(): void {} disconnect(): void {} takeRecords(): unknown[] { return []; } }
  const g = globalThis as Record<string, unknown>;
  g.ResizeObserver ??= NoopObserver;
  g.IntersectionObserver ??= NoopObserver;
  g.CSS ??= { escape: (s: string) => s, supports: () => false };
});
vi.mock('./beatFx', async (orig) => ({ ...(await orig<typeof import('./beatFx')>()), playSecondBeat: vi.fn() }));

import { act } from 'react';
import { CARD_INDEX } from '@game/content';
import type { BoardCard } from '@game/sim';
import { mount, type Mounted } from '../renderedText.mount';
import { Recruit } from '../Recruit';
import { useGame } from '../store';
import { playSecondBeat } from './beatFx';
import { BEAT } from './beatTiming';

const body = (uid: string, cardId: string, golden = false): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden };
};
const menu = (): HTMLElement | null => ui!.container.ownerDocument.querySelector('.discover-ov');
const wait = (ms: number): Promise<void> => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

let ui: Mounted | null = null;
beforeEach(() => {
  localStorage.clear();
  act(() => { useGame.getState().newRun(4242); });
  vi.mocked(playSecondBeat).mockClear();
});
afterEach(() => { ui?.unmount(); ui = null; });

describe('R-DISCOVER-STAYS-01: the Discover menu stays up from one pick to the next', () => {
  for (const golden of [false, true]) {
    it(`Muckslinger beside a ${golden ? 'Gilded ' : ''}Drakko: the same menu for every pick, his heart beating behind it`, async () => {
      const picks = golden ? 3 : 2;
      act(() => {
        useGame.setState({ run: { ...useGame.getState().run, tier: 6, embers: 40, board: [body('d', 'drummer', golden)], hand: [body('m', 'n2_muckslinger')] } });
      });
      ui = mount(<Recruit />);
      act(() => { useGame.getState().dispatch({ type: 'play', uid: 'm' }); });
      await wait(0);
      const first = menu();
      expect(first).not.toBeNull();
      expect(useGame.getState().run.discoverQueue).toHaveLength(picks - 1);

      // Every removal from the page, so a menu that went and came back between two looks is caught too.
      let gone = 0;
      const watch = new MutationObserver((list) => { for (const r of list) for (const n of r.removedNodes) if (n === first || n.contains(first)) gone += 1; });
      watch.observe(document.body, { childList: true, subtree: true });

      for (let left = picks - 1; left > 0; left--) {
        const offer = useGame.getState().run.discover;
        act(() => { useGame.getState().dispatch({ type: 'discover', index: 0 }); });
        expect(menu()).toBe(first); // at once, while his heart beats
        expect(useGame.getState().run.discover).not.toBe(offer);
        expect(playSecondBeat).toHaveBeenCalledTimes(picks - left);
        await wait(BEAT.payout + 40);
        expect(menu()).toBe(first);
        expect(gone).toBe(0);
      }
      act(() => { useGame.getState().dispatch({ type: 'discover', index: 0 }); });
      expect(menu()).toBeNull(); // the last pick closes it
      watch.disconnect();
    });
  }
});
