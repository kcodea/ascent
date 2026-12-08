// @vitest-environment jsdom
/**
 * The Enter Ascent launch (launch.js): the button charges, a gold-white light ripples out from it until it fills the
 * window, and the page tells the shell once when the light is full. Pinned here: the order and durations of the two
 * animations, that they move only transform and opacity, where the ripple starts and how far it grows, that enter()
 * and lightFull() are each sent once, reduced motion, the launch ignoring repeats, abort, and the dev Replay control.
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
  timing: { chargeMs: number; rippleMs: number; reducedFadeMs: number; light: string };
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
const TIMING = { chargeMs: 510, rippleMs: 470, reducedFadeMs: 290, light: '#fff3cf' };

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
  const ripple = document.createElement('div');
  ripple.className = 'launch-ripple';
  const cover = document.createElement('div');
  cover.className = 'launch-cover';
  light.appendChild(ripple);
  light.appendChild(cover);
  document.body.appendChild(light);

  let push: (s: LauncherState) => void = () => {};
  let abort: () => void = () => {};
  const api = {
    getState: vi.fn(() => Promise.resolve(first)),
    onState: vi.fn((cb: (s: LauncherState) => void) => { push = cb; return () => {}; }),
    onAbortLaunch: vi.fn((cb: () => void) => { abort = cb; return () => {}; }),
    minimise: vi.fn(), close: vi.fn(), install: vi.fn(), tryAgain: vi.fn(),
    enter: vi.fn(), lightFull: vi.fn(),
  };
  const anim = fakeAnimate();
  wired.push(wireLauncher({
    doc: document, root, light, api, render,
    animate: opts.animate === null ? undefined : (opts.animate ?? anim.fn),
    matchMedia: (q: string) => ({ matches: !!opts.reduced && q === '(prefers-reduced-motion: reduce)' }),
  }));
  const enter = () => root.querySelector('[data-role="enter"]') as HTMLButtonElement;
  return {
    root, light, ripple, cover, api, calls: anim.calls, enter,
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

const scaleOf = (kf: Keyframe) => Number(/scale\(([-\d.e]+)\)/.exec(String(kf.transform))![1]);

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
    expect(m.api.lightFull).not.toHaveBeenCalled();
  });

  it('a dim Enter sends nothing and plays nothing', async () => {
    const m = await ready(state({ enter: 'dim' }));
    m.enter().disabled = false; // even if something re-enabled it, the state says dim
    m.enter().click();
    expect(m.api.enter).not.toHaveBeenCalled();
    expect(m.calls).toHaveLength(0);
  });

  it('charge then ripple: two animations in order, chargeMs then rippleMs, on transform and opacity only', async () => {
    const m = await ready(state());
    m.enter().click();
    await flush();
    expect(m.calls).toHaveLength(1);
    const charge = m.calls[0]!;
    expect(charge.el).toBe(m.enter().parentElement); // the button's own glow layer
    expect(charge.options.pseudoElement).toBe('::before');
    expect(charge.options.duration).toBe(TIMING.chargeMs);

    charge.resolve();
    await flush();
    expect(m.calls).toHaveLength(2);
    const ripple = m.calls[1]!;
    expect(ripple.el).toBe(m.ripple);
    expect(ripple.options.duration).toBe(TIMING.rippleMs);

    for (const c of m.calls) {
      expect(c.options.fill).toBe('forwards');
      expect(c.keyframes.length).toBeGreaterThanOrEqual(2);
      for (const kf of c.keyframes) {
        for (const key of Object.keys(kf)) expect(['transform', 'opacity', 'offset', 'easing']).toContain(key);
      }
    }
    // The charge tightens (scale falls) and brightens (opacity rises).
    const ck = charge.keyframes;
    expect(scaleOf(ck[ck.length - 1]!)).toBeLessThan(scaleOf(ck[0]!));
    expect(Number(ck[ck.length - 1]!.opacity)).toBeGreaterThan(Number(ck[0]!.opacity));
  });

  it('the ripple starts at the button centre and its final scale covers the farthest window corner', async () => {
    const m = await ready(state());
    m.enter().click();
    m.calls[0]!.resolve();
    await flush();
    const cx = 900 + 232 / 2;
    const cy = 620 + 48 / 2;
    const left = parseFloat(m.ripple.style.left);
    const top = parseFloat(m.ripple.style.top);
    const w = parseFloat(m.ripple.style.width);
    const h = parseFloat(m.ripple.style.height);
    expect(w).toBe(h);
    expect(left + w / 2).toBeCloseTo(cx, 5);
    expect(top + h / 2).toBeCloseTo(cy, 5);

    const kfs = m.calls[1]!.keyframes;
    expect(scaleOf(kfs[0]!)).toBeLessThan(0.2); // from about nothing
    const W = window.innerWidth;
    const H = window.innerHeight;
    const far = Math.max(Math.hypot(cx, cy), Math.hypot(W - cx, cy), Math.hypot(cx, H - cy), Math.hypot(W - cx, H - cy));
    const reach = scaleOf(kfs[kfs.length - 1]!) * (w / 2);
    expect(reach).toBeGreaterThanOrEqual(far * 1.1 - 1e-6);
    expect(reach).toBeLessThan(far * 1.2);
    // the light is the light colour
    expect(m.ripple.style.background).toMatch(/#fff3cf|255, 243, 207/);
  });

  it('lightFull() is sent when the ripple finishes, once', async () => {
    const m = await ready(state());
    m.enter().click();
    m.calls[0]!.resolve();
    await flush();
    expect(m.api.lightFull).not.toHaveBeenCalled();
    expect(m.cover.style.opacity).not.toBe('1');
    m.calls[1]!.resolve();
    await flush();
    expect(m.api.lightFull).toHaveBeenCalledTimes(1);
    // the full-window solid layer is on, so no edge of the circle can show
    expect(m.cover.style.opacity).toBe('1');
    // later pushes change nothing
    m.push(state());
    await flush();
    expect(m.api.lightFull).toHaveBeenCalledTimes(1);
    expect(m.cover.style.opacity).toBe('1');
    expect(m.enter().disabled).toBe(true);
  });

  it('with no Web Animations, it goes straight to full light and still sends lightFull()', async () => {
    const m = await ready(state(), { animate: null });
    m.enter().click();
    await flush();
    expect(m.cover.style.opacity).toBe('1');
    expect(m.api.lightFull).toHaveBeenCalledTimes(1);
  });

  it('reduced motion: one opacity animation of reducedFadeMs, no charge, no ripple', async () => {
    const m = await ready(state(), { reduced: true });
    m.enter().click();
    await flush();
    expect(m.api.enter).toHaveBeenCalledTimes(1);
    expect(m.calls).toHaveLength(1);
    const fade = m.calls[0]!;
    expect(fade.el).toBe(m.cover);
    expect(fade.options.duration).toBe(TIMING.reducedFadeMs);
    for (const kf of fade.keyframes) for (const key of Object.keys(kf)) expect(['opacity', 'offset', 'easing']).toContain(key);
    expect(fade.keyframes[0]!.opacity).toBe(0);
    expect(fade.keyframes[fade.keyframes.length - 1]!.opacity).toBe(1);
    expect(m.api.lightFull).not.toHaveBeenCalled();
    fade.resolve();
    await flush();
    expect(m.calls).toHaveLength(1);
    expect(m.api.lightFull).toHaveBeenCalledTimes(1);
  });

  it('a second click, or holding Enter, during the launch does nothing', async () => {
    const m = await ready(state());
    m.enter().click();
    m.enter().click(); // disabled: the browser fires nothing
    // a push while launching must not re-enable the button or touch the light
    m.push(state());
    await flush();
    expect(m.enter().disabled).toBe(true);
    // even a click that gets through (a key repeat racing the disable) is ignored
    m.enter().disabled = false;
    m.enter().click();
    m.enter().click();
    await flush();
    expect(m.api.enter).toHaveBeenCalledTimes(1);
    expect(m.calls).toHaveLength(1);
    expect(m.calls[0]!.cancelled).toBe(false);
  });

  it('abort-launch clears the light and the button works again', async () => {
    const m = await ready(state());
    m.enter().click();
    m.calls[0]!.resolve();
    await flush();
    m.abort();
    await flush();
    const fade = m.calls[2]!;
    expect(fade.el).toBe(m.light);
    expect(fade.options.duration).toBe(TIMING.reducedFadeMs);
    expect(fade.keyframes[0]!.opacity).toBe(1);
    expect(fade.keyframes[fade.keyframes.length - 1]!.opacity).toBe(0);
    // the ripple finishing now (it was still running) must not reach full light
    m.calls[1]!.resolve();
    await flush();
    expect(m.api.lightFull).not.toHaveBeenCalled();
    expect(m.cover.style.opacity).not.toBe('1');

    fade.resolve();
    await flush();
    expect(m.calls[0]!.cancelled || m.calls[1]!.cancelled).toBe(true);
    expect(fade.cancelled).toBe(true); // the layer is back to its resting self
    expect(m.cover.style.opacity).toBe('');
    expect(m.enter().disabled).toBe(false);
    expect(m.api.lightFull).not.toHaveBeenCalled();

    m.enter().click();
    await flush();
    expect(m.api.enter).toHaveBeenCalledTimes(2);
    expect(m.calls).toHaveLength(4);
    expect(m.calls[3]!.options.duration).toBe(TIMING.chargeMs);
  });

  it('abort during the charge: the charge stops at once, no ripple ever starts, and the button works again', async () => {
    const m = await ready(state());
    m.enter().click();
    await flush();
    expect(m.calls).toHaveLength(1);
    m.abort();
    await flush();
    // the glow is let go as the clear starts, under the light, so it never snaps back after the fade
    expect(m.calls[0]!.cancelled).toBe(true);
    expect(m.enter().parentElement!.classList.contains('is-charging')).toBe(false);
    expect(m.calls).toHaveLength(2);
    const fade = m.calls[1]!;
    expect(fade.el).toBe(m.light);
    fade.resolve();
    await flush();
    expect(m.calls).toHaveLength(2); // no ripple, ever
    expect(m.enter().disabled).toBe(false);
    expect(m.api.lightFull).not.toHaveBeenCalled();
  });

  it('abort mid-ripple freezes the ripple where it is while the light fades', async () => {
    const m = await ready(state());
    m.enter().click();
    m.calls[0]!.resolve();
    await flush();
    m.abort();
    await flush();
    expect(m.calls[1]!.paused).toBe(true);
    expect(m.calls[1]!.cancelled).toBe(false); // cancelling now would blink the light off before the fade
  });

  it('a double abort clears once', async () => {
    const m = await ready(state());
    m.enter().click();
    m.calls[0]!.resolve();
    await flush();
    m.abort();
    m.abort();
    await flush();
    expect(m.calls).toHaveLength(3); // charge, ripple, ONE fade
    m.calls[2]!.resolve();
    await flush();
    expect(m.enter().disabled).toBe(false);
    m.abort(); // nothing under way: nothing happens
    await flush();
    expect(m.calls).toHaveLength(3);
    m.enter().click();
    await flush();
    expect(m.api.enter).toHaveBeenCalledTimes(2);
    expect(m.calls).toHaveLength(4);
  });

  it('durations come only from timing: a missing or bad one is 0 (straight to the end), never a built-in default', async () => {
    const m = await ready(state({ timing: { light: '#fff3cf', chargeMs: 'x', rippleMs: -5 } }));
    m.enter().click();
    await flush();
    expect(m.calls[0]!.options.duration).toBe(0);
    m.calls[0]!.resolve();
    await flush();
    expect(m.calls[1]!.options.duration).toBe(0);
    m.calls[1]!.resolve();
    await flush();
    expect(m.api.lightFull).toHaveBeenCalledTimes(1);

    const r = await ready(state({ timing: { light: '#fff3cf' } }), { reduced: true });
    r.enter().click();
    await flush();
    expect(r.calls[0]!.options.duration).toBe(0);
  });

  it('the charge glow and the light take their colour from timing.light, and only a plain #rrggbb is written', async () => {
    const m = await ready(state({ timing: { ...TIMING, light: '#abcdef' } }));
    m.enter().click();
    await flush();
    expect(m.enter().parentElement!.style.getPropertyValue('--launch-light')).toBe('#abcdef');
    expect(m.cover.style.background).toMatch(/#abcdef|171, 205, 239/);

    const bad = await ready(state({ timing: { ...TIMING, light: 'red; x: url(evil)' } }));
    bad.enter().click();
    await flush();
    expect(bad.enter().parentElement!.style.getPropertyValue('--launch-light')).toBe('');
    expect(bad.cover.style.background).toBe('');
    expect(bad.ripple.style.background).toBe('');
  });

  it('abort-launch after full light clears it too', async () => {
    const m = await ready(state());
    m.enter().click();
    m.calls[0]!.resolve();
    await flush();
    m.calls[1]!.resolve();
    await flush();
    expect(m.cover.style.opacity).toBe('1');
    m.abort();
    await flush();
    m.calls[2]!.resolve();
    await flush();
    expect(m.cover.style.opacity).toBe('');
    expect(m.enter().disabled).toBe(false);
  });

  it('Replay (state.replay) plays the launch and clears it without sending enter()', async () => {
    vi.useFakeTimers();
    const m = mount(state({ replay: true, enter: 'dim' }));
    await flush();
    m.enter().getBoundingClientRect = () => ({ left: 900, top: 620, width: 232, height: 48, right: 1132, bottom: 668, x: 900, y: 620, toJSON() {} }) as DOMRect;
    const replay = m.replay()!;
    expect(replay).not.toBeNull();
    expect(replay.textContent).toBe('Replay launch');
    replay.click();
    await flush();
    expect(m.calls).toHaveLength(1);
    expect(m.calls[0]!.options.duration).toBe(TIMING.chargeMs);
    m.calls[0]!.resolve();
    await flush();
    expect(m.calls[1]!.options.duration).toBe(TIMING.rippleMs);
    m.calls[1]!.resolve();
    await flush();
    expect(m.cover.style.opacity).toBe('1');
    // held at full light
    await vi.advanceTimersByTimeAsync(399);
    expect(m.calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    await flush();
    expect(m.calls).toHaveLength(3);
    expect(m.calls[2]!.el).toBe(m.light);
    m.calls[2]!.resolve();
    await flush();
    expect(m.cover.style.opacity).toBe('');
    expect(m.api.enter).not.toHaveBeenCalled();
    expect(m.api.lightFull).not.toHaveBeenCalled();
    expect(m.enter().disabled).toBe(true); // still dim: the state says so
    expect(m.replay()!.disabled).toBe(false);
  });

  it('the Replay control is absent when state.replay is false', async () => {
    const m = await ready(state({ replay: false }));
    expect(m.replay()).toBeNull();
    expect(m.root.textContent).not.toContain('Replay');
    m.push(state({ replay: true }));
    expect(m.replay()).not.toBeNull();
    m.push(state({ replay: false }));
    expect(m.replay()).toBeNull();
  });
});
