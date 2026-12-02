// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SD_DEFAULTS } from './shopDealConfig';
import { dealOrder, dealTotalMs, scheduleDealTicks, snapshotOutgoing, startDeal } from './shopDeal';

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
    expect(dealTotalMs(7, SD_DEFAULTS)).toBe(6 * 45 + 220);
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
    const remove = snapshotOutgoing(row, 90);
    remove();
    expect(host.querySelectorAll('.shopdeal-ghost').length).toBe(0);
  });
});

describe('startDeal', () => {
  it('finish removes copies and cancels ticks, idempotent', () => {
    const { host, row } = makeRow();
    const tick = vi.fn();
    const h = startDeal({ row, newUids: ['x', 'y'], tick });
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
  it('handles null row', () => {
    const tick = vi.fn();
    const h = startDeal({ row: null, newUids: ['x'], tick });
    expect(h!.totalMs).toBe(dealTotalMs(1, SD_DEFAULTS));
    vi.advanceTimersByTime(1000);
    expect(tick).toHaveBeenCalledWith(0);
  });
});
