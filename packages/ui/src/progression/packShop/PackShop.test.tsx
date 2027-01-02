// @vitest-environment jsdom
/**
 * The pack shop shell (Task 8), rendered under jsdom with a FAKE scene (jsdom has no WebGL) and a fake opener: one
 * purchase per drop, the kept / dropped request ids, every refusal, playing a pack, the keyboard buy, reduced motion and
 * the empty / large edges.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { COSMETIC_RARITIES, RARITY_LABELS, rarityPackOdds, type BuyPackOutcome, type OwnedPack, type PackOffer, type PackShelf } from '@game/progression';
import { mount, type Mounted } from '../../renderedText.mount';
import type { PackOpenerProps } from '../packOpening/PackOpener';
import type { StackOpenerProps } from '../packOpening/StackOpener';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });

vi.mock('./shopSounds', () => ({
  createShopSounds: () => {
    const nop = (): void => undefined;
    return { pickUp: nop, shake: nop, overLine: nop, till: nop, land: nop, refuse: nop, rack: nop, play: nop, charge: nop, pulse: nop, dispose: nop };
  },
}));

let openerProps: PackOpenerProps | null = null;
let stackProps: StackOpenerProps | null = null;
vi.mock('../packOpening/StackOpener', () => ({
  StackOpener: (p: StackOpenerProps) => { stackProps = p; return <div data-testid="fake-stack" />; },
}));
vi.mock('../packOpening/PackOpener', () => ({
  PackOpener: (p: PackOpenerProps) => {
    openerProps = p;
    return <div data-testid="fake-opener" data-queue={p.queue.map((q) => q.packId).join(',')} />;
  },
}));

/** A pedestal play opens after the pack's travel, its rise's minimum and its pulse and settle (R-PROG-PACK-21). */
const OPEN_MS = SHOP_PLAY_TRAVEL_MS + SHOP_PLAY_CHARGE_MS + SHOP_PLAY_PULSE_MS;

/** Every target the wallet counter was given, in order (the real tally rolls toward them on rAF). */
const tallyTargets: number[] = [];
/** How many times the wallet pulsed (`gulp`). */
const gulps = vi.hoisted(() => ({ n: 0 }));
vi.mock('../packOpening/AetherTally', async () => {
  const { forwardRef, useImperativeHandle } = await import('react');
  return {
    AetherTally: forwardRef<{ setTarget(v: number): void; gulp(): void }>(function FakeTally(_p, ref) {
      useImperativeHandle(ref, () => ({ setTarget: (v: number) => { tallyTargets.push(v); }, gulp: () => { gulps.n++; } }), []);
      return <span className="pkop-aether-orb" />;
    }),
  };
});

import { NO_ROOM_NOTE } from './shopModel';
import { packContentsItems } from './contentsModel';
import { BUY_TIMEOUT_MS, EXPIRED_NOTE, PackShop, SHOP_PLAY_CHARGE_MS, SHOP_PLAY_PULSE_MS, SHOP_PLAY_TRAVEL_MS, refreshClock, shownHandOf, type PackShopProps } from './PackShop';
import type { ShopScene, ShopSceneEvents } from './shopScene';
import { rewardPreview } from '../rewardPreview';

const look = (id: string, name: string) => ({ kind: 'rarity', id, name, guaranteedFloor: 'rare' } as const);
const SHELVES: PackShelf[] = [{ id: 'packs', name: 'Packs' }, { id: 'boxes', name: 'Boxes' }];
const offer = (offerId: string, name: string, price: number, over: Partial<PackOffer> = {}): PackOffer =>
  ({ offerId, look: look(offerId, name), price, shelf: 'packs', contains: 1, ...over });
const OFFERS: PackOffer[] = [offer('rare', 'Rare Pack', 200), offer('epic', 'Epic Pack', 500), offer('box', 'Rare Box', 1000, { shelf: 'boxes', contains: 10 })];
const owned = (packId: string, name = 'Rare Pack'): OwnedPack => ({ packId, look: look('rare', name) });
const R = { left: 100, top: 100, width: 80, height: 120 };

interface Fake { calls: string[]; events: ShopSceneEvents; scene: ShopScene }
let fakes: Fake[] = [];
/** When set, `payAether` keeps its progress callback here for the test to step, instead of landing at once. */
let holdStream = false;
let stream: ((frac: number, done: boolean) => void) | null = null;
const sceneFactory: NonNullable<PackShopProps['sceneFactory']> = (_host, events) => {
  const f: Fake = { calls: [], events, scene: null as unknown as ShopScene };
  const ids = (xs: readonly { offerId?: string; packId?: string }[]): string => xs.map((x) => x.offerId ?? x.packId).join(',');
  f.scene = {
    setShelf: (o) => { f.calls.push('setShelf:' + ids(o)); },
    setHand: (p) => { f.calls.push('setHand:' + ids(p)); },
    setAffordable: (s) => { f.calls.push('setAffordable:' + [...s].join(',')); },
    scrollBy: (n) => { f.calls.push('scrollBy:' + n); },
    buySettled: (ok) => { f.calls.push('buySettled:' + ok); },
    hopFull: (look) => { f.calls.push('hopFull:' + look.id); },
    playFromCounter: (id) => { f.calls.push('playFromCounter:' + id); return id; },
    rectOf: () => R,
    gainAether: (_to, progress) => { f.calls.push('gain'); progress(1, true); },
    payAether: (_from, id, progress) => {
      f.calls.push('payAether:' + id);
      if (holdStream) { stream = progress; return; }
      progress(0.5, false); progress(1, true);
    },
    setInputEnabled: (on) => { f.calls.push('input:' + on); },
    setVisible: (on, ms) => { f.calls.push(`visible:${on}:${ms}`); },
    takeBack: (ids, to) => { f.calls.push(`takeBack:${ids.join(',')}>${to}`); },
    setShowcase: (on) => { f.calls.push('showcase:' + on); },
    charge: (on) => { f.calls.push('charge:' + on); },
    releaseCharge: () => { f.calls.push('releaseCharge'); },
    destroy: () => { f.calls.push('destroy'); },
  };
  fakes.push(f);
  return f.scene;
};
const fake = (): Fake => fakes[fakes.length - 1]!;
const fire = (fn: (e: ShopSceneEvents) => void): void => { act(() => { fn(fake().events); }); };

let m: Mounted | null = null;
let buys: { offerId: string; requestId: string }[] = [];
let answer: { resolve: (o: BuyPackOutcome) => void; reject: (e: unknown) => void } | null = null;
const buy: PackShopProps['buy'] = (offerId, requestId) => {
  buys.push({ offerId, requestId });
  return new Promise<BuyPackOutcome>((resolve, reject) => { answer = { resolve, reject }; });
};
const flush = async (): Promise<void> => { for (let i = 0; i < 4; i++) await Promise.resolve(); };
const settle = async (o: BuyPackOutcome): Promise<void> => { await act(async () => { answer!.resolve(o); await flush(); }); };
const fail = async (): Promise<void> => { await act(async () => { answer!.reject(new Error('timeout')); await flush(); }); };
const opens = vi.fn(() => new Promise<never>(() => undefined));
let props: PackShopProps;
const render = (over: Partial<PackShopProps> = {}): void => {
  props = { shelves: SHELVES, offers: OFFERS, hand: [owned('h1')], aether: 1000, buy, open: opens, sceneFactory, reducedMotion: false, ...over };
  if (m) m.render(<PackShop {...props} />);
  else m = mount(<PackShop {...props} />);
};
const live = (): string => document.querySelector('.pks-live')?.textContent ?? '';
const balance = (): string => document.querySelector('[data-testid="pks-balance"]')?.textContent ?? '';
const btn = (label: string): HTMLButtonElement | undefined => [...document.querySelectorAll('button')].find((b) => b.textContent === label);
const btns = (label: string): HTMLButtonElement[] => [...document.querySelectorAll('button')].filter((b) => b.textContent === label);
const click = (el: Element | null | undefined): void => { act(() => { (el as HTMLElement).click(); }); };
const key = (k: string): void => { act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }); };
const shelfItem = (id: string): HTMLButtonElement => document.querySelector<HTMLButtonElement>(`[data-offer="${id}"]`)!;
const handLabels = (): string[] => [...document.querySelectorAll('ul[aria-label="Your hand"] button')].map((b) => b.textContent ?? '');

beforeEach(() => { fakes = []; buys = []; answer = null; openerProps = null; opens.mockClear(); tallyTargets.length = 0; holdStream = false; stream = null; gulps.n = 0; });
afterEach(() => { m?.unmount(); m = null; });

