// @vitest-environment jsdom
/**
 * R-PRESENT-SHOP-LANDING-DUST-01 (owner 2026-12-09: "can we add the landing dust effect to shop units when they are
 * rearranged? exactly how it works when the warband is rearranged. id also like to see how landing dust looks when the
 * shop is refreshed and the units flop onto the table").
 *
 * A shop offer gets the warband's own landing dust (`landing-dust`, intensity 1.5, sized to the card, on the next
 * frame at its resting slot): when it is rearranged in the tavern row (the player's own drop and a spectator's replay
 * of one), and once per dealt card as a Refresh deals it, at that card's landing, rightmost first. The Shop Deal
 * tuner's `landDust` scales the deal's dust; 0 turns it off.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
  class NoopObserver { observe(): void {} unobserve(): void {} disconnect(): void {} takeRecords(): unknown[] { return []; } }
  const g = globalThis as Record<string, unknown>;
  g.ResizeObserver ??= NoopObserver;
  g.IntersectionObserver ??= NoopObserver;
});
vi.mock('./fx/playDef', async (orig) => ({ ...(await orig<typeof import('./fx/playDef')>()), playDef: vi.fn(() => null) }));

import { act } from 'react';
import { mount, type Mounted } from './renderedText.mount';
import { useGame } from './store';
import { Recruit } from './Recruit';
import { playDef } from './fx/playDef';
import { presentAction } from './actionPresenter';
import { dealTotalMs } from './shopDeal';
import { getShopDealConfig, resetShopDealConfig, setShopDealValue, SD_DEFAULTS } from './shopDealConfig';

const read = (p: string): string => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const recruit = read('./Recruit.tsx');

let ui: Mounted | null = null;
beforeEach(() => {
  localStorage.clear();
  act(() => { useGame.getState().newRun(4242); });
  act(() => { useGame.setState({ run: { ...useGame.getState().run, freeRolls: 20 } }); });
  ui = mount(<Recruit />);
  vi.mocked(playDef).mockClear();
});
afterEach(() => { ui?.unmount(); ui = null; resetShopDealConfig(); });

const dust = (): { uid: string; intensity: number }[] => vi.mocked(playDef).mock.calls
  .filter((c) => c[0] === 'landing-dust')
  .map((c) => ({ uid: (c[2] as { uids: { source: string } }).uids.source, intensity: (c[2] as { intensity: number }).intensity }));
const wait = (ms: number): Promise<void> => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const refresh = (): void => { act(() => { ui!.container.querySelector<HTMLButtonElement>('button.rfbwrap')!.click(); }); };

describe('R-PRESENT-SHOP-LANDING-DUST-01: shop offers land in the warband\'s dust', () => {
  it('a rearranged shop offer puffs like a rearranged warband minion', async () => {
    const uid = useGame.getState().run.shop[0]!.uid;
    act(() => { presentAction({ kind: 'shopRepositioned', uid }); });
    await wait(60);
    expect(dust()).toEqual([{ uid, intensity: 1.5 }]);
  });

  it('the shop puff is the warband puff: next frame, resting slot, same def, same amount', () => {
    const body = (name: string): string => {
      const start = recruit.indexOf(`const ${name} = (uid: string`);
      expect(start).toBeGreaterThan(0);
      return recruit.slice(start, recruit.indexOf('\n  };', start));
    };
    for (const b of [body('puffOnBoard'), body('puffInShop')]) {
      expect(b).toMatch(/requestAnimationFrame\(/);
      expect(b).toMatch(/restingCenterOf\(el\)/);
      expect(b).toMatch(/playDef\('landing-dust'/);
      expect(b).toMatch(/scale: cardFxScale\(toScreen\(el\.offsetWidth\)\)/);
      expect(b).not.toMatch(/setTimeout|getBoundingClientRect/);
    }
    expect(body('puffOnBoard')).toMatch(/intensity: 1\.5/);
    expect(body('puffInShop')).toMatch(/intensity = 1\.5/);
  });

  it('the player\'s own shop reorder and a spectator\'s replay of one both present it', () => {
    expect(recruit).toMatch(/dispatch\(\{ type: 'reorderShop'[^\n]*\n\s*presentAction\(\{ kind: 'shopRepositioned', uid: d\.uid \}\);/);
    expect(recruit).toContain("case 'shopRepositioned': puffInShop(a.uid); return;");
    expect(read('./versus/spectate.ts')).toContain("if (a.t === 'reorderShop' && a.uid) { presentAction({ kind: 'shopRepositioned', uid: a.uid }); return; }");
  });

  it('a Refresh puffs once under each dealt card as it lands, rightmost first', async () => {
    expect(SD_DEFAULTS.landDust).toBe(1.5);
    refresh();
    const run = useGame.getState().run;
    const dealt = [...run.shop.map((o) => o.uid), run.spell!.uid].reverse(); // the spell sits rightmost: it lands first
    expect(dust()).toEqual([]); // nothing at the press: the dust waits for each landing
    await wait(dealTotalMs(dealt.length, getShopDealConfig()) + 80);
    expect(dust()).toEqual(dealt.map((uid) => ({ uid, intensity: 1.5 })));
  });

  it('the shop spell gets a smaller dust, so the minion-shaped hole hides under its smaller frame', async () => {
    const scales = (): Map<string, number> => new Map(vi.mocked(playDef).mock.calls.filter((c) => c[0] === 'landing-dust')
      .map((c) => [(c[2] as { uids: { source: string } }).uids.source, (c[2] as { scale: number }).scale]));
    expect(SD_DEFAULTS.landDustSpellSize).toBeLessThan(1);
    setShopDealValue('landDustSpellSize', 0.5);
    refresh();
    await wait(dealTotalMs(4, getShopDealConfig()) + 80);
    const run = useGame.getState().run;
    const s = scales();
    const minion = s.get(run.shop[0]!.uid)!;
    expect(s.get(run.spell!.uid)).toBeCloseTo(minion * 0.5, 6);
    for (const o of run.shop) expect(s.get(o.uid)).toBe(minion);
  });

  it('the Shop Deal tuner turns the deal\'s dust off at 0 (a rearrange keeps its own)', async () => {
    setShopDealValue('landDust', 0);
    refresh();
    await wait(dealTotalMs(4, getShopDealConfig()) + 80);
    expect(dust()).toEqual([]);
    const uid = useGame.getState().run.shop[0]!.uid;
    act(() => { presentAction({ kind: 'shopRepositioned', uid }); });
    await wait(60);
    expect(dust()).toEqual([{ uid, intensity: 1.5 }]);
  });
});
