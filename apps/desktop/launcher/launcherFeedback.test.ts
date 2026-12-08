// @vitest-environment jsdom
/**
 * The launcher's click sounds and the Enter Ascent sparks (owner 2026-12-08). Pinned here: Enter Ascent plays the
 * End Turn cue and throws sparks as its launch starts, every other control plays the click thock on press (or on a
 * keyboard click), a dim or hidden button plays nothing, reduced motion throws no sparks, and sparks move only
 * transform and opacity for a share of the charge.
 */
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { render } = require('./render.js') as { render: (root: HTMLElement, state: unknown) => void };
const { wireLauncher } = require('./launch.js') as { wireLauncher: (o: Record<string, unknown>) => { dispose(): void } };
const { createSounds, SOUNDS } = require('./sound.js') as {
  createSounds: (o?: { Audio?: unknown }) => (name: string) => void;
  SOUNDS: Record<string, { src: string; volume: number }>;
};
const { emitSparks, clearSparks, COUNT } = require('./sparks.js') as {
  emitSparks: (els: { layer: HTMLElement; button: HTMLElement }, timing: unknown, opts?: { reducedMotion?: boolean; random?: () => number }) => number;
  clearSparks: (layer: HTMLElement) => void;
  COUNT: number;
};

const TIMING = { chargeMs: 500, rippleMs: 500, reducedFadeMs: 300, light: '#fff3cf' };
type Install = 'hidden' | 'dim' | 'lit';
function state(over: { enter?: 'dim' | 'lit'; install?: Install; replay?: boolean; tryAgain?: boolean } = {}) {
  return {
    version: '0.2.29', news: [], timing: TIMING, replay: over.replay ?? false,
    view: {
      load: { label: 'Ready', percent: 100, tryAgain: over.tryAgain ?? false },
      update: over.install && over.install !== 'hidden' ? { label: 'Update ready', percent: 100 } : null,
      install: over.install ?? 'hidden', enter: over.enter ?? 'lit',
    },
  };
}

const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const wired: { dispose(): void }[] = [];

async function mount(first: ReturnType<typeof state>, opts: { reduced?: boolean } = {}) {
  document.body.innerHTML = '<button type="button" data-action="minimise"></button><main></main>'
    + '<div class="launch-light"><div class="launch-ripple"></div><div class="launch-sparks"></div><div class="launch-cover"></div></div>';
  const root = document.querySelector('main') as HTMLElement;
  const light = document.querySelector('.launch-light') as HTMLElement;
  const api = {
    getState: () => Promise.resolve(first), onState: () => () => {}, onAbortLaunch: () => () => {},
    minimise: vi.fn(), close: vi.fn(), install: vi.fn(), tryAgain: vi.fn(), enter: vi.fn(), lightFull: vi.fn(),
  };
  const playSound = vi.fn();
  const sparks = vi.fn();
  wired.push(wireLauncher({
    doc: document, root, light, api, render, playSound, emitSparks: sparks, clearSparks: vi.fn(),
    animate: () => ({ finished: new Promise(() => {}), cancel() {} }),
    matchMedia: (q: string) => ({ matches: !!opts.reduced && q === '(prefers-reduced-motion: reduce)' }),
  }));
  await flush();
  const by = (sel: string) => document.querySelector(sel) as HTMLButtonElement;
  const press = (el: Element, button = 0) => el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button }));
  const mouseClick = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  return { api, playSound, sparks, by, press, mouseClick, light };
}

afterEach(() => {
  wired.splice(0).forEach((w) => w.dispose());
  document.body.innerHTML = '';
});

describe('launcher click sounds', () => {
  it('Enter Ascent plays the End Turn cue once, as the launch starts, and never the thock', async () => {
    const m = await mount(state());
    const enter = m.by('[data-role="enter"]');
    m.press(enter);
    expect(m.playSound).not.toHaveBeenCalled();
    m.mouseClick(enter);
    expect(m.playSound.mock.calls).toEqual([['enter']]);
    expect(m.api.enter).toHaveBeenCalledTimes(1);
    m.mouseClick(enter); // already launching
    expect(m.playSound).toHaveBeenCalledTimes(1);
  });

  it('Enter Ascent throws sparks from the button into the spark layer, with the launch timing', async () => {
    const m = await mount(state());
    m.by('[data-role="enter"]').click();
    expect(m.sparks).toHaveBeenCalledTimes(1);
    const [els, timing, opts] = m.sparks.mock.calls[0]!;
    expect(els.button).toBe(m.by('[data-role="enter"]'));
    expect(els.layer).toBe(m.light.querySelector('.launch-sparks'));
    expect(timing).toBe(TIMING);
    expect(opts).toEqual({ reducedMotion: false });
  });

  it('reduced motion is passed on, so no sparks fly', async () => {
    const m = await mount(state(), { reduced: true });
    m.by('[data-role="enter"]').click();
    expect(m.sparks.mock.calls[0]![2]).toEqual({ reducedMotion: true });
  });

  it('a dim Enter Ascent plays nothing and throws nothing', async () => {
    const m = await mount(state({ enter: 'dim' }));
    const enter = m.by('[data-role="enter"]');
    m.press(enter);
    m.mouseClick(enter);
    expect(m.playSound).not.toHaveBeenCalled();
    expect(m.sparks).not.toHaveBeenCalled();
  });

  it('every other control plays the click thock on the press, once', async () => {
    const m = await mount(state({ install: 'lit', tryAgain: true }));
    for (const sel of ['[data-action="minimise"]', '[data-role="install"]', '[data-action="try-again"]']) {
      m.playSound.mockClear();
      const el = m.by(sel);
      expect(el, sel).not.toBeNull();
      m.press(el);
      m.mouseClick(el);
      expect(m.playSound.mock.calls, sel).toEqual([['click']]);
    }
    expect(m.api.install).toHaveBeenCalledTimes(1);
  });

  it('a keyboard click (no press) still plays the thock; a right press does not', async () => {
    const m = await mount(state({ install: 'lit' }));
    const install = m.by('[data-role="install"]');
    m.press(install, 2);
    expect(m.playSound).not.toHaveBeenCalled();
    install.click(); // detail 0, as Enter or Space on a focused button
    expect(m.playSound.mock.calls).toEqual([['click']]);
  });

  it('a dim Install Update plays nothing', async () => {
    const m = await mount(state({ install: 'dim' }));
    const install = m.by('[data-role="install"]');
    expect(install.disabled).toBe(true);
    m.press(install);
    install.click();
    expect(m.playSound).not.toHaveBeenCalled();
  });

  it('the dev Replay plays the End Turn cue and sparks, and tells the shell nothing', async () => {
    const m = await mount(state({ replay: true }));
    const replay = m.by('[data-role="replay"]');
    m.press(replay);
    m.mouseClick(replay);
    expect(m.playSound.mock.calls).toEqual([['enter']]);
    expect(m.sparks).toHaveBeenCalledTimes(1);
    expect(m.api.enter).not.toHaveBeenCalled();
  });
});