describe('PackShop', () => {
  /** The provisional ids in a `setHand` call (a purchase landed, its answer not yet back). */
  const provisionalIn = (call: string | undefined): string[] => (call ?? '').replace(/^setHand:/, '').split(',').filter((id) => id.startsWith('pending:'));
  const lastHand = (): string | undefined => fake().calls.filter((c) => c.startsWith('setHand')).at(-1);

  it('a drop across the line LANDS AT ONCE (R-PROG-PACK-14): the wallet drains, the pack joins the hand, one request id; the answer only confirms it', async () => {
    render();
    expect(fake().calls.slice(0, 3)).toEqual(['setShelf:rare,epic', 'setHand:h1', 'setAffordable:rare,epic,box']);
    fire((e) => { e.onPickUp('shelf', 'rare'); });
    expect(document.querySelector('.pks-line-words')).toBeNull(); // the line does not repeat the price (owner 2026-11-26)
    const before = fake().calls.length;
    fire((e) => { e.onDrop('buy', 'rare', R); });
    expect(buys).toHaveLength(1);
    expect(buys[0]!.offerId).toBe('rare');
    expect(buys[0]!.requestId).toMatch(/\S{8,}/);
    expect(document.querySelector('.pks-line-words')).toBeNull();
    // with no answer yet: the stream, then the pack into the hand, then the hand that holds it (a provisional pack)
    const landed = fake().calls.slice(before);
    expect(landed.slice(0, 2)).toEqual(['payAether:rare', 'buySettled:true']);
    expect(landed[2]).toBe(`setHand:h1,pending:${buys[0]!.requestId}:1`);
    expect(landed).toContain('setAffordable:rare,epic');
    expect(balance()).toBe('800 Aether');
    expect(live()).toBe('Bought Rare Pack');
    expect(handLabels()).toEqual(['Rare Pack, Open', 'Rare Pack, Open']);
    // the answer swaps the provisional pack for the real one; nothing else moves
    const mid = fake().calls.length;
    await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
    expect(fake().calls.slice(mid).filter((c) => c.startsWith('setHand')).every((c) => c === 'setHand:h1,n1')).toBe(true);
    expect(lastHand()).toBe('setHand:h1,n1');
    expect(fake().calls.slice(mid).some((c) => c.startsWith('payAether') || c.startsWith('buySettled'))).toBe(false);
    expect(balance()).toBe('800 Aether');
    expect(live()).toBe('Bought Rare Pack');
    expect(handLabels()).toEqual(['Rare Pack, Open', 'Rare Pack, Open']);
    // the parent catches up: the pack is not shown twice
    render({ hand: [owned('h1'), owned('n1')], aether: 800 });
    expect(handLabels()).toHaveLength(2);
    expect(buys).toHaveLength(1);
  });

  it('packs bought while one is in flight land at once too, and are SENT one at a time, in order; the wallet shows the answer less what is still in flight', async () => {
    render();
    fire((e) => { e.onDrop('buy', 'rare', R); });
    fire((e) => { e.onDrop('buy', 'epic', R); });
    expect(fake().calls.filter((c) => c.startsWith('buySettled'))).toEqual(['buySettled:true', 'buySettled:true']);
    expect(handLabels()).toHaveLength(3);
    expect(balance()).toBe('300 Aether');
    // only the first is sent until it answers
    expect(buys.map((b) => b.offerId)).toEqual(['rare']);
    // a pack the wallet no longer covers (300 left) is not bought
    fire((e) => { e.onDrop('buy', 'epic', R); });
    expect(fake().calls.at(-1)).toBe('buySettled:false');
    expect(live()).toBe('Need 200 more Aether');
    // Esc does not close while purchases are in flight, nor does the Close button
    const onClose = vi.fn();
    render({ onClose });
    key('Escape');
    expect(btn('Close')!.disabled).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    // the parent's balance mid-flight is not the shop's (it cannot say what it includes)
    render({ onClose, aether: 1000 });
    expect(balance()).toBe('300 Aether');
    await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
    expect(buys.map((b) => b.offerId)).toEqual(['rare', 'epic']);
    expect(balance()).toBe('300 Aether'); // 800 answered, 500 still in flight
    await settle({ status: 'ok', packs: [owned('n2', 'Epic Pack')], aether: 300 });
    expect(balance()).toBe('300 Aether');
    expect(provisionalIn(lastHand())).toEqual([]);
    expect(lastHand()).toBe('setHand:h1,n1,n2');
    expect(btn('Close')!.disabled).toBe(false);
    key('Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the parent passing the real pack before the answer never shows it twice: the provisional pack stands aside for it', async () => {
    render();
    fire((e) => { e.onDrop('buy', 'rare', R); });
    expect(handLabels()).toHaveLength(2);
    // the store adds the bought pack to the parent's hand, then answers
    render({ hand: [owned('h1'), owned('n1')] });
    expect(handLabels()).toHaveLength(2);
    expect(provisionalIn(lastHand())).toEqual([]);
    await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
    expect(handLabels()).toHaveLength(2);
    expect(lastHand()).toBe('setHand:h1,n1');
  });

  it('a second purchase of the same quote while the first is in flight is a new purchase with its own request id', async () => {
    render();
    fire((e) => { e.onDrop('buy', 'rare', R); });
    fire((e) => { e.onDrop('buy', 'rare', R); });
    await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
    expect(buys).toHaveLength(2);
    expect(buys[1]!.requestId).not.toBe(buys[0]!.requestId);
    await settle({ status: 'ok', packs: [owned('n2')], aether: 600 });
    expect(lastHand()).toBe('setHand:h1,n1,n2');
    expect(balance()).toBe('600 Aether');
  });

  it('a refused purchase flies back to its place on the shelf, told to the scene before the hand drops it; a confirmed one never does', async () => {
    render();
    fire((e) => { e.onDrop('buy', 'rare', R); });
    fire((e) => { e.onDrop('buy', 'epic', R); });
    const temp = provisionalIn(lastHand());
    await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
    expect(fake().calls.some((c) => c.startsWith('takeBack'))).toBe(false);
    const before = fake().calls.length;
    await settle({ status: 'error', reason: 'sold_out' });
    const after = fake().calls.slice(before);
    expect(after.filter((c) => c.startsWith('takeBack'))).toEqual([`takeBack:${temp[1]}>epic`]);
    expect(after[0]).toBe(`takeBack:${temp[1]}>epic`);
    expect(lastHand()).toBe('setHand:h1,n1');
  });

  it('a purchase that rejects is taken back (the pack leaves the hand, the price returns) and keeps its request id: buying the same quote again sends the same id', async () => {
    render();
    fire((e) => { e.onDrop('buy', 'rare', R); });
    await fail();
    expect(lastHand()).toBe('setHand:h1');
    expect(live()).toBe('Could not buy the pack. Try again.');
    expect(balance()).toBe('1000 Aether');
    expect(handLabels()).toEqual(['Rare Pack, Open']);
    fire((e) => { e.onDrop('buy', 'rare', R); });
    await settle({ status: 'error', reason: 'failed' });
    expect(live()).toBe('Could not buy the pack. Try again.');
    fire((e) => { e.onDrop('buy', 'rare', R); });
    expect(buys).toHaveLength(3);
    expect(new Set(buys.map((b) => b.requestId)).size).toBe(1);
    // another offer is another attempt
    await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
    fire((e) => { e.onDrop('buy', 'epic', R); });
    expect(buys[3]!.requestId).not.toBe(buys[0]!.requestId);
  });

  describe('a purchase that never answers', () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    it('settles as failed after BUY_TIMEOUT_MS: the pack is taken back, Close and Esc work again, a retry sends the same id, a late answer changes nothing', async () => {
      const onClose = vi.fn();
      render({ onClose });
      fire((e) => { e.onDrop('buy', 'rare', R); });
      const late = answer!;
      key('Escape');
      expect(onClose).not.toHaveBeenCalled();
      expect(btn('Close')!.disabled).toBe(true);
      act(() => { vi.advanceTimersByTime(BUY_TIMEOUT_MS - 1); });
      expect(handLabels()).toHaveLength(2);
      act(() => { vi.advanceTimersByTime(1); });
      expect(lastHand()).toBe('setHand:h1');
      expect(live()).toBe('Could not buy the pack. Try again.');
      expect(balance()).toBe('1000 Aether');
      expect(btn('Close')!.disabled).toBe(false);
      key('Escape');
      expect(onClose).toHaveBeenCalledTimes(1);
      // the answer the timeout gave up on arrives late: ignored
      const before = fake().calls.length;
      await act(async () => { late.resolve({ status: 'ok', packs: [owned('n1')], aether: 800 }); await flush(); });
      expect(fake().calls.length).toBe(before);
      expect(balance()).toBe('1000 Aether');
      expect(handLabels()).toEqual(['Rare Pack, Open']);
      expect(live()).toBe('Could not buy the pack. Try again.');
      // the retry may have landed: the same request id
      fire((e) => { e.onDrop('buy', 'rare', R); });
      expect(buys).toHaveLength(2);
      expect(buys[1]!.requestId).toBe(buys[0]!.requestId);
      await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
      expect(fake().calls.filter((c) => c.startsWith('buySettled'))).toEqual(['buySettled:true', 'buySettled:true']);
      // a real answer clears its timeout: nothing fires later
      act(() => { vi.advanceTimersByTime(BUY_TIMEOUT_MS * 2); });
      expect(live()).toBe('Bought Rare Pack');
      expect(lastHand()).toBe('setHand:h1,n1');
    });

    it('unmounting with a purchase pending leaves no timeout behind', () => {
      render();
      fire((e) => { e.onDrop('buy', 'rare', R); });
      const timers = vi.getTimerCount();
      m!.unmount(); m = null;
      expect(vi.getTimerCount()).toBeLessThan(timers);
    });
  });

  it('a definite refusal takes the pack back and drops the id: the next attempt sends a new one', async () => {
    render();
    fire((e) => { e.onDrop('buy', 'rare', R); });
    await settle({ status: 'error', reason: 'sold_out' });
    expect(lastHand()).toBe('setHand:h1');
    expect(live()).toBe('Sold out');
    fire((e) => { e.onDrop('buy', 'rare', R); });
    await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
    fire((e) => { e.onDrop('buy', 'rare', R); });
    expect(buys).toHaveLength(3);
    // sold_out, then ok: each answer spent its id
    expect(new Set(buys.map((b) => b.requestId)).size).toBe(3);
  });

  it('price_changed takes the pack back, shows the new price from props, and announces it', async () => {
    render();
    fire((e) => { e.onDrop('buy', 'rare', R); });
    await settle({ status: 'error', reason: 'price_changed' });
    expect(lastHand()).toBe('setHand:h1');
    expect(balance()).toBe('1000 Aether');
    // said at once, before the new quote is here
    expect(live()).toBe('The price changed');
    // new offers quoting the same price (a fresh array, as the lab sends): nothing new is said
    render({ offers: OFFERS.map((o) => ({ ...o })) });
    expect(live()).toBe('The price changed');
    // the parent re-renders with the server's new quote
    render({ offers: OFFERS.map((o) => (o.offerId === 'rare' ? { ...o, price: 250 } : o)) });
    expect(live()).toBe('The price changed. It is now 250 Aether');
    expect(shelfItem('rare').textContent).toContain('250 Aether');
    expect(fake().calls).toContain('setShelf:rare,epic');
    fire((e) => { e.onPickUp('shelf', 'rare'); });
    expect(document.querySelector('.pks-line-words')).toBeNull();
    // a later price move, with no purchase, says nothing new
    render({ offers: OFFERS.map((o) => (o.offerId === 'rare' ? { ...o, price: 300 } : o)) });
    expect(live()).toBe('The price changed. It is now 250 Aether');
  });

  it('price_changed after the parent already sent the new quote announces it at once; a vanished offer says so', async () => {
    render();
    fire((e) => { e.onDrop('buy', 'rare', R); });
    render({ offers: OFFERS.map((o) => (o.offerId === 'rare' ? { ...o, price: 250 } : o)) });
    expect(live()).toBe('Bought Rare Pack');
    await settle({ status: 'error', reason: 'price_changed' });
    expect(live()).toBe('The price changed. It is now 250 Aether');
    fire((e) => { e.onDrop('buy', 'epic', R); });
    render({ offers: OFFERS.filter((o) => o.offerId !== 'epic') });
    await settle({ status: 'error', reason: 'price_changed' });
    expect(live()).toBe('The price changed');
  });

  it("insufficient takes the pack back, announces how much is missing and shows the server's balance", async () => {
    render();
    const handBefore = handLabels();
    fire((e) => { e.onDrop('buy', 'rare', R); });
    await settle({ status: 'error', reason: 'insufficient', aether: 150 });
    expect(lastHand()).toBe('setHand:h1');
    expect(live()).toBe('Need 50 more Aether');
    expect(balance()).toBe('150 Aether');
    expect(handLabels()).toEqual(handBefore);
    // a carried pack the wallet cannot cover says so at the line
    render({ aether: 150 });
    fire((e) => { e.onPickUp('shelf', 'rare'); });
    expect(document.querySelector('.pks-line-words')?.textContent).toBe('Need 50 more Aether');
  });

  it('a pack the wallet cannot cover, let go below the line or its Buy pressed: the wallet pulses once and the shortfall is said', () => {
    render({ aether: 150 });
    fire((e) => { e.onPickUp('shelf', 'rare'); e.onDrop('return', 'rare', R); e.onShort('rare'); });
    expect(gulps.n).toBe(1);
    expect(live()).toBe('Need 50 more Aether');
    expect(buys).toHaveLength(0);
    act(() => { shelfItem('epic').focus(); });
    click(shelfItem('epic'));
    click(btn('Buy for 500 Aether'));
    expect(gulps.n).toBe(2);
    expect(live()).toBe('Need 350 more Aether');
    expect(buys).toHaveLength(0);
    // the reason is spoken, never shown, and the red glow stands ready over the count (R-PROG-PACK-48)
    expect(document.querySelector('.pks-live')!.classList.contains('pks-sr')).toBe(true);
    expect(document.querySelector('.pks-short')).not.toBeNull();
    expect(fake().calls.some((c) => c.startsWith('hopFull'))).toBe(false);
    // a sold-out pack only says so
    render({ aether: 150, offers: [offer('rare', 'Rare Pack', 100, { soldOut: true }), ...OFFERS.slice(1)] });
    fire((e) => { e.onPickUp('shelf', 'rare'); e.onDrop('return', 'rare', R); e.onShort('rare'); });
    expect(gulps.n).toBe(2);
    expect(live()).toBe('Sold out');
  });

  it('a guest outcome takes the pack back: the hand and the wallet are as they were', async () => {
    render();
    fire((e) => { e.onDrop('buy', 'rare', R); });
    await settle({ status: 'error', reason: 'guest' });
    expect(lastHand()).toBe('setHand:h1');
    expect(live()).toBe('Sign in to buy packs');
    expect(handLabels()).toEqual(['Rare Pack, Open']);
    expect(balance()).toBe('1000 Aether');
  });

  it("a server no_room (its counter fuller than the one shown) takes the pack back with the counter's note; the id is spent", async () => {
    render();
    fire((e) => { e.onDrop('buy', 'rare', R); });
    await settle({ status: 'error', reason: 'no_room', aether: 1000 });
    expect(lastHand()).toBe('setHand:h1');
    expect(live()).toBe(NO_ROOM_NOTE);
    expect(balance()).toBe('1000 Aether');
    fire((e) => { e.onDrop('buy', 'rare', R); });
    expect(new Set(buys.map((b) => b.requestId)).size).toBe(2);
  });

  it('an expired offer (the window turned over) takes the pack back and says the shop has new packs; the id is spent', async () => {
    render();
    fire((e) => { e.onDrop('buy', 'rare', R); });
    await settle({ status: 'error', reason: 'expired', aether: 1000 });
    expect(lastHand()).toBe('setHand:h1');
    expect(live()).toBe(EXPIRED_NOTE);
    fire((e) => { e.onDrop('buy', 'rare', R); });
    expect(new Set(buys.map((b) => b.requestId)).size).toBe(2);
  });

  it('Esc is ignored while a modal stands over the shop (the sign-in gate), and closes it again once it is gone', () => {
    const onClose = vi.fn();
    render({ onClose, modalAbove: true });
    key('Escape');
    expect(onClose).not.toHaveBeenCalled();
    render({ onClose, modalAbove: false });
    key('Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a full counter is what answers, not the wallet, even when the Aether is short too (R-PROG-PACK-48)', () => {
    const hand = ['a', 'b', 'c', 'd', 'e'].map((t): OwnedPack => ({ packId: t, look: look(t, t) }));
    render({ hand, aether: 10 });
    fire((e) => { e.onPickUp('shelf', 'epic'); });
    expect(document.querySelector('.pks-line-words')).toBeNull(); // the Aether is not what is in the way
    fire((e) => { e.onDrop('return', 'epic', R); e.onShort('epic'); });
    expect(fake().calls.at(-1)).toBe('hopFull:epic');
    expect(gulps.n).toBe(0);
    expect(live()).toBe(NO_ROOM_NOTE);
    expect(document.querySelector('.pks-live')!.classList.contains('pks-sr')).toBe(true);
  });

  it('marks the page while the shop is up, so the menu behind it rests (R-PROG-PACK-52)', () => {
    render();
    expect(document.documentElement.hasAttribute('data-pks-up')).toBe(true);
    m!.unmount(); m = null;
    expect(document.documentElement.hasAttribute('data-pks-up')).toBe(false);
  });

  describe('opening a whole stack (R-PROG-PACK-51)', () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });
    const running = (): boolean => document.querySelector('[data-testid="fake-stack"]') !== null;
    const all = (): HTMLButtonElement | undefined => [...document.querySelectorAll<HTMLButtonElement>('.pks-openall')][0];
    const epic = (packId: string): OwnedPack => ({ packId, look: look('epic', 'Epic Pack') });
    const open1 = (packId: string): void => { act(() => { stackProps!.onOpened(packId, { packId, pack: look('rare', 'Rare Pack'), cards: [] }); }); };
    const leave = (): void => { act(() => { stackProps!.onClose(); }); expect(running()).toBe(true); act(() => { stackProps!.onClosed(); }); };
    const begin = (): void => {
      render({ hand: [owned('h1'), epic('x'), owned('h2'), owned('h3')] });
      click(all()!);
      act(() => { vi.advanceTimersByTime(OPEN_MS); });
    };

    it('offers it only on a stack of two or more', () => {
      render({ hand: [owned('h1'), epic('x')] });
      expect(all()).toBeUndefined();
      render({ hand: [owned('h1'), epic('x'), owned('h2')] });
      expect(all()!.textContent).toBe('Open all 2');
    });

    it('hands the run every pack of that type, one at a time, and no other; the shop comes back after it', () => {
      begin();
      expect(fake().calls).toContain('playFromCounter:h1');
      expect(running()).toBe(true);
      expect(document.querySelector('[data-testid="fake-opener"]')).toBeNull();
      expect(stackProps!.count).toBe(3);
      for (const id of ['h1', 'h2', 'h3']) { expect(stackProps!.next()).toBe(id); open1(id); }
      expect(stackProps!.next()).toBeNull();
      leave();
      expect(running()).toBe(false);
      expect(handLabels()).toEqual(['Epic Pack, Open']);
    });

    it('the packs a stopped run left sealed stay on the counter', () => {
      begin();
      open1('h1');
      leave();
      expect(running()).toBe(false);
      expect(handLabels()).toHaveLength(3);
      expect(all()!.textContent).toBe('Open all 2');
    });

    it('what the run opens joins the session deck, and its duplicates reach the wallet', () => {
      begin();
      open1('h1');
      const r = { packId: 'h1', pack: look('rare', 'Rare Pack'), cards: [{ rewardId: 'x', rarity: 'common' as const, guaranteed: false, duplicate: null }] };
      act(() => { stackProps!.onLanded(r); stackProps!.onAether(20); });
      expect(stackProps!.session).toEqual([r]);
      leave();
      expect(document.querySelector('[data-testid="pks-deck"]')!.getAttribute('aria-label')).toContain('View all 1 rewards');
    });
  });

  describe('playing a hand pack', () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });
    const opener = (): Element | null => document.querySelector('[data-testid="fake-opener"]');

    it('waits for the pack to travel, then hides the scene and mounts PackOpener with that pack alone (one pack at a time: no "Open next")', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack'), owned('h3')] });
      fire((e) => { e.onPickUp('hand', 'h2'); e.onDrop('play', 'h2', R); });
      expect(opener()).toBeNull();
      expect(fake().calls.some((c) => c.startsWith('visible:'))).toBe(false);
      act(() => { vi.advanceTimersByTime(OPEN_MS - 1); });
      expect(opener()).toBeNull();
      act(() => { vi.advanceTimersByTime(1); });
      expect(fake().calls.at(-1)).toBe('visible:false:200');
      expect(opener()?.getAttribute('data-queue')).toBe('h2');
      expect(openerProps!.open).toBe(opens);
      expect(openerProps!.entryFadeMs).toBe(200);
    });

    it('a second play during the wait is ignored', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack'), owned('h3')] });
      fire((e) => { e.onDrop('play', 'h2', R); });
      fire((e) => { e.onDrop('play', 'h3', R); });
      act(() => { vi.advanceTimersByTime(OPEN_MS * 3); });
      expect(opener()?.getAttribute('data-queue')).toBe('h2');
      expect(fake().calls.filter((c) => c === 'visible:false:200')).toHaveLength(1);
    });

    it('on close of the opener the hand is updated first, then the scene is shown', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack'), owned('h3')] });
      fire((e) => { e.onDrop('play', 'h2', R); });
      act(() => { vi.advanceTimersByTime(OPEN_MS); });
      // the opener opens h2 and h1 (Open next), then closes
      act(() => {
        openerProps!.onOpened!({ packId: 'h2', pack: look('epic', 'Epic Pack'), cards: [] });
        openerProps!.onOpened!({ packId: 'h1', pack: look('rare', 'Rare Pack'), cards: [] });
      });
      const before = fake().calls.length;
      act(() => { openerProps!.onClose!(); });
      expect(fake().calls.slice(before, before + 2)).toEqual(['setHand:h3', 'visible:true:200']);
      act(() => { openerProps!.onClosed!(); });
      expect(fake().calls.filter((c) => c === 'visible:true:200')).toHaveLength(1);
      expect(opener()).toBeNull();
      expect(handLabels()).toEqual(['Rare Pack, Open']);
    });

    it('THE SHOWCASE (R-PROG-PACK-28): the shop comes back behind the end screen with the counter up; a counter pick-up sends the end screen away', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack'), owned('h3')] });
      fire((e) => { e.onDrop('play', 'h2', R); });
      act(() => { vi.advanceTimersByTime(OPEN_MS); });
      act(() => { openerProps!.onOpened!({ packId: 'h2', pack: look('epic', 'Epic Pack'), cards: [] }); });
      expect(document.querySelector('.pks')!.classList.contains('pks-away')).toBe(true);
      const before = fake().calls.length;
      act(() => { openerProps!.showcase!.start(); });
      // the hand as it stands first (the pack just opened has left it), then the room and the counter rise
      expect(fake().calls.slice(before)).toEqual(['setHand:h1,h3', 'showcase:true', 'visible:true:450', 'input:true']);
      const shop = document.querySelector('.pks')!;
      expect(shop.classList.contains('pks-away')).toBe(false);
      expect(shop.classList.contains('pks-busy')).toBe(true); // the bars are back, but take no presses
      expect(shop.hasAttribute('inert')).toBe(false);
      // a second start changes nothing
      act(() => { openerProps!.showcase!.start(); });
      expect(fake().calls.filter((c) => c === 'showcase:true')).toHaveLength(1);
      expect(openerProps!.showcase!.leave).toBe(false);
      // a pack picked up off the counter: the end screen goes (its cards fly to the deck), and only once it has left does
      // the shelf come back, dropping in (owner 2026-12-04)
      fire((e) => { e.onPickUp('hand', 'h1'); });
      expect(openerProps!.showcase!.leave).toBe(true);
      expect(fake().calls).not.toContain('showcase:false');
      act(() => { openerProps!.onClose!(); openerProps!.onClosed!(); });
      expect(fake().calls.filter((c) => c === 'showcase:false')).toHaveLength(1);
      expect(opener()).toBeNull();
      // the next pack plays as any other
      fire((e) => { e.onDrop('play', 'h1', R); });
      act(() => { vi.advanceTimersByTime(OPEN_MS); });
      expect(opener()?.getAttribute('data-queue')).toBe('h1');
      expect(openerProps!.showcase!.leave).toBe(false);
    });

    it('THE SHOWCASE: a counter pick-up while the cards are still going keeps the shop up, and a pack dropped on the pedestal meanwhile waits there and plays once the end screen has gone', () => {
      // (owner 2026-12-04: "if you pull a card to open from the counter too early it gets buggy. it will glitch")
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack'), owned('h3')] });
      fire((e) => { e.onDrop('play', 'h2', R); });
      act(() => { vi.advanceTimersByTime(OPEN_MS); });
      act(() => { openerProps!.onOpened!({ packId: 'h2', pack: look('epic', 'Epic Pack'), cards: [] }); });
      act(() => { openerProps!.showcase!.start(); });
      fire((e) => { e.onPickUp('hand', 'h1'); });
      // the shop never reads as away while the end screen's cards are still flying to the deck
      const shop = document.querySelector('.pks')!;
      expect(shop.classList.contains('pks-away')).toBe(false);
      expect(shop.hasAttribute('inert')).toBe(false);
      // dropped on the pedestal before the end screen has gone: it charges there, and is not sent back
      const before = fake().calls.length;
      fire((e) => { e.onDrop('play', 'h1', R); });
      expect(fake().calls.slice(before)).toContain('charge:true');
      expect(fake().calls.slice(before)).not.toContain('visible:true:200');
      // the end screen leaves: the parked pack is not unparked by the shop coming back
      act(() => { openerProps!.onClose!(); });
      expect(fake().calls.slice(before)).not.toContain('visible:true:200');
      act(() => { openerProps!.onClosed!(); });
      expect(opener()).toBeNull();
      // and then it plays
      act(() => { vi.advanceTimersByTime(OPEN_MS); });
      expect(opener()?.getAttribute('data-queue')).toBe('h1');
      expect(openerProps!.showcase!.leave).toBe(false);
    });

    it('THE SHOWCASE: the duplicates\x27 Aether counts up in the wallet as it arrives, and is not streamed in again on the way back', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack')] });
      fire((e) => { e.onDrop('play', 'h2', R); });
      act(() => { vi.advanceTimersByTime(OPEN_MS); });
      act(() => { openerProps!.showcase!.start(); });
      expect(openerProps!.showcase!.aetherTo()).not.toBeUndefined();
      act(() => { openerProps!.showcase!.aether(4, false); });
      expect(tallyTargets.at(-1)).toBe(1004);
      act(() => { openerProps!.showcase!.aether(10, true); });
      expect(tallyTargets.at(-1)).toBe(1010);
      act(() => { openerProps!.showcase!.aether(12, true); }); // (landed: no more)
      expect(tallyTargets.at(-1)).toBe(1010);
      // the parent's balance with the refund arrives while the opener is up; Return to shop lands on it with no second stream
      render({ hand: [owned('h1')], aether: 1010 });
      act(() => { openerProps!.onClose!(); });
      expect(fake().calls).not.toContain('gain');
      expect(fake().calls).toContain('showcase:false'); // (the end screen has left: the shelf drops back in)
      expect(tallyTargets.at(-1)).toBe(1010);
      expect(balance()).toBe('1010 Aether');
    });

    it('THE SESSION DECK (R-PROG-PACK-29): the cards stow into the deck, which opens a grid of the session, a row a pack, Equip under every card', () => {
      const card = (n: number, dup = false) => ({ rewardId: `unknown-${n}`, rarity: 'common' as const, guaranteed: false, duplicate: dup ? { aether: 5 } : null });
      const onClose = vi.fn();
      // every pull offers Equip in the grid, a duplicate included (anyCopy)
      const equip = { state: vi.fn((_c: unknown, anyCopy?: boolean) => (anyCopy ? 'equip' as const : null)), equip: vi.fn(async () => true) };
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack'), owned('h3')], onClose, equip });
      const deck = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('[data-testid="pks-deck"]')!;
      // mounted from the start (the cards need somewhere to fly), but hidden and out of reach while empty
      expect(deck().classList.contains('pks-deck-empty')).toBe(true);
      fire((e) => { e.onDrop('play', 'h2', R); });
      act(() => { vi.advanceTimersByTime(OPEN_MS); });
      act(() => { openerProps!.onOpened!({ packId: 'h2', pack: look('epic', 'Epic Pack'), cards: [card(1), card(2), card(3, true), card(4), card(5)] }); });
      act(() => { openerProps!.showcase!.start(); });
      // the first card to land brings the pack into the deck, and every landing throws a burst (the last a big one)
      // (owner 2026-12-04: "some pulsing burst of energy when the cards land in the session deck")
      expect(document.querySelector('.pks-deck-glow')).toBeNull();
      act(() => { openerProps!.showcase!.landed!(false); });
      expect(deck().classList.contains('pks-deck-empty')).toBe(false);
      expect(document.querySelectorAll('.pks-deck-glow:not(.pks-deck-big), .pks-deck-ring:not(.pks-deck-big)')).toHaveLength(2);
      act(() => { openerProps!.showcase!.landed!(true); });
      expect(document.querySelectorAll('.pks-deck-glow.pks-deck-big, .pks-deck-ring.pks-deck-big')).toHaveLength(2);
      act(() => { openerProps!.onClose!(); openerProps!.onClosed!(); });
      // the pack's cards are in the deck (once: the landing already added it)
      expect(deck().classList.contains('pks-deck-empty')).toBe(false);
      expect(deck().getAttribute('aria-label')).toBe('View all 5 rewards from this session');
      expect(document.querySelector('.pks-deck-count')?.textContent).toBe('5');
      expect(document.querySelector('.pks-rip')).toBeNull(); // (owner 2026-12-04: no "Keep on Rippin'" line)
      // the deck opens the grid: every card, with the shop inert under it
      click(deck());
      const grid = document.querySelector('[data-testid="pks-session"]')!;
      expect(grid.querySelectorAll('.pks-session-tile')).toHaveLength(5);
      const name = (n: number): string => rewardPreview(`unknown-${n}`).label.name;
      expect([...grid.querySelectorAll('.pks-session-tile')].map((t) => t.getAttribute('aria-label')))
        .toEqual([`${name(1)}, new`, `${name(2)}, new`, `${name(3)}, duplicate, +5 Aether`, `${name(4)}, new`, `${name(5)}, new`]);
      // one row for the pack, named, with Equip under every card (the duplicate too)
      expect([...grid.querySelectorAll('.pks-session-row')].map((r) => r.getAttribute('aria-label'))).toEqual(['Epic Pack']);
      // each row is its own band, tinted in its pack's colour (owner 2026-12-04: "build the bands")
      expect(grid.querySelector('.pks-session-row')!.classList.contains('r-epic')).toBe(true);
      expect(grid.querySelector('.pks-session-pack-name')?.textContent).toBe('Epic Pack');
      expect(grid.querySelectorAll('.pks-session-equip')).toHaveLength(5);
      // the scroll cue is always laid out (reaching the bottom never moves the button): only its opacity changes
      expect(grid.querySelector('.pks-session-cue')).not.toBeNull();
      expect(document.querySelector('.pks')!.hasAttribute('inert')).toBe(true);
      // Esc closes the grid, not the shop
      key('Escape');
      expect(document.querySelector('[data-testid="pks-session"]')).toBeNull();
      expect(onClose).not.toHaveBeenCalled();
      expect(document.querySelector('.pks')!.hasAttribute('inert')).toBe(false);
      // and its Return to shop closes it too
      click(deck());
      click(btn('Return to shop'));
      expect(document.querySelector('[data-testid="pks-session"]')).toBeNull();
    });

    it('THE SESSION DECK: the newest pack leads the grid', () => {
      const card = (n: number) => ({ rewardId: `unknown-${n}`, rarity: 'common' as const, guaranteed: false, duplicate: null });
      render({ hand: [owned('h1')] });
      const openOne = (id: string, n: number): void => {
        fire((e) => { e.onDrop('play', id, R); });
        act(() => { vi.advanceTimersByTime(OPEN_MS); });
        act(() => { openerProps!.onOpened!({ packId: id, pack: look('epic', 'Epic Pack'), cards: [card(n)] }); });
        act(() => { openerProps!.showcase!.start(); });
        act(() => { openerProps!.onClose!(); openerProps!.onClosed!(); });
      };
      openOne('h1', 1);
      render({ hand: [owned('h2', 'Epic Pack')] });
      openOne('h2', 2);
      click(document.querySelector('[data-testid="pks-deck"]'));
      const name = (n: number): string => rewardPreview(`unknown-${n}`).label.name;
      expect([...document.querySelectorAll('.pks-session-tile')].map((t) => t.getAttribute('aria-label'))).toEqual([`${name(2)}, new`, `${name(1)}, new`]);
    });

    it('a play from a button or the hand item (no drag) hides the scene and mounts the opener at once', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack')] });
      click(btns('Rare Pack, Open')[0]);
      expect(fake().calls.at(-1)).toBe('visible:false:200');
      expect(opener()?.getAttribute('data-queue')).toBe('h1');
      expect(fake().calls).not.toContain('input:false');
    });

    it('while the pack travels the shop is busy: input is off, Buy and a second Open do nothing, then input returns on close', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack')] });
      fire((e) => { e.onDrop('play', 'h2', R); });
      expect(fake().calls.at(-1)).toBe('input:false');
      // a Buy press (the tag's button) and a second Open press
      click(shelfItem('epic'));
      click(btn('Buy for 500 Aether'));
      expect(buys).toHaveLength(0);
      click(btns('Rare Pack, Open')[0]);
      fire((e) => { e.onPickUp('shelf', 'rare'); e.onDrop('buy', 'rare', R); });
      expect(buys).toHaveLength(0);
      expect(fake().calls.at(-1)).toBe('buySettled:false');
      act(() => { vi.advanceTimersByTime(OPEN_MS); });
      expect(opener()?.getAttribute('data-queue')).toBe('h2');
      const before = fake().calls.length;
      act(() => { openerProps!.onClose!(); openerProps!.onClosed!(); });
      expect(fake().calls.slice(before)).toContain('input:true');
    });

    it('on close, focus returns to the played hand item if it is still in the hand, else to the dialog', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack')] });
      click(btns('Rare Pack, Open')[0]);
      act(() => { openerProps!.onClose!(); });
      expect(document.activeElement?.getAttribute('data-pack')).toBe('h1');
      act(() => { openerProps!.onClosed!(); });
      click(btns('Epic Pack, Open')[0]);
      act(() => { openerProps!.onOpened!({ packId: 'h2', pack: look('epic', 'Epic Pack'), cards: [] }); openerProps!.onClose!(); openerProps!.onClosed!(); });
      expect(document.activeElement).toBe(document.querySelector('.pks'));
    });

    it('the way back is a crossfade: the shop rises as the opener starts to leave, and the opener unmounts only when its fade is done', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack')] });
      click(btns('Rare Pack, Open')[0]);
      expect(openerProps!.exitFadeMs).toBe(200);
      expect(document.querySelector('.pks')!.classList.contains('pks-away')).toBe(true);
      const before = fake().calls.length;
      act(() => { openerProps!.onClose!(); });
      // the shop comes back now: its words and the scene rise while the opener fades out over it
      expect(document.querySelector('.pks')!.classList.contains('pks-away')).toBe(false);
      expect(fake().calls.slice(before)).toEqual(['setHand:h1,h2', 'visible:true:200']);
      expect(opener()).not.toBeNull();
      // nothing can be played or picked up until the opener has gone
      click(btns('Epic Pack, Open')[0]);
      expect(opener()?.getAttribute('data-queue')).toBe('h1');
      act(() => { openerProps!.onClosed!(); });
      expect(opener()).toBeNull();
      expect(fake().calls.slice(before)).toEqual(['setHand:h1,h2', 'visible:true:200', 'input:true']);
    });

    it('Aether that arrives while the opener is up (a refund) is held, then streams in once on the way back and the wallet lands on it', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack')] });
      click(btns('Rare Pack, Open')[0]);
      tallyTargets.length = 0;
      render({ hand: [owned('h2', 'Epic Pack')], aether: 1300 });
      expect(tallyTargets).not.toContain(1300);
      expect(fake().calls).not.toContain('gain');
      act(() => { openerProps!.onClose!(); });
      expect(fake().calls.filter((c) => c === 'gain')).toHaveLength(1);
      expect(tallyTargets.at(-1)).toBe(1300);
      // the whole refund floats up beside the gem as a flat +N (owner 2026-11-27)
      expect(document.querySelector('.pks-refund')?.textContent).toBe('+300');
      act(() => { openerProps!.onClosed!(); });
      expect(fake().calls.filter((c) => c === 'gain')).toHaveLength(1);
      expect(balance()).toBe('1300 Aether');
    });

    it('behind the opener the shop is inert and hidden from readers, and buys nothing; both lift as the opener leaves', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack')] });
      const root = document.querySelector('.pks')!;
      expect(root.hasAttribute('inert')).toBe(false);
      click(btns('Rare Pack, Open')[0]);
      expect(root.hasAttribute('inert')).toBe(true);
      expect(root.getAttribute('aria-hidden')).toBe('true');
      // a Buy press (the hidden list's item, then its Buy) and a drop across the line do nothing
      click(shelfItem('epic'));
      click(btn('Buy for 500 Aether'));
      fire((e) => { e.onDrop('buy', 'rare', R); });
      expect(buys).toHaveLength(0);
      expect(fake().calls.at(-1)).toBe('buySettled:false');
      act(() => { openerProps!.onClose!(); });
      expect(root.hasAttribute('inert')).toBe(false);
      expect(root.hasAttribute('aria-hidden')).toBe(false);
      // still fading out over the shop: nothing is bought until it has gone
      click(btn('Buy for 500 Aether'));
      expect(buys).toHaveLength(0);
      act(() => { openerProps!.onClosed!(); });
      expect(root.hasAttribute('inert')).toBe(false);
      click(shelfItem('epic'));
      click(btn('Buy for 500 Aether'));
      expect(buys.map((b) => b.offerId)).toEqual(['epic']);
    });

    it('a confirmed pack plays while a purchase is in flight; a provisional one waits for its answer, then opens as the real pack', async () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack')] });
      act(() => { shelfItem('epic').focus(); });
      click(shelfItem('epic'));
      click(btn('Buy for 500 Aether'));
      expect(buys).toHaveLength(1);
      // the pack already in the hand opens at once
      click(btns('Rare Pack, Open')[0]);
      expect(opener()?.getAttribute('data-queue')).toBe('h1');
      act(() => { openerProps!.onClose!(); openerProps!.onClosed!(); });
      await settle({ status: 'ok', packs: [owned('n1', 'Epic Pack')], aether: 500 });
      m!.unmount(); m = null;
      // reduced grid: the just-bought pack's Open waits for the purchase, then opens it under its real id
      render({ reducedMotion: true, hand: [owned('h1')] });
      click(btn('Buy for 200 Aether'));
      click(btns('Open')[1]);
      expect(opener()).toBeNull();
      await settle({ status: 'ok', packs: [owned('n2')], aether: 800 });
      expect(opener()?.getAttribute('data-queue')).toBe('n2');
    });

    it('a provisional pack dropped on the pedestal waits there; it travels to the opener once confirmed, or leaves the pedestal if refused', async () => {
      render({ hand: [owned('h1', 'Epic Pack')] });
      fire((e) => { e.onDrop('buy', 'rare', R); });
      const temp = provisionalIn(lastHand())[0]!;
      fire((e) => { e.onPickUp('hand', temp); e.onDrop('play', temp, R); });
      expect(fake().calls).not.toContain('input:false');
      const sent = fake().calls.length;
      await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
      expect(fake().calls.slice(sent)).toContain('input:false');
      act(() => { vi.advanceTimersByTime(OPEN_MS); });
      expect(opener()?.getAttribute('data-queue')).toBe('n1');
      act(() => { openerProps!.onClose!(); openerProps!.onClosed!(); });
      // refused: the pack leaves the hand and the pedestal, and nothing opens
      fire((e) => { e.onDrop('buy', 'rare', R); });
      const temp2 = provisionalIn(lastHand())[0]!;
      fire((e) => { e.onPickUp('hand', temp2); e.onDrop('play', temp2, R); });
      const before = fake().calls.length;
      await settle({ status: 'error', reason: 'sold_out' });
      const after = fake().calls.slice(before);
      expect(after).toContain('visible:true:200');
      // it flies back to its place on the shelf: the scene hears it before the hand drops it or the charge stops
      const back = after.indexOf(`takeBack:${temp2}>rare`);
      expect(back).toBeGreaterThanOrEqual(0);
      expect(after.findIndex((c) => c.startsWith('setHand'))).toBeGreaterThan(back);
      expect(after.indexOf('charge:false')).toBeGreaterThan(back);
      act(() => { vi.advanceTimersByTime(OPEN_MS * 2); });
      expect(opener()).toBeNull();
      expect(live()).toBe('Sold out');
    });

    it('a pick-up while a provisional pack waits on the pedestal puts it down: it no longer opens by itself', async () => {
      render({ hand: [owned('h1', 'Epic Pack')] });
      fire((e) => { e.onDrop('buy', 'rare', R); });
      const temp = provisionalIn(lastHand())[0]!;
      fire((e) => { e.onPickUp('hand', temp); e.onDrop('play', temp, R); });
      fire((e) => { e.onPickUp('hand', 'h1'); e.onDrop('return', 'h1', R); });
      await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
      act(() => { vi.advanceTimersByTime(OPEN_MS * 2); });
      expect(opener()).toBeNull();
    });

    it('a play that will not happen (the shop busy) sends the carried pack back off the pedestal', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack')] });
      fire((e) => { e.onDrop('play', 'h2', R); });
      fire((e) => { e.onDrop('play', 'h1', R); });
      expect(fake().calls.at(-1)).toBe('visible:true:200');
    });

    it('every pedestal play charges up: it starts at the drop, lets go (the pulse) after travel + the rise, and the opener takes over after the settle', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack')] });
      fire((e) => { e.onPickUp('hand', 'h2'); e.onDrop('play', 'h2', R); });
      expect(fake().calls).toContain('charge:true');
      act(() => { vi.advanceTimersByTime(SHOP_PLAY_TRAVEL_MS + SHOP_PLAY_CHARGE_MS - 1); });
      expect(opener()).toBeNull();
      expect(fake().calls).not.toContain('releaseCharge');
      act(() => { vi.advanceTimersByTime(1); });
      expect(fake().calls).toContain('releaseCharge');
      expect(opener()).toBeNull(); // the pulse and the settle play first
      act(() => { vi.advanceTimersByTime(SHOP_PLAY_PULSE_MS - 1); });
      expect(opener()).toBeNull();
      act(() => { vi.advanceTimersByTime(1); });
      const c = fake().calls;
      expect(c.indexOf('releaseCharge')).toBeGreaterThan(-1);
      expect(c.indexOf('releaseCharge')).toBeLessThan(c.lastIndexOf('visible:false:200'));
      expect(opener()?.getAttribute('data-queue')).toBe('h2');
    });

    it('the transition waits for the pulse: while it charges the bars stay up (taking no presses), and they leave as it pulses', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack')] });
      const shell = (): Element => document.querySelector('.pks')!;
      fire((e) => { e.onPickUp('hand', 'h2'); e.onDrop('play', 'h2', R); });
      expect(shell().classList.contains('pks-away')).toBe(false);
      expect(shell().classList.contains('pks-busy')).toBe(true);
      act(() => { vi.advanceTimersByTime(SHOP_PLAY_TRAVEL_MS + SHOP_PLAY_CHARGE_MS - 1); });
      expect(shell().classList.contains('pks-away')).toBe(false);
      act(() => { vi.advanceTimersByTime(1); });
      expect(fake().calls).toContain('releaseCharge');
      expect(shell().classList.contains('pks-away')).toBe(true);
    });

    it('a purchase confirmed during the charge waits only for what is left of it (timed from the drop)', async () => {
      render({ hand: [owned('h1', 'Epic Pack')] });
      fire((e) => { e.onDrop('buy', 'rare', R); });
      const temp = provisionalIn(lastHand())[0]!;
      fire((e) => { e.onPickUp('hand', temp); e.onDrop('play', temp, R); });
      expect(fake().calls.filter((c) => c === 'charge:true')).toHaveLength(1);
      act(() => { vi.advanceTimersByTime(300); });
      await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
      expect(fake().calls.filter((c) => c === 'charge:true')).toHaveLength(1); // the charge goes on, never restarts
      act(() => { vi.advanceTimersByTime(OPEN_MS - 300 - 1); });
      expect(opener()).toBeNull();
      act(() => { vi.advanceTimersByTime(1); });
      expect(opener()?.getAttribute('data-queue')).toBe('n1');
    });

    it('a slow confirmation holds the charge at the top; on the answer it pulses at once and the opener follows the settle', async () => {
      render({ hand: [owned('h1', 'Epic Pack')] });
      fire((e) => { e.onDrop('buy', 'rare', R); });
      const temp = provisionalIn(lastHand())[0]!;
      fire((e) => { e.onPickUp('hand', temp); e.onDrop('play', temp, R); });
      act(() => { vi.advanceTimersByTime(OPEN_MS + 2000); });
      expect(opener()).toBeNull();
      expect(fake().calls).not.toContain('charge:false');
      expect(fake().calls).not.toContain('releaseCharge');
      await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
      act(() => { vi.advanceTimersByTime(0); });
      expect(fake().calls).toContain('releaseCharge');
      expect(opener()).toBeNull();
      act(() => { vi.advanceTimersByTime(SHOP_PLAY_PULSE_MS); });
      expect(opener()?.getAttribute('data-queue')).toBe('n1');
    });

    it('a refusal during the charge stops it and nothing opens', async () => {
      render({ hand: [owned('h1', 'Epic Pack')] });
      fire((e) => { e.onDrop('buy', 'rare', R); });
      const temp = provisionalIn(lastHand())[0]!;
      fire((e) => { e.onPickUp('hand', temp); e.onDrop('play', temp, R); });
      await settle({ status: 'error', reason: 'sold_out' });
      expect(fake().calls).toContain('charge:false');
      act(() => { vi.advanceTimersByTime(OPEN_MS * 2); });
      expect(opener()).toBeNull();
      expect(fake().calls).not.toContain('releaseCharge');
    });

    it('a play from a button never charges (no pedestal carry)', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack')] });
      click(btns('Rare Pack, Open')[0]);
      expect(fake().calls).not.toContain('charge:true');
      expect(opener()?.getAttribute('data-queue')).toBe('h1');
    });

    it('unmounting during the wait leaves no timer firing', () => {
      render({ hand: [owned('h1'), owned('h2', 'Epic Pack')] });
      fire((e) => { e.onDrop('play', 'h2', R); });
      const pending = vi.getTimerCount();
      const calls = fake().calls;
      m!.unmount(); m = null;
      expect(vi.getTimerCount()).toBeLessThan(pending);
      act(() => { vi.advanceTimersByTime(OPEN_MS * 2); });
      expect(calls.some((c) => c === 'visible:false:200')).toBe(false);
    });
  });

  it('keyboard: Enter selects, Enter on Buy purchases and the pack lands at once; Escape does nothing while it is in flight', async () => {
    const onClose = vi.fn();
    render({ onClose });
    // focus looks at the pack (scrolling it onto the pedestal) and Enter (a button's click) selects it
    act(() => { shelfItem('epic').focus(); });
    expect(fake().calls.at(-1)).toBe('scrollBy:1');
    expect(document.querySelector('[data-testid="pks-tag"]')?.textContent).toContain('Guarantees 1 ');
    expect(btn('Buy for 500 Aether')).toBeUndefined();
    click(shelfItem('epic'));
    const buyBtn = btn('Buy for 500 Aether');
    expect(buyBtn).toBeTruthy();
    expect(document.activeElement).toBe(buyBtn);
    // Enter on Buy: the purchase lands now (no carried pack: never buySettled), the scene's input stays on
    const before = fake().calls.length;
    click(buyBtn);
    expect(buys.map((b) => b.offerId)).toEqual(['epic']);
    const after = fake().calls.slice(before);
    expect(after).toContain('payAether:epic');
    expect(after.some((c) => c.startsWith('buySettled') || c.startsWith('input:'))).toBe(false);
    expect(provisionalIn(lastHand())).toHaveLength(1);
    expect(live()).toBe('Bought Epic Pack');
    expect(document.activeElement).toBe(shelfItem('epic'));
    key('Escape');
    expect(onClose).not.toHaveBeenCalled();
    await settle({ status: 'ok', packs: [owned('n1', 'Epic Pack')], aether: 500 });
    expect(lastHand()).toBe('setHand:h1,n1');
    expect(document.activeElement).toBe(shelfItem('epic'));
    key('Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the first mount plays the entrance once: the words start away (pks-enter) and are released two frames later; never under reduced motion', async () => {
    render();
    const root = document.querySelector('.pks')!;
    expect(root.classList.contains('pks-enter')).toBe(true);
    await act(async () => { await new Promise((r) => setTimeout(r, 80)); });
    expect(root.classList.contains('pks-enter')).toBe(false);
    m!.unmount(); m = null;
    render({ reducedMotion: true });
    expect(document.querySelector('.pks')!.classList.contains('pks-enter')).toBe(false);
    expect(document.querySelector('.pks')!.classList.contains('pks-still')).toBe(true);
  });

  it('the reward gauge counts purchases toward a free Epic Pack: words, medallion and a lit pip per purchase', () => {
    const gauge = () => {
      const g = document.querySelector('.pks-guarantee')!;
      return { words: g.querySelector('.pks-guarantee-words')?.textContent, medal: g.querySelector('img')?.getAttribute('src') ?? '',
        pips: g.querySelectorAll('.pks-pip').length, lit: g.querySelectorAll('.pks-pip:not(.pks-pip-off)').length, claim: !!g.querySelector('.pks-reward-claim') };
    };
    render({ reward: { rarity: 'epic', every: 15, progress: 6, ready: 0 } });
    expect(gauge()).toMatchObject({ words: '9 more packs for a free Epic Pack', pips: 15, lit: 6, claim: false });
    expect(gauge().medal).toContain('ascent_rarity_epic');
    render({ reward: { rarity: 'epic', every: 15, progress: 14, ready: 0 } });
    expect(gauge()).toMatchObject({ words: '1 more pack for a free Epic Pack', lit: 14 });
    m!.unmount(); m = null;
    render({ reducedMotion: true, reward: { rarity: 'epic', every: 15, progress: 2, ready: 0 } });
    expect(gauge()).toMatchObject({ words: '13 more packs for a free Epic Pack', lit: 2 });
  });

  it('a waiting reward glows and says so; a click claims it and its pack joins the counter, or waits beside a full one', async () => {
    const claims: string[] = [];
    let n = 0;
    const legend = { kind: 'rarity', id: 'rarity-epic', name: 'Epic Pack', guaranteedFloor: 'epic' } as const;
    const claimReward: PackShopProps['claimReward'] = async (requestId) => { claims.push(requestId); return { status: 'ok', packs: [{ packId: `r${++n}`, look: legend }] }; };
    render({ reducedMotion: true, claimReward, reward: { rarity: 'epic', every: 15, progress: 0, ready: 1 } });
    const g = document.querySelector('.pks-guarantee')!;
    expect(g.classList.contains('pks-reward-ready')).toBe(true);
    expect(g.querySelector('.pks-guarantee-words')?.textContent).toBe('Click to receive your reward');
    await act(async () => { (document.querySelector('[data-testid="pks-reward-claim"]') as HTMLElement).click(); await flush(); });
    expect(claims).toHaveLength(1);
    expect(live()).toBe('Epic Pack received');
    expect(document.body.textContent).toContain('Epic Pack');
    // a full counter (5 pack types): the reward waits beside it
    m!.unmount(); m = null;
    const full = Array.from({ length: 5 }, (_, i): OwnedPack => ({ packId: `f${i}`, look: { kind: 'rarity', id: `t${i}`, name: `Type ${i}`, guaranteedFloor: 'rare' } }));
    render({ reducedMotion: true, hand: full, claimReward, reward: { rarity: 'epic', every: 15, progress: 0, ready: 2 } });
    expect(document.querySelector('.pks-reward-n')?.textContent).toBe('x2');
    await act(async () => { (document.querySelector('[data-testid="pks-reward-claim"]') as HTMLElement).click(); await flush(); });
    expect(live()).toBe('Epic Pack received. No room on the counter, so it waits beside it');
    expect(document.querySelector('ul[aria-label="Packs waiting for space"]')?.textContent).toContain('x1');
  });

  it("each tab wears its shelf's lead pack art when an offer on that shelf has art; a shelf with none shows no art", () => {
    const themed = { kind: 'themed', id: 'x', name: 'Themed Pack', guaranteedFloor: 'epic' } as unknown as PackOffer['look'];
    render({
      shelves: [...SHELVES, { id: 'odd', name: 'Odd' }],
      offers: [...OFFERS, offer('t', 'Themed Pack', 100, { shelf: 'odd', look: themed })],
    });
    const art = (name: string) => btn(name)!.querySelector('.pks-tab-art')?.getAttribute('src') ?? null;
    expect(art('Packs')).toMatch(/packs\/.+\.webp$/);
    expect(art('Boxes')).toMatch(/packs\/.+\.webp$/);
    expect(art('Odd')).toBeNull();
  });

  it("the tag leaves what the pack beside it shows (symbol, price, sale, stock) to the pack; the grid card, with no pack beside it, keeps them (R-PROG-PACK-25)", () => {
    const deal = [offer('rare', 'Rare Pack', 160, { fullPrice: 200, stock: 3, newToYou: { unowned: 10, total: 40 } }), ...OFFERS.slice(1)];
    render({ reducedMotion: true, offers: deal });
    const card = document.querySelector('.pks-card')!;
    for (const part of ['.pks-card-medal', '.pks-card-price', '.pks-off', '.pks-stock']) expect(card.querySelector(part)).not.toBeNull();
    m!.unmount(); m = null;
    render({ offers: deal });
    fire((e) => { e.onHover('rare', R); });
    const tag = document.querySelector('[data-testid="pks-tag"]')!;
    for (const part of ['.pks-tag-medal', '.pks-tag-price', '.pks-off', '.pks-stock']) expect(tag.querySelector(part)).toBeNull();
    expect(tag.textContent).toContain('Guarantees 1 Rare or better');
    expect(tag.textContent).not.toContain('left today');
    expect(tag.querySelector('.pks-bar')).toBeNull();
    expect(tag.textContent).not.toContain('new to you');
  });

  it("a Rarity pack's tag shows its server odds, cards 1-4 and card 5; a Category and a style pack's tag shows none (R-PROG-PACK-12)", () => {
    // the odds the server sends are `rarityPackOdds` (the roll's own numbers); the tag draws exactly what it is handed
    const odds = rarityPackOdds('rare');
    const category = { kind: 'category', id: 'category-emote', name: 'Emote Pack', guaranteedFloor: 'common' } as const;
    const style = { kind: 'themed', id: 'themed-plushie', name: 'Plushie Pack', guaranteedFloor: 'common' } as const;
    render({
      offers: [offer('rare', 'Rare Pack', 175, { odds }), offer('cat', 'Emote Pack', 200, { look: category }), offer('sty', 'Plushie Pack', 200, { look: style })],
    });
    const rowsOf = (root: Element): string[][] => [...root.querySelectorAll('.pks-odds-row')].map((r) =>
      [r.querySelector('.pks-odds-label')!.textContent!, ...[...r.querySelectorAll('.pks-odds-r')].map((x) => x.textContent!.trim())]);
    const expected = (label: string, rec: Record<string, number>): string[] =>
      [label, ...COSMETIC_RARITIES.map((r) => (rec[r]! > 0 ? `${rec[r]}%` : '–'))];
    fire((e) => { e.onHover('rare', R); });
    const tag = (): Element => document.querySelector('[data-testid="pks-tag"]')!;
    expect([...tag().querySelectorAll('.pks-odds thead th')].map((x) => x.textContent)).toEqual(COSMETIC_RARITIES.map((r) => RARITY_LABELS[r]));
    expect(rowsOf(tag())).toEqual([expected('Cards 1-4', odds.cards), expected('Card 5', odds.last)]);
    // tenths of a percent read as they are (owner 2026-12-02: "55 / 35 / 7.5 / 2 / .5")
    expect(rowsOf(tag())[0]).toEqual(['Cards 1-4', '55%', '35%', '7.5%', '2%', '0.5%']);
    expect(rowsOf(tag())[1]).toEqual(['Card 5', '–', '77.8%', '16.7%', '4.4%', '1.1%']);
    expect(tag().querySelector('.pks-odds-r.r-epic')).not.toBeNull();
    fire((e) => { e.onHover('cat', R); });
    expect(tag().textContent).toContain('Emote Pack');
    expect(tag().querySelector('[data-testid="pks-odds"]')).toBeNull();
    fire((e) => { e.onHover('sty', R); });
    expect(tag().textContent).toContain('Plushie Pack');
    expect(tag().querySelector('[data-testid="pks-odds"]')).toBeNull();
    // a Common pack's card 5 rolls like the rest: one line for all five
    render({ offers: [offer('common', 'Common Pack', 100, { odds: rarityPackOdds('common') })] });
    fire((e) => { e.onHover('common', R); });
    expect(rowsOf(tag())).toEqual([expected('Cards 1-5', rarityPackOdds('common').cards)]);
    // the reduced-motion grid card is the tag's twin: the same odds on the Rarity card, none on the others
    render({ reducedMotion: true, offers: [offer('rare', 'Rare Pack', 175, { odds }), offer('cat', 'Emote Pack', 200, { look: category })] });
    const cards = [...document.querySelectorAll('.pks-card')];
    expect(cards).toHaveLength(2);
    expect(rowsOf(cards[0]!)).toEqual([expected('Cards 1-4', odds.cards), expected('Card 5', odds.last)]);
    expect(cards[1]!.querySelector('[data-testid="pks-odds"]')).toBeNull();
    expect(document.querySelector('[title]')).toBeNull();
  });

  it('reduced motion renders the grid with Buy and Open buttons and no scene', async () => {
    render({ reducedMotion: true, hand: [owned('h1'), owned('h2', 'Epic Pack')] });
    expect(fakes).toHaveLength(0);
    expect(document.querySelector('.pks-fx')).toBeNull();
    expect(btn('Buy for 200 Aether')).toBeTruthy();
    expect(btn('Buy for 500 Aether')).toBeTruthy();
    expect(btns('Open')).toHaveLength(2);
    click(btn('Buy for 200 Aether'));
    expect(buys.map((b) => b.offerId)).toEqual(['rare']);
    await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
    expect(btns('Open')).toHaveLength(3);
    expect(balance()).toBe('800 Aether');
    // a box on its own shelf
    click(btn('Boxes'));
    expect(btn('Buy for 1000 Aether')!.getAttribute('aria-disabled')).toBe('true');
    expect(document.body.textContent).toContain('Need 200 more Aether');
    click(btn('Buy for 1000 Aether'));
    expect(buys).toHaveLength(1);
    click(btns('Open')[1]);
    expect(document.querySelector('[data-testid="fake-opener"]')?.getAttribute('data-queue')).toBe('h2');
  });

  it('reduced motion: each grid card and each owned pack wears its pack art, as the shelf does', () => {
    render({ reducedMotion: true, hand: [owned('h1'), owned('h2', 'Epic Pack')] });
    const cardArt = [...document.querySelectorAll('.pks-card .pks-card-art')].map((i) => i.getAttribute('src'));
    expect(cardArt).toHaveLength(2);
    expect(cardArt.every((src) => !!src && /\.(webp|png)$/.test(src))).toBe(true);
    expect(document.querySelector('.pks-card-art')!.getAttribute('alt')).toBe('');
    expect(document.querySelectorAll('.pks-owned .pks-owned-art')).toHaveLength(2);
    // a look with no art yet stands its rarity's medallion there
    const themed = { kind: 'themed', id: 'x', name: 'Themed Pack', guaranteedFloor: 'epic' } as unknown as PackOffer['look'];
    render({ reducedMotion: true, offers: [offer('t', 'Themed Pack', 100, { look: themed })] });
    expect(document.querySelector('.pks-card .pks-card-art')!.getAttribute('src')).toContain('ascent_rarity_epic');
  });

  it('an empty shelf and an empty hand render without throwing; a hand of 30 announces 30 packs', () => {
    render({ shelves: [], offers: [], hand: [] });
    expect(document.body.textContent).toContain('Nothing on this shelf');
    expect(document.body.textContent).toContain('Your hand, 0 packs');
    expect(fake().calls.slice(0, 3)).toEqual(['setShelf:', 'setHand:', 'setAffordable:']);
    const thirty = Array.from({ length: 30 }, (_, i) => owned('p' + i));
    render({ shelves: [], offers: [], hand: thirty });
    expect(document.body.textContent).toContain('Your hand, 30 packs');
    expect(handLabels()).toHaveLength(30);
    // the counter takes 8 of one type (owner 2026-11-26); the other 22 wait beside it, counted
    expect(fake().calls).toContain('setHand:' + thirty.slice(0, 8).map((p) => p.packId).join(','));
    expect(document.querySelector('.pks-waiting')?.textContent).toContain('x22');
  });

  it('the wallet rolls down once, by the stream, even when the parent sends the new balance mid-stream', async () => {
    holdStream = true;
    render();
    tallyTargets.length = 0; // (the mount's own target, the starting balance)
    fire((e) => { e.onDrop('buy', 'rare', R); });
    await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
    act(() => { stream!(0.25, false); });
    render({ aether: 800, hand: [owned('h1'), owned('n1')] }); // the caller updates its own balance on the answer
    act(() => { stream!(0.5, false); stream!(0.75, false); });
    act(() => { stream!(1, true); });
    const t = [...tallyTargets];
    for (let i = 1; i < t.length; i++) expect(t[i]!).toBeLessThanOrEqual(t[i - 1]!);
    expect(t).toEqual([950, 900, 850, 800]);
  });

  it('a scene torn down mid-stream (reduced motion turns on) finishes the stream: later balances reach the counter', async () => {
    holdStream = true;
    render();
    tallyTargets.length = 0;
    fire((e) => { e.onDrop('buy', 'rare', R); });
    await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
    act(() => { stream!(0.5, false); });
    expect(tallyTargets).toEqual([900]);
    render({ reducedMotion: true }); // the scene is destroyed; its flows never report done
    expect(fake().calls.at(-1)).toBe('destroy');
    expect(tallyTargets.at(-1)).toBe(800); // the counter lands on the answered balance
    act(() => { stream!(1, true); }); // a stale callback, were one to come, changes nothing
    expect(tallyTargets.at(-1)).toBe(800);
    render({ reducedMotion: true, aether: 650 });
    expect(tallyTargets.at(-1)).toBe(650);
    expect(balance()).toBe('650 Aether');
  });

  it('a teardown mid-stream lands on a balance the parent sent during the stream', async () => {
    holdStream = true;
    render();
    tallyTargets.length = 0;
    fire((e) => { e.onDrop('buy', 'rare', R); });
    await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
    act(() => { stream!(0.25, false); });
    render({ aether: 790 }); // deferred while the stream runs
    render({ aether: 790, reducedMotion: true });
    expect(tallyTargets).toEqual([950, 790]);
  });

  it('a parent balance that lands before the answer waits for the stream', async () => {
    holdStream = true;
    render();
    tallyTargets.length = 0; // (the mount's own target, the starting balance)
    fire((e) => { e.onDrop('buy', 'rare', R); });
    render({ aether: 800 });
    expect(tallyTargets).toEqual([]); // no roll yet: the stream will carry it
    await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
    act(() => { stream!(0.5, false); stream!(1, true); });
    expect(tallyTargets).toEqual([900, 800]);
    // a later change with no stream in flight still moves the counter
    render({ aether: 1200 });
    expect(tallyTargets.at(-1)).toBe(1200);
  });

  it('two identical outcomes in a row are both spoken: the region empties when a purchase starts', async () => {
    render();
    const region = document.querySelector('.pks-live')!;
    const seen: string[] = [];
    // every change the region goes through (records, not its text when the observer runs: that is only the last one)
    const obs = new MutationObserver((recs) => {
      for (const rec of recs) {
        if (rec.type === 'characterData') seen.push((rec.target as Text).data);
        else seen.push(rec.addedNodes.length ? (rec.addedNodes[0]!.textContent ?? '') : '');
      }
    });
    obs.observe(region, { childList: true, characterData: true, subtree: true });
    try {
      fire((e) => { e.onDrop('buy', 'rare', R); });
      await settle({ status: 'ok', packs: [owned('n1')], aether: 800 });
      fire((e) => { e.onDrop('buy', 'rare', R); });
      await settle({ status: 'ok', packs: [owned('n2')], aether: 600 });
      await act(async () => { await flush(); });
      // "Bought Rare Pack" twice, with the region emptied in between (so the second is heard)
      expect(seen.filter((s) => s === 'Bought Rare Pack')).toHaveLength(2);
      expect(seen.join('|')).toMatch(/Bought Rare Pack\|\|+Bought Rare Pack/);
      fire((e) => { e.onDrop('buy', 'rare', R); });
      await fail();
      fire((e) => { e.onDrop('buy', 'rare', R); });
      await fail();
      await act(async () => { await flush(); });
      expect(seen.filter((s) => s === 'Could not buy the pack. Try again.')).toHaveLength(2);
    } finally { obs.disconnect(); }
  });

  it("Escape is the shop's own key: it closes the shop and the game's Esc listener (Settings) never hears it", () => {
    const onClose = vi.fn();
    const appEsc = vi.fn();
    const game = (e: KeyboardEvent): void => { if (e.key === 'Escape') appEsc(); };
    window.addEventListener('keydown', game);
    try {
      render({ onClose });
      key('Escape');
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(appEsc).not.toHaveBeenCalled();
    } finally { window.removeEventListener('keydown', game); }
  });

  it('keyboard: after a buy focus stays on the bought pack; a refused one keeps it there, the keys still work, and a retry sends the same id', async () => {
    render();
    act(() => { shelfItem('rare').focus(); });
    click(shelfItem('rare'));
    const buyBtn = btn('Buy for 200 Aether')!;
    expect(document.activeElement).toBe(buyBtn);
    click(buyBtn);
    expect(document.activeElement).toBe(shelfItem('rare'));
    await fail();
    expect(document.activeElement).toBe(shelfItem('rare'));
    // the dialog's arrow keys still reach the scene
    act(() => { shelfItem('rare').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); });
    expect(fake().calls.at(-1)).toBe('scrollBy:1');
    // and a retry from the same pack sends the same request id
    click(shelfItem('rare'));
    click(btn('Buy for 200 Aether'));
    expect(buys.map((b) => b.requestId)).toEqual([buys[0]!.requestId, buys[0]!.requestId]);
  });

  it('the rack starts on the middle offer: keyboard focus scrolls from there', () => {
    const five = ['a', 'b', 'c', 'd', 'e'].map((id) => offer(id, id.toUpperCase() + ' Pack', 100));
    render({ offers: five });
    act(() => { shelfItem('a').focus(); });
    expect(fake().calls.at(-1)).toBe('scrollBy:-2');
    act(() => { shelfItem('e').focus(); });
    expect(fake().calls.at(-1)).toBe('scrollBy:4');
  });

  it('a shelf with a featured pack keeps its order and opens on that pack: keyboard focus scrolls from it, on every tab change', () => {
    const five = ['a', 'b', 'c', 'd', 'e'].map((id) => offer(id, id.toUpperCase() + ' Pack', 100, id === 'd' ? { badge: 'featured' } : {}));
    render({ offers: [...five, offer('box', 'Rare Box', 1000, { shelf: 'boxes', contains: 10, badge: 'new' })] });
    expect(fake().calls[0]).toBe('setShelf:a,b,c,d,e');
    act(() => { shelfItem('a').focus(); });
    expect(fake().calls.at(-1)).toBe('scrollBy:-3');
    click(btn('Boxes'));
    click(btn('Packs'));
    act(() => { shelfItem('e').focus(); });
    expect(fake().calls.at(-1)).toBe('scrollBy:1');
  });
});

