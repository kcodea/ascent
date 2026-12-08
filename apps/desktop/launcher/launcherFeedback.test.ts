// @vitest-environment jsdom
/**
 * The launcher's click sounds (owner 2026-12-08). Pinned here: Enter Ascent plays the End Turn cue as its launch
 * starts, every other control plays the click thock on press (or on a keyboard click), and a dim or hidden button
 * plays nothing. (The sparks first asked for with these sounds were removed the same day, on the owner's word.)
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

const TIMING = { fadeMs: 500, reducedFadeMs: 300, light: '#000000' };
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

async function mount(first: ReturnType<typeof state>) {
  document.body.innerHTML = '<button type="button" data-action="minimise"></button><main></main>'
    + '<div class="launch-light"><div class="launch-cover"></div></div>';
  const root = document.querySelector('main') as HTMLElement;
  const light = document.querySelector('.launch-light') as HTMLElement;
  const api = {
    getState: () => Promise.resolve(first), onState: () => () => {}, onAbortLaunch: () => () => {},
    minimise: vi.fn(), close: vi.fn(), install: vi.fn(), tryAgain: vi.fn(), enter: vi.fn(), lightFull: vi.fn(),
  };
  const playSound = vi.fn();
  wired.push(wireLauncher({
    doc: document, root, light, api, render, playSound,
    animate: () => ({ finished: new Promise(() => {}), cancel() {} }),
    matchMedia: () => ({ matches: false }),
  }));
  await flush();
  const by = (sel: string) => document.querySelector(sel) as HTMLButtonElement;
  const press = (el: Element, button = 0) => el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button }));
  const mouseClick = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  return { api, playSound, by, press, mouseClick, light };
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

  it('a dim Enter Ascent plays nothing', async () => {
    const m = await mount(state({ enter: 'dim' }));
    const enter = m.by('[data-role="enter"]');
    m.press(enter);
    m.mouseClick(enter);
    expect(m.playSound).not.toHaveBeenCalled();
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

  it('the dev Replay plays the End Turn cue and tells the shell nothing', async () => {
    const m = await mount(state({ replay: true }));
    const replay = m.by('[data-role="replay"]');
    m.press(replay);
    m.mouseClick(replay);
    expect(m.playSound.mock.calls).toEqual([['enter']]);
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