describe('sound.js', () => {
  it('loads both clips up front at the default mix and restarts a clip on each play', () => {
    const made: { src: string; volume: number; preload: string; currentTime: number; play: ReturnType<typeof vi.fn> }[] = [];
    class FakeAudio {
      volume = 1; preload = ''; currentTime = 5; play = vi.fn(() => Promise.reject(new Error('blocked')));
      constructor(public src: string) { made.push(this); }
    }
    const play = createSounds({ Audio: FakeAudio });
    expect(made.map((a) => a.src).sort()).toEqual(['audio/clickthock.mp3', 'audio/combatStart.mp3']);
    const click = made.find((a) => a.src === SOUNDS.click!.src)!;
    expect(click.volume).toBeCloseTo(0.195);
    expect(made.find((a) => a.src === SOUNDS.enter!.src)!.volume).toBeCloseTo(0.32);
    expect(click.preload).toBe('auto');
    play('click');
    play('click');
    expect(click.play).toHaveBeenCalledTimes(2);
    expect(click.currentTime).toBe(0);
    expect(() => play('nope')).not.toThrow();
    expect(made).toHaveLength(2);
  });
});

describe('sparks.js', () => {
  function setup() {
    const layer = document.createElement('div');
    const button = document.createElement('button');
    document.body.append(layer, button);
    button.getBoundingClientRect = () => ({ left: 900, top: 620, width: 232, height: 48, right: 1132, bottom: 668, x: 900, y: 620, toJSON() {} }) as DOMRect;
    const calls: { keyframes: Keyframe[]; options: KeyframeAnimationOptions }[] = [];
    const proto = HTMLElement.prototype as unknown as { animate?: unknown };
    proto.animate = function (keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      calls.push({ keyframes, options });
      return { finished: new Promise(() => {}) };
    };
    return { layer, button, calls, restore: () => { delete proto.animate; } };
  }

  it('throws COUNT sparks that move only transform and opacity, timed as a share of the charge', () => {
    const s = setup();
    try {
      expect(emitSparks({ layer: s.layer, button: s.button }, TIMING)).toBe(COUNT);
      expect(s.layer.querySelectorAll('.spark')).toHaveLength(COUNT);
      for (const c of s.calls) {
        for (const kf of c.keyframes) expect(Object.keys(kf).filter((k) => !['transform', 'opacity', 'offset', 'easing'].includes(k))).toEqual([]);
        expect(c.keyframes[0]!.opacity).toBe(0);
        expect(c.keyframes[c.keyframes.length - 1]!.opacity).toBe(0);
        expect(c.options.duration).toBeGreaterThanOrEqual(TIMING.chargeMs * 0.7);
        expect(c.options.duration).toBeLessThanOrEqual(TIMING.chargeMs * 1.3);
        expect(c.options.delay).toBeLessThanOrEqual(TIMING.chargeMs * 0.7);
        // starts on the button's edge
        const [, x, y] = /translate\(([-\d.]+)px,([-\d.]+)px\)/.exec(String(c.keyframes[0]!.transform))!.map(Number);
        expect(x).toBeGreaterThanOrEqual(900);
        expect(x).toBeLessThanOrEqual(1132);
        expect(y).toBeGreaterThanOrEqual(620);
        expect(y).toBeLessThanOrEqual(668);
        expect(x === 900 || x === 1132 || y === 620 || y === 668).toBe(true);
      }
      emitSparks({ layer: s.layer, button: s.button }, TIMING); // a second launch starts clean
      expect(s.layer.querySelectorAll('.spark')).toHaveLength(COUNT);
      clearSparks(s.layer);
      expect(s.layer.children).toHaveLength(0);
    } finally {
      s.restore();
    }
  });

  it('reduced motion, or a charge of no length, throws none', () => {
    const s = setup();
    try {
      expect(emitSparks({ layer: s.layer, button: s.button }, TIMING, { reducedMotion: true })).toBe(0);
      expect(emitSparks({ layer: s.layer, button: s.button }, { chargeMs: 'x' })).toBe(0);
      expect(s.layer.children).toHaveLength(0);
    } finally {
      s.restore();
    }
  });
});
