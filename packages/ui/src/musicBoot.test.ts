// @vitest-environment jsdom
/**
 * THE MUSIC WIRING (musicBoot.ts, R-MENU-MUSIC-01): only the desktop shell wires the music at once (autoplay needs no
 * gesture there, and the menu theme must start before the loading gate). A browser or a phone defers the whole wire
 * (the AudioContext provider, the first sync, the store subscription) to the player's first gesture, so nothing builds
 * an AudioContext or streams menu.mp3 before it (R-TOUCH-AUDIO-01, the idle SFX-graph build). The returned function
 * also cancels a wire still waiting on that gesture.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __setMusicDepsForTests, MENU_TRACK, musicDebug, type MusicElement } from './music';
import { installMusic } from './musicBoot';
import { useGame } from './store';

let created: string[] = [];
let ctxCalls = 0;
let uninstall: (() => void) | null = null;
const audioContext = (): AudioContext | null => { ctxCalls++; return null; };

const stub = (src: string): MusicElement => ({
  src, preload: 'none', volume: 1, currentTime: 0, duration: NaN, paused: true,
  play() { (this as { paused: boolean }).paused = false; return Promise.resolve(); },
  pause() { (this as { paused: boolean }).paused = true; },
  addEventListener() { /* not needed here */ },
});

beforeEach(() => {
  created = [];
  ctxCalls = 0;
  __setMusicDepsForTests({
    createElement: (src) => { created.push(src); return stub(src); },
    onNextGesture: () => () => {},
  });
  useGame.setState({ showTitle: true, heroChoices: null, practiceSetupOpen: false, replaying: false });
});
afterEach(() => {
  uninstall?.();
  uninstall = null;
  __setMusicDepsForTests(null);
});

const gesture = (type: 'pointerdown' | 'keydown' = 'pointerdown'): void => {
  window.dispatchEvent(new Event(type));
};

describe('installMusic', () => {
  it('off the desktop: no AudioContext and no element before the first gesture', () => {
    uninstall = installMusic({ isDesktop: () => false, audioContext });
    expect(ctxCalls).toBe(0);
    expect(created).toEqual([]);
    expect(musicDebug().phase).toBe('idle');
  });
  it('off the desktop: the first gesture wires it and the title starts the menu theme; a second gesture wires nothing more', () => {
    uninstall = installMusic({ isDesktop: () => false, audioContext });
    gesture('pointerdown');
    expect(created.length).toBe(1);
    expect(created[0].endsWith('/music/menu.mp3')).toBe(true);
    expect(musicDebug().track).toBe(MENU_TRACK);
    expect(ctxCalls).toBe(1);
    gesture('keydown');
    gesture('pointerdown');
    expect(created.length).toBe(1);
    expect(ctxCalls).toBe(1);
  });
  it('a key press counts as the first gesture too', () => {
    uninstall = installMusic({ isDesktop: () => false, audioContext });
    gesture('keydown');
    expect(musicDebug().track).toBe(MENU_TRACK);
  });
  it('in the desktop shell: wires at once, before any gesture', () => {
    uninstall = installMusic({ isDesktop: () => true, audioContext });
    expect(created.length).toBe(1);
    expect(musicDebug().track).toBe(MENU_TRACK);
    expect(ctxCalls).toBe(1);
  });
  it('the returned function cancels a wire still waiting on the gesture', () => {
    const off = installMusic({ isDesktop: () => false, audioContext });
    off();
    gesture('pointerdown');
    expect(created).toEqual([]);
    expect(ctxCalls).toBe(0);
    expect(musicDebug().phase).toBe('idle');
  });
  it('once wired, the store drives it: starting a run stops the menu theme', () => {
    uninstall = installMusic({ isDesktop: () => true, audioContext });
    expect(musicDebug().track).toBe(MENU_TRACK);
    useGame.setState({ showTitle: false, run: { ...useGame.getState().run, mode: 'lobby', sandbox: false } });
    expect(musicDebug().phase).toBe('armed');
  });
  it('uses the real desktop check by default (window.ascentDesktop absent = a browser)', () => {
    vi.stubGlobal('ascentDesktop', undefined);
    uninstall = installMusic({ audioContext });
    expect(created).toEqual([]);
    vi.unstubAllGlobals();
  });
});
