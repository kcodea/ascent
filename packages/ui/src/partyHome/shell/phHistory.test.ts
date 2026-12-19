// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** The browser's history, in miniature: entries, and an asynchronous `back` that fires popstate. Like Chrome, a step back goes from
 *  where the page was when it was ASKED for, whatever was pushed since. */
function fakeHistory() {
  const entries: unknown[] = [null];
  let at = 0;
  const pending: number[] = [];
  let fell = false;
  vi.spyOn(history, 'pushState').mockImplementation((s) => { entries.length = at + 1; entries.push(s); at++; });
  vi.spyOn(history, 'replaceState').mockImplementation((s) => { entries[at] = s; });
  vi.spyOn(history, 'back').mockImplementation(() => { pending.push(at - 1); });
  vi.spyOn(history, 'go').mockImplementation((n) => { pending.push(at + (n ?? 0)); });
  return {
    flush(): void { do { vi.runAllTimers(); const to = pending.shift(); if (to === undefined) continue; if (to < 0) { fell = true; continue; } at = to; window.dispatchEvent(new PopStateEvent('popstate', { state: entries[at] })); } while (pending.length || vi.getTimerCount()); },
    back(): void { pending.push(at - 1); this.flush(); },
    get fell(): boolean { return fell; },
    get at(): number { return at; },
  };
}
const esc = (): boolean => !window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));

describe('R-PH-BACK-LAYERS-01: Esc and Back take the single top layer first', () => {
  let h: ReturnType<typeof fakeHistory>;
  let ph: typeof import('./phHistory');
  const added: [string, EventListener, boolean | undefined][] = [];
  beforeEach(async () => {
    vi.useFakeTimers(); vi.resetModules(); vi.restoreAllMocks(); h = fakeHistory(); ph = await import('./phHistory');
    const real = window.addEventListener.bind(window);
    vi.spyOn(window, 'addEventListener').mockImplementation(((t: string, f: EventListener, o?: boolean) => { added.push([t, f, o]); real(t, f, o); }) as typeof window.addEventListener);
  });
  afterEach(() => { for (const [t, f, o] of added.splice(0)) window.removeEventListener(t, f, o); vi.useRealTimers(); });

  it('off the shell a layer does nothing at all', () => {
    const close = vi.fn();
    ph.phLayer(close)();
    expect(history.pushState).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });
  it('a stack of layers closes from the top, one per press, Esc and Back alike', () => {
    ph.phEnable();
    const order: string[] = [];
    ph.phLayer(() => order.push('menu')); ph.phLayer(() => order.push('page')); ph.phLayer(() => order.push('pop-up'));
    expect(esc()).toBe(true); h.flush();
    expect(order).toEqual(['pop-up']);
    h.back();
    expect(order).toEqual(['pop-up', 'page']);
    expect(esc()).toBe(true); h.flush();
    expect(order).toEqual(['pop-up', 'page', 'menu']);
    expect(esc(), 'nothing left: Esc is the game\'s').toBe(false);
  });
  it('in a game with nothing open Back stays in the game, however many times', () => {
    ph.phEnable();
    for (let i = 0; i < 5; i++) { h.back(); expect(h.at).toBeGreaterThan(0); }
  });
  it('a page under a layer stays: the layer goes first', () => {
    const show = vi.fn();
    ph.phAttach(show);
    ph.phPagePushed('home'); ph.phPagePushed('career');
    const close = vi.fn();
    ph.phLayer(close);
    h.back();
    expect(close).toHaveBeenCalledOnce();
    expect(show).not.toHaveBeenCalled();
    h.back();
    expect(show).toHaveBeenCalledWith('home');
  });
  it('a layer closed by its own control gives its history entry back, in or out of order', () => {
    ph.phEnable();
    const a = vi.fn(); const b = vi.fn();
    const offA = ph.phLayer(a); const offB = ph.phLayer(b);
    const before = h.at;
    offA(); h.flush();
    expect(h.at, 'out of order: nothing moves yet').toBe(before);
    offB(); h.flush();
    expect(h.at).toBe(before - 2);
    expect(a).not.toHaveBeenCalled();
    expect(b).not.toHaveBeenCalled();
  });
  it('a menu that closes as it opens a page never costs an entry, however many times', () => {
    const show = vi.fn();
    ph.phAttach(show);
    ph.phPagePushed('home');
    const home = h.at;
    for (const page of ['settings', 'career', 'collection', 'recent', 'live']) {
      const off = ph.phLayer(vi.fn()); // More opens
      h.flush();
      off(); ph.phPagePushed(page); // a press in it: it closes and the page opens
      h.flush();
    }
    expect(h.at).toBe(home + 5);
    for (const back of ['recent', 'collection', 'career', 'settings', 'home']) { h.back(); expect(show).toHaveBeenLastCalledWith(back); }
    expect(h.fell).toBe(false);
  });
  it('a page opened while a closed menu is still stepping back waits its turn', () => {
    ph.phAttach(vi.fn());
    ph.phPagePushed('home');
    const home = h.at;
    const off = ph.phLayer(vi.fn());
    off(); vi.runAllTimers(); // the step back is on its way
    ph.phPagePushed('career'); h.flush();
    expect(h.at).toBe(home + 1);
  });
  it('a search box with text clears on Esc, and nothing else goes', () => {
    ph.phEnable();
    const close = vi.fn(); ph.phLayer(close);
    const input = document.createElement('input'); input.type = 'search'; input.value = 'imp';
    document.body.append(input); input.focus();
    expect(esc()).toBe(true); h.flush();
    expect(input.value).toBe('');
    expect(close).not.toHaveBeenCalled();
    input.remove();
  });
});
