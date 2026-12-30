// @vitest-environment jsdom
/**
 * The Enter Ascent launch (launch.js). The SHELL fades the whole screen to black (owner 2026-12-08: "i want the whole
 * screen to fade to black, not just the launcher"), so on a real Enter this page draws nothing: it sends enter() once,
 * locks its buttons and waits. Pinned here: that, the launch ignoring repeats, an abort unlocking the page, and the dev
 * Replay, whose stand-in is one opacity fade of the page's own cover (duration and colour from the shell's timing).
 */
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface LauncherView {
  load: { label: string; percent: number; tryAgain: boolean };
  update: null | { label: string; percent: number | null };
  install: 'hidden' | 'dim' | 'lit';
  enter: 'dim' | 'lit';
}
interface LauncherState {
  version: string; view: LauncherView; news: unknown[];
  timing: { fadeMs: number; reducedFadeMs: number; light: string };
  replay: boolean;
}
interface Anim { finished: Promise<void>; cancel(): void; pause?(): void }
type AnimateFn = (el: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) => Anim;
interface Wired { dispose(): void }

const require = createRequire(import.meta.url);
const { render } = require('./render.js') as { render: (root: HTMLElement, state: LauncherState) => void };
const { wireLauncher } = require('./launch.js') as {
  wireLauncher: (o: {
    doc: Document; root: HTMLElement; light: HTMLElement; api: unknown;
    render: typeof render; animate?: AnimateFn; matchMedia?: (q: string) => { matches: boolean };
  }) => Wired;
};

// Distinct values, so a duration can only have come from the matching timing field.
const TIMING = { fadeMs: 510, reducedFadeMs: 290, light: '#000000' };

function state(over: { enter?: 'dim' | 'lit'; replay?: boolean; timing?: Record<string, unknown> } = {}): LauncherState {
  return {
    version: '0.2.28',
    news: [],
    view: { load: { label: 'Ready', percent: 100, tryAgain: false }, update: null, install: 'hidden', enter: over.enter ?? 'lit' },
    timing: (over.timing ?? TIMING) as LauncherState['timing'],
    replay: over.replay ?? false,
  };
}

interface Call { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions; resolve(): void; cancelled: boolean; paused: boolean }

/** A fake Web Animations `animate`: records each call; its `finished` resolves when the test says so. */
function fakeAnimate() {
  const calls: Call[] = [];
  const fn: AnimateFn = (el, keyframes, options) => {
    let resolve!: () => void;
    let reject!: (e: Error) => void;
    const finished = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
    finished.catch(() => {});
    const call: Call = { el, keyframes, options, resolve: () => resolve(), cancelled: false, paused: false };
    calls.push(call);
    return { finished, cancel() { call.cancelled = true; reject(new Error('AbortError')); }, pause() { call.paused = true; } };
  };
  return { calls, fn };
}

const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

const wired: Wired[] = [];

function mount(first: LauncherState, opts: { reduced?: boolean; animate?: AnimateFn | null } = {}) {
  const root = document.createElement('main');
  document.body.appendChild(root);
  const light = document.createElement('div');
  light.className = 'launch-light';
  const cover = document.createElement('div');
  cover.className = 'launch-cover';
  light.appendChild(cover);
  document.body.appendChild(light);

  let push: (s: LauncherState) => void = () => {};
  let abort: () => void = () => {};
  const api = {
    getState: vi.fn(() => Promise.resolve(first)),
    onState: vi.fn((cb: (s: LauncherState) => void) => { push = cb; return () => {}; }),
    onAbortLaunch: vi.fn((cb: () => void) => { abort = cb; return () => {}; }),
    minimise: vi.fn(), close: vi.fn(), install: vi.fn(), tryAgain: vi.fn(), openMajor: vi.fn(),
    enter: vi.fn(),
  };
  const anim = fakeAnimate();
  wired.push(wireLauncher({
    doc: document, root, light, api, render,
    animate: opts.animate === null ? undefined : (opts.animate ?? anim.fn),
    matchMedia: (q: string) => ({ matches: !!opts.reduced && q === '(prefers-reduced-motion: reduce)' }),
  }));
  const enter = () => root.querySelector('[data-role="enter"]') as HTMLButtonElement;
  return {
    root, light, cover, api, calls: anim.calls, enter,
    push: (s: LauncherState) => push(s),
    abort: () => abort(),
    replay: () => root.querySelector('[data-role="replay"]') as HTMLButtonElement | null,
  };
}

