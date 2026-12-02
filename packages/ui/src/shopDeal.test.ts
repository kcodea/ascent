// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SD_DEFAULTS } from './shopDealConfig';
import { applyFanOut, dealOrder, dealTotalMs, dealtUids, scheduleDealTicks, shopDealVariation, snapshotOutgoing, startDeal } from './shopDeal';

function stubBox(el: HTMLElement, left: number, top: number, w: number, h: number): void {
  Object.defineProperty(el, 'offsetLeft', { value: left, configurable: true });
  Object.defineProperty(el, 'offsetTop', { value: top, configurable: true });
  Object.defineProperty(el, 'offsetWidth', { value: w, configurable: true });
  Object.defineProperty(el, 'offsetHeight', { value: h, configurable: true });
}

function makeRow(): { host: HTMLElement; row: HTMLElement } {
  const host = document.createElement('div');
  const row = document.createElement('div');
  Object.defineProperty(row, 'offsetParent', { value: host, configurable: true });
  const mk = (cls: string, uid?: string): HTMLElement => {
    const c = document.createElement('div');
    c.className = cls;
    if (uid) c.setAttribute('data-uid', uid);
    c.id = `id-${uid ?? 'x'}`;
    const inner = document.createElement('span');
    inner.id = `inner-${uid ?? 'x'}`;
    c.appendChild(inner);
    Object.defineProperty(c, 'offsetParent', { value: host, configurable: true });
    stubBox(c, 10, 5, 100, 140);
    row.appendChild(c);
    return c;
  };
  mk('card', 'a');
  mk('card', 'b');
  mk('card dragsrc', 'c');
  host.appendChild(row);
  document.body.appendChild(host);
  return { host, row };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('dealOrder', () => {
  it('rightmost gets 0', () => {
    const o = dealOrder(['a', 'b', 'c']);
    expect(Object.fromEntries(o)).toEqual({ c: 0, b: 1, a: 2 });
  });
  it('empty', () => expect(dealOrder([]).size).toBe(0));
  it('ignores duplicates and empty uids', () => {
    const o = dealOrder(['a', '', 'a', 'b']);
    expect(o.size).toBe(2);
    expect(o.get('b')).toBe(0);
    expect(o.get('a')).toBe(1);
  });
});

describe('dealTotalMs', () => {
  it('formula', () => {
    expect(dealTotalMs(7, SD_DEFAULTS)).toBe(6 * 40 + Math.round(535 * 0.7 + 370));
    expect(dealTotalMs(0, SD_DEFAULTS)).toBe(0);
  });
});

describe('scheduleDealTicks', () => {
  it('fires in order', () => {
    const spy = vi.fn();
    scheduleDealTicks(3, SD_DEFAULTS, spy);
    vi.advanceTimersByTime(dealTotalMs(3, SD_DEFAULTS));
    expect(spy.mock.calls.map((c) => c[0])).toEqual([0, 1, 2]);
  });
  it('cancel stops all', () => {
    const spy = vi.fn();
    const cancel = scheduleDealTicks(3, SD_DEFAULTS, spy);
    cancel();
    vi.advanceTimersByTime(1000);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('snapshotOutgoing', () => {
  it('clones cards, skips dragsrc, auto-removes', () => {
    const { host, row } = makeRow();
    snapshotOutgoing(row, 90);
    const ghosts = host.querySelectorAll('.shopdeal-ghost');
    expect(ghosts.length).toBe(2);
    ghosts.forEach((g) => {
      expect(g.hasAttribute('data-uid')).toBe(false);
      expect(g.id).toBe('');
      expect(g.querySelector('[id]')).toBeNull();
      expect((g as HTMLElement).style.left).toBe('10px');
      expect((g as HTMLElement).style.width).toBe('100px');
    });
    vi.advanceTimersByTime(90);
    expect(host.querySelectorAll('.shopdeal-ghost').length).toBe(0);
  });
  it('remover removes at once', () => {
    const { host, row } = makeRow();
    const copies = snapshotOutgoing(row, 90);
    copies.remove();
    expect(host.querySelectorAll('.shopdeal-ghost').length).toBe(0);
  });
  it('removeFor drops only the named sources copies (a survivor keeps its slot uncovered)', () => {
    const { host, row } = makeRow();
    const copies = snapshotOutgoing(row, 90);
    copies.removeFor(['a', 'zz']);
    const left = [...host.querySelectorAll<HTMLElement>('.shopdeal-ghost')];
    expect(left).toHaveLength(1);
    expect(left[0]!.querySelector('span')).not.toBeNull();
    copies.remove();
    expect(host.querySelectorAll('.shopdeal-ghost').length).toBe(0);
  });
  it('reads every box before appending any copy (one batched layout read, never one per card)', () => {
    const { host, row } = makeRow();
    const log: string[] = [];
    for (const c of Array.from(row.children) as HTMLElement[]) {
      Object.defineProperty(c, 'offsetLeft', { configurable: true, get: () => { log.push('read'); return 10; } });
    }
    const append = host.appendChild.bind(host);
    host.appendChild = (<T extends Node>(n: T): T => { log.push('write'); return append(n); }) as typeof host.appendChild;
    snapshotOutgoing(row, 90);
    expect(log).toEqual(['read', 'read', 'write', 'write']);
  });
});

describe('dealtUids', () => {
  it('only the newcomers, in left-to-right order; survivors excluded', () => {
    expect(dealtUids(['a', 'b', 'sf', 'sp1'], ['n1', 'n2', 'sf', 'sp2'])).toEqual(['n1', 'n2', 'sp2']);
    expect(dealOrder(dealtUids(['a', 'sf'], ['n1', 'sf', 'sp']))).toEqual(new Map([['n1', 1], ['sp', 0]]));
    expect(dealtUids(['a'], ['a'])).toEqual([]);
  });
});

describe('startDeal', () => {
  it('ticks wait for start(); finish cancels a schedule that never started', () => {
    const tick = vi.fn();
    const h = startDeal({ row: null, newUids: ['x', 'y'], tick })!;
    vi.advanceTimersByTime(2000);
    expect(tick).not.toHaveBeenCalled();
    h.finish();
    h.start();
    vi.advanceTimersByTime(2000);
    expect(tick).not.toHaveBeenCalled();
  });
  it('finish removes copies and cancels ticks, idempotent', () => {
    const { host, row } = makeRow();
    const tick = vi.fn();
    const h = startDeal({ row, newUids: ['x', 'y'], tick });
    h!.start();
    expect(h).not.toBeNull();
    expect(host.querySelectorAll('.shopdeal-ghost').length).toBe(2);
    h!.finish();
    h!.finish();
    vi.advanceTimersByTime(2000);
    expect(host.querySelectorAll('.shopdeal-ghost').length).toBe(0);
    expect(tick).not.toHaveBeenCalled();
  });
  it('null when disabled', () => {
    expect(startDeal({ row: null, newUids: ['x'], cfg: { ...SD_DEFAULTS, enabled: false }, tick: () => {} })).toBeNull();
  });
  it('a pre-taken outgoing remover is used instead of snapshotting, and finish calls it', () => {
    const { host, row } = makeRow();
    const outgoing = vi.fn();
    const h = startDeal({ row, outgoing, newUids: ['x'], tick: () => {} });
    expect(host.querySelectorAll('.shopdeal-ghost').length).toBe(0);
    h!.finish();
    h!.finish();
    expect(outgoing).toHaveBeenCalledTimes(1);
  });
  it('handles null row', () => {
    const tick = vi.fn();
    const h = startDeal({ row: null, newUids: ['x'], tick });
    expect(h!.totalMs).toBe(dealTotalMs(1, SD_DEFAULTS));
    h!.start();
    h!.start(); // idempotent: one schedule
    vi.advanceTimersByTime(1000);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(tick).toHaveBeenCalledWith(0);
  });
});

describe('shopDealVariation', () => {
  const base = { ...SD_DEFAULTS, pitchSemis: 1, volJitter: 0.12, thudVolume: 1 };
  it('rand 0 gives the lowest pitch and quietest gain', () => {
    const v = shopDealVariation(base, () => 0);
    expect(v.rate).toBeCloseTo(2 ** (-1 / 12), 6);
    expect(v.gain).toBeCloseTo(0.88, 6);
  });
  it('rand 0.5 is neutral', () => {
    const v = shopDealVariation(base, () => 0.5);
    expect(v.rate).toBe(1);
    expect(v.gain).toBe(1);
  });
  it('no jitter is always neutral', () => {
    const v = shopDealVariation({ ...base, pitchSemis: 0, volJitter: 0 }, Math.random);
    expect(v).toEqual({ rate: 1, gain: 1 });
  });
});

describe('snapshotOutgoing strips replaying animation state from the copies', () => {
  it('removes deal/popin/popdelay, inline animation and --deal-i from each clone root', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const row = document.createElement('div');
    host.appendChild(row);
    const card = document.createElement('div');
    card.className = 'card compact deal popin popdelay';
    card.setAttribute('data-uid', 'a');
    card.style.setProperty('--deal-i', '3');
    card.style.animation = 'sddrop 1s';
    card.style.animationDelay = '1s';
    row.appendChild(card);
    Object.defineProperty(card, 'offsetParent', { value: host });
    const { remove } = snapshotOutgoing(row, 1000);
    const g = host.querySelector<HTMLElement>('.shopdeal-ghost')!;
    expect(g).not.toBeNull();
    for (const c of ['deal', 'popin', 'popdelay']) expect(g.classList.contains(c)).toBe(false);
    expect(g.classList.contains('card')).toBe(true);
    expect(g.style.getPropertyValue('--deal-i')).toBe('');
    expect(g.style.animation).toBe('');
    expect(g.style.animationDelay).toBe('');
    remove();
    host.remove();
  });
});

describe('fan-out (owner reference 2026-12-02)', () => {
  it('dealOrder leftToRight puts the leftmost card first', () => {
    expect(dealOrder(['a', 'b', 'c'], true)).toEqual(new Map([['a', 0], ['b', 1], ['c', 2]]));
  });
  it('applyFanOut writes each card its offset to the row centre, scaled by fanOut', () => {
    const row = document.createElement('div');
    Object.defineProperty(row, 'offsetWidth', { value: 600, configurable: true });
    const mk = (uid: string, left: number): HTMLElement => {
      const el = document.createElement('div');
      el.setAttribute('data-uid', uid);
      Object.defineProperty(el, 'offsetLeft', { value: left, configurable: true });
      Object.defineProperty(el, 'offsetWidth', { value: 100, configurable: true });
      row.appendChild(el);
      return el;
    };
    const a = mk('a', 0);     // centre 50 -> +250 to the row centre (300)
    const b = mk('b', 500);   // centre 550 -> -250
    const c = mk('c', 250);   // not dealt: untouched
    applyFanOut(row, ['a', 'b'], 0.5);
    expect(a.style.getPropertyValue('--deal-dx')).toBe('125px');
    expect(b.style.getPropertyValue('--deal-dx')).toBe('-125px');
    expect(c.style.getPropertyValue('--deal-dx')).toBe('');
  });
});

describe('thud volume knob', () => {
  it('scales the gain and 0 silences it', () => {
    expect(shopDealVariation({ ...SD_DEFAULTS, volJitter: 0, thudVolume: 2 }, () => 0.5).gain).toBe(2);
    expect(shopDealVariation({ ...SD_DEFAULTS, volJitter: 0.12, thudVolume: 0 }, () => 0).gain).toBe(0);
  });
});