// owner 2026-11-27: "a 'Shop refreshes in: HH:MM:SS' ticker in the top left"
describe('shownHandOf', () => {
  it('a provisional pack stands aside for a new parent pack of its look, one for one; an old pack or another look never covers it', () => {
    const p1 = owned('pending:a:1'), p2 = owned('pending:b:1');
    const base = new Set(['h1']);
    const bases = new Map([[p1.packId, base], [p2.packId, base]]);
    const ids = (xs: readonly OwnedPack[]): string => xs.map((x) => x.packId).join(',');
    expect(ids(shownHandOf([owned('h1')], [p1, p2], new Set(), bases))).toBe('h1,pending:a:1,pending:b:1');
    expect(ids(shownHandOf([owned('h1'), owned('n1')], [p1, p2], new Set(), bases))).toBe('h1,n1,pending:b:1');
    expect(ids(shownHandOf([owned('h1'), { packId: 'e1', look: look('epic', 'Epic Pack') }], [p1], new Set(), bases))).toBe('h1,e1,pending:a:1');
    expect(ids(shownHandOf([owned('h1')], [p1], new Set()))).toBe('h1,pending:a:1');
  });
});

describe('the refresh countdown', () => {
  it('reads HH:MM:SS and never goes negative', () => {
    expect(refreshClock(0)).toBe('00:00:00');
    expect(refreshClock(-5000)).toBe('00:00:00');
    expect(refreshClock(3_723_000)).toBe('01:02:03');
    expect(refreshClock(23 * 3600_000 + 59 * 60_000 + 59_500)).toBe('24:00:00');
  });
});