async function ready(first: LauncherState, opts: { reduced?: boolean; animate?: AnimateFn | null } = {}) {
  const m = mount(first, opts);
  await flush();
  // The button sits at the bottom right, as on the real page.
  m.enter().getBoundingClientRect = () => ({ left: 900, top: 620, width: 232, height: 48, right: 1132, bottom: 668, x: 900, y: 620, toJSON() {} }) as DOMRect;
  return m;
}

beforeEach(() => { vi.useRealTimers(); });
afterEach(() => {
  wired.splice(0).forEach((w) => w.dispose());
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('Enter Ascent launch', () => {
  it('clicking a lit Enter sends enter() at once and disables the button', async () => {
    const m = await ready(state());
    expect(m.enter().disabled).toBe(false);
    m.enter().click();
    expect(m.api.enter).toHaveBeenCalledTimes(1);
    expect(m.enter().disabled).toBe(true);
  });

  it('a dim Enter sends nothing and plays nothing', async () => {
    const m = await ready(state({ enter: 'dim' }));
    m.enter().disabled = false; // even if something re-enabled it, the state says dim
    m.enter().click();
    expect(m.api.enter).not.toHaveBeenCalled();
    expect(m.calls).toHaveLength(0);
  });

  it('a real Enter draws nothing on the page: no cover, no glow, no ripple, no sparks (the shell fades the screen)', async () => {
    const m = await ready(state());
    m.enter().click();
    await flush();
    expect(m.api.enter).toHaveBeenCalledTimes(1);
    expect(m.calls).toHaveLength(0);
    expect(m.cover.style.opacity).toBe('');
    expect(m.enter().parentElement!.className).not.toContain('is-charging');
    expect(m.light.children).toHaveLength(1);
    // pushes while launching change nothing and do not unlock the button
    m.push(state());
    await flush();
    expect(m.enter().disabled).toBe(true);
    expect(m.calls).toHaveLength(0);
  });

  it('a second click, or holding Enter, during the launch does nothing', async () => {
    const m = await ready(state());
    m.enter().click();
    m.enter().click(); // disabled: the browser fires nothing
    await flush();
    // even a click that gets through (a key repeat racing the disable) is ignored
    m.enter().disabled = false;
    m.enter().click();
    m.enter().click();
    await flush();
    expect(m.api.enter).toHaveBeenCalledTimes(1);
  });

  it('abort-launch unlocks the page and the button works again', async () => {
    const m = await ready(state());
    m.enter().click();
    await flush();
    m.abort();
    await flush();
    expect(m.calls).toHaveLength(1);
    const clear = m.calls[0]!;
    expect(clear.el).toBe(m.light);
    expect(clear.options.duration).toBe(TIMING.reducedFadeMs);
    clear.resolve();
    await flush();
    expect(m.enter().disabled).toBe(false);
    m.enter().click();
    await flush();
    expect(m.api.enter).toHaveBeenCalledTimes(2);
  });

  it('a double abort clears once, and an abort with nothing launching does nothing', async () => {
    const m = await ready(state());
    m.abort();
    await flush();
    expect(m.calls).toHaveLength(0);
    m.enter().click();
    await flush();
    m.abort();
    m.abort();
    await flush();
    expect(m.calls).toHaveLength(1);
    m.calls[0]!.resolve();
    await flush();
    m.abort();
    await flush();
    expect(m.calls).toHaveLength(1);
    expect(m.enter().disabled).toBe(false);
  });

  it('with no Web Animations, an abort still unlocks the page', async () => {
    const m = await ready(state(), { animate: null });
    m.enter().click();
    await flush();
    m.abort();
    await flush();
    expect(m.enter().disabled).toBe(false);
  });
});

describe('the dev Replay (state.replay)', () => {
  it('fades the page cover to solid over fadeMs, on opacity only, holds, clears, and never sends enter()', async () => {
    vi.useFakeTimers();
    const m = mount(state({ replay: true }));
    await vi.advanceTimersByTimeAsync(0);
    const replay = m.replay()!;
    expect(replay).not.toBeNull();
    replay.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(m.api.enter).not.toHaveBeenCalled();
    expect(m.calls).toHaveLength(1);
    const fade = m.calls[0]!;
    expect(fade.el).toBe(m.cover);
    expect(fade.options.duration).toBe(TIMING.fadeMs);
    expect(fade.options.fill).toBe('forwards');
    for (const kf of fade.keyframes) for (const key of Object.keys(kf)) expect(['opacity', 'offset', 'easing']).toContain(key);
    expect(fade.keyframes[0]!.opacity).toBe(0);
    expect(fade.keyframes[fade.keyframes.length - 1]!.opacity).toBe(1);
    expect(replay.disabled).toBe(true);
    expect(m.enter().disabled).toBe(true);
    fade.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(m.cover.style.opacity).toBe('1');
    await vi.advanceTimersByTimeAsync(400); // the dev hold, then the clear starts
    expect(m.calls).toHaveLength(2);
    expect(m.calls[1]!.el).toBe(m.light);
    expect(m.calls[1]!.options.duration).toBe(TIMING.reducedFadeMs);
    m.calls[1]!.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(m.cover.style.opacity).toBe('');
    expect(m.enter().disabled).toBe(false);
    expect(replay.disabled).toBe(false);
    expect(m.api.enter).not.toHaveBeenCalled();
  });

  it('reduced motion: the same fade, over reducedFadeMs', async () => {
    const m = await ready(state({ replay: true }), { reduced: true });
    m.replay()!.click();
    await flush();
    expect(m.calls).toHaveLength(1);
    expect(m.calls[0]!.el).toBe(m.cover);
    expect(m.calls[0]!.options.duration).toBe(TIMING.reducedFadeMs);
  });

  it('with no Web Animations, it goes straight to the full cover', async () => {
    const m = await ready(state({ replay: true }), { animate: null });
    m.replay()!.click();
    await flush();
    expect(m.cover.style.opacity).toBe('1');
  });

  it('durations come only from timing: a missing or bad one is 0 (straight to the end), never a built-in default', async () => {
    const m = await ready(state({ replay: true, timing: { light: '#000000', fadeMs: 'x' } }));
    m.replay()!.click();
    await flush();
    expect(m.calls[0]!.options.duration).toBe(0);
    const neg = await ready(state({ replay: true, timing: { light: '#000000', fadeMs: -5 } }));
    neg.replay()!.click();
    await flush();
    expect(neg.calls[0]!.options.duration).toBe(0);
  });

  it('the cover takes its colour from timing.light, and only a plain #rrggbb is written', async () => {
    const m = await ready(state({ replay: true, timing: { ...TIMING, light: '#abcdef' } }));
    m.replay()!.click();
    await flush();
    expect(m.cover.style.background).toBe('rgb(171, 205, 239)');

    const bad = await ready(state({ replay: true, timing: { ...TIMING, light: 'red; x: url(evil)' } }));
    bad.replay()!.click();
    await flush();
    expect(bad.cover.style.background).toBe('');
    expect(bad.calls).toHaveLength(1); // the replay still runs
  });

  it('a news tile opens its note; the Close button, Escape and a click outside the note all close it', async () => {
    const news = [{ kind: 'gameplay', date: '2026-12-07', tag: 'Patch notes', text: 'Cindara is back.', category: 'Balance', pictureUrl: null, details: ['One.'] }];
    const m = await ready({ ...state(), news });
    const note = () => m.root.querySelector('[data-role="note"]') as HTMLElement;
    const open = () => (m.root.querySelector('[data-role="tile-gameplay"]') as HTMLElement).click();
    open();
    expect(note().hidden).toBe(false);
    (m.root.querySelector('[data-role="note-close"]') as HTMLElement).click();
    expect(note().hidden).toBe(true);
    open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(note().hidden).toBe(true);
    open();
    (m.root.querySelector('[data-role="note-card"]') as HTMLElement).click();
    expect(note().hidden).toBe(false); // a click inside the note keeps it open
    note().click();
    expect(note().hidden).toBe(true);
    expect(m.api.enter).not.toHaveBeenCalled();
  });

  it('a tile does not open once Enter Ascent is pressed', async () => {
    const news = [{ kind: 'gameplay', date: '2026-12-07', tag: 'Patch notes', text: 'Cindara is back.', category: 'Balance', pictureUrl: null, details: [] }];
    const m = await ready({ ...state(), news });
    m.enter().click();
    (m.root.querySelector('[data-role="tile-gameplay"]') as HTMLElement).click();
    expect((m.root.querySelector('[data-role="note"]') as HTMLElement).hidden).toBe(true);
  });

  it('the Replay control is absent when state.replay is false', async () => {
    const m = await ready(state());
    expect(m.replay()).toBeNull();
    m.push(state({ replay: true }));
    await flush();
    expect(m.replay()).not.toBeNull();
    m.push(state({ replay: false }));
    await flush();
    expect(m.replay()).toBeNull();
  });

  it('the parchment opens the major update, and not once Enter Ascent is pressed (R-LAUNCHER-12)', async () => {
    const m = await ready({ ...state(), major: { name: 'Shards & Stories' } } as LauncherState);
    const btn = m.root.querySelector('[data-role="major"]') as HTMLElement;
    btn.click();
    expect(m.api.openMajor).toHaveBeenCalledTimes(1);
    m.enter().click();
    btn.click();
    expect(m.api.openMajor).toHaveBeenCalledTimes(1);
  });
});