describe('a pack\'s contents (R-PROG-PACK-24)', () => {
  const EMOTE: PackOffer = offer('emo', 'Emote Pack', 200, { look: { kind: 'category', id: 'category-emote', name: 'Emote Pack', guaranteedFloor: 'common' } });
  const panel = (): HTMLElement | null => document.querySelector('.pkc');
  const tiles = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.pkc-tile')];
  const shopEl = (): HTMLElement => document.querySelector<HTMLElement>('.pks')!;

  it('the scene asks to look inside a shelf pack: every item its last card can be, owned lit and the rest greyed, and the shop inert under it', () => {
    const ids = packContentsItems(EMOTE.look).map((c) => c.id);
    render({ offers: [...OFFERS, EMOTE], owned: new Set([ids[0]!]) });
    fire((e) => { e.onInspect('shelf', 'emo'); });
    expect(tiles().map((t) => t.dataset.item).sort()).toEqual([...ids].sort());
    expect(tiles().filter((t) => t.classList.contains('owned')).map((t) => t.dataset.item)).toEqual([ids[0]]);
    expect(tiles().filter((t) => t.classList.contains('missing'))).toHaveLength(ids.length - 1);
    expect(document.querySelector('[data-testid="pkc-total"]')?.textContent).toBe(`1/${ids.length} owned`);
    expect(shopEl().hasAttribute('inert')).toBe(true);
  });

  it('a Rarity pack shows only its rarity and says the last card can be higher', () => {
    render();
    fire((e) => { e.onInspect('shelf', 'rare'); });
    expect(tiles().length).toBeGreaterThan(10);
    expect(tiles().every((t) => t.classList.contains('r-rare'))).toBe(true);
    expect(panel()!.textContent).toContain('can also be a higher rarity');
  });

  it('a sealed pack on the counter opens too; an id nobody holds opens nothing', () => {
    render();
    fire((e) => { e.onInspect('hand', 'nope'); });
    expect(panel()).toBeNull();
    fire((e) => { e.onInspect('hand', 'h1'); });
    expect(panel()).not.toBeNull();
  });

  it('Esc closes it and not the shop; its X, a press outside and a right-click close it too', () => {
    const onClose = vi.fn();
    render({ onClose });
    const open = (): void => { fire((e) => { e.onInspect('shelf', 'rare'); }); expect(panel()).not.toBeNull(); };
    open(); key('Escape');
    expect(panel()).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(shopEl().hasAttribute('inert')).toBe(false);
    open(); click(document.querySelector('.pkc-x'));
    expect(panel()).toBeNull();
    open(); click(panel());
    expect(panel()).toBeNull();
    open();
    const menu = (): void => { act(() => { panel()!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); }); };
    menu(); // the right-click that opened it lands on it: it stays
    expect(panel()).not.toBeNull();
    act(() => { panel()!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); });
    menu();
    expect(panel()).toBeNull();
    key('Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('it buys and plays nothing, and does not open while a purchase is waiting', () => {
    render();
    fire((e) => { e.onInspect('shelf', 'rare'); });
    expect(buys).toHaveLength(0);
    key('Escape');
    fire((e) => { e.onPickUp('shelf', 'rare'); });
    fire((e) => { e.onDrop('buy', 'rare', R); });
    fire((e) => { e.onInspect('shelf', 'epic'); });
    expect(panel()).toBeNull();
  });

  it('the keyboard and the reduced-motion grid each have a way in', () => {
    render();
    click(document.querySelector('[data-look="rare"]'));
    expect(panel()).not.toBeNull();
    m!.unmount(); m = null;
    render({ reducedMotion: true });
    click(document.querySelector('.pks-eye'));
    expect(panel()).not.toBeNull();
  });
});

describe('ready to be seen (R-PROG-PACK-47)', () => {
  const pictures = (done: boolean) => vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(done);
  const frame = async (): Promise<void> => { await act(async () => { await new Promise((r) => setTimeout(r, 60)); }); };
  afterEach(() => { vi.restoreAllMocks(); });

  it('is said once, when the scene is drawn and the page has its own pictures', async () => {
    const pics = pictures(false);
    const onReady = vi.fn();
    render({ onReady });
    await frame();
    expect(onReady).not.toHaveBeenCalled(); // no scene yet
    fire((e) => { e.onReady!(); });
    await frame();
    expect(onReady).not.toHaveBeenCalled(); // a picture is still loading
    pics.mockReturnValue(true);
    await frame();
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('the shop with no scene waits only for its own pictures', async () => {
    pictures(true);
    const onReady = vi.fn();
    render({ onReady, reducedMotion: true });
    await frame();
    expect(onReady).toHaveBeenCalledTimes(1);
  });
});
