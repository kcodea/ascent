/**
 * @vitest-environment jsdom
 */
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const holdMusic = vi.hoisted(() => vi.fn());
vi.mock('./music', async (orig) => ({ ...(await orig<typeof import('./music')>()), holdMusic }));

import { IntroFilm } from './IntroFilmPlayer';
import {
  INTRO_END_FADE_MS, INTRO_SKIP_FADE_MS, INTRO_START_CAP_MS, __resetIntroForTests,
  introAutoPlays, introSeen, introUrl, releaseIntro, setIntroShow, watchIntro, type IntroProbe,
} from './introFilm';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
const render = (ui: ReactElement): void => { const host = document.body.appendChild(document.createElement('div')); root = createRoot(host); act(() => root!.render(ui)); };
const cleanup = (): void => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; };
const fire = (el: Element, e: Event): void => { act(() => { el.dispatchEvent(e); }); };
const click = (el: HTMLElement): void => fire(el, new MouseEvent('click', { bubbles: true }));
const key = (k: string): void => fire(document.body, new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

const NEW: IntroProbe = { seen: false, forced: false, dev: false, automated: false, reducedMotion: false, resumableMatch: false };
const film = (): HTMLElement | null => document.querySelector('.introfilm');
const video = (): HTMLVideoElement => document.querySelector('.introfilm-video')!;
const button = (label: string): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>('.introfilm-btn')].find((b) => b.textContent === label);
const flush = (): Promise<void> => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const wait = (ms: number): Promise<void> => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

let play: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  holdMusic.mockClear();
  __resetIntroForTests();
  play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.play = play as unknown as HTMLMediaElement['play'];
  HTMLMediaElement.prototype.pause = vi.fn();
  HTMLMediaElement.prototype.load = vi.fn();
  HTMLMediaElement.prototype.canPlayType = () => 'probably';
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('who the film greets (R-INTRO-FILM-01)', () => {
  it('a player who has not seen it, and nobody else', () => {
    expect(introAutoPlays(NEW)).toBe(true);
    for (const k of ['seen', 'dev', 'automated', 'reducedMotion', 'resumableMatch'] as const) expect(introAutoPlays({ ...NEW, [k]: true }), k).toBe(false);
    expect(introAutoPlays({ ...NEW, seen: true, dev: true, forced: true })).toBe(true);
  });
  it('phones, and devices that cannot play AV1, get the small copy', () => {
    expect(introUrl(() => 'probably', false, './')).toBe('./intro/intro.mp4');
    expect(introUrl(() => 'probably', true, './')).toBe('./m1/intro/intro.mp4');
    expect(introUrl(() => '', false, './')).toBe('./m1/intro/intro.mp4');
  });
  it('both files ship, small enough for the repo and for a phone', () => {
    const size = (f: string): number => { const p = resolve(__dirname, '../../../apps/web/public', f); expect(existsSync(p), f).toBe(true); return statSync(p).size / 1048576; };
    expect(size('intro/intro.mp4')).toBeLessThan(95);
    expect(size('m1/intro/intro.mp4')).toBeLessThan(25);
  });
});

describe('the film', () => {
  it('waits for the loading screen to leave, then plays, holds the music and counts as seen once it is playing', async () => {
    render(<IntroFilm />);
    act(() => setIntroShow('auto'));
    await flush();
    expect(button('Skip')).toBeTruthy();
    expect(play).not.toHaveBeenCalled();
    act(() => releaseIntro());
    await flush();
    expect(play).toHaveBeenCalledTimes(1);
    expect(holdMusic).toHaveBeenLastCalledWith(true);
    expect(introSeen()).toBe(false);
    fire(video(), new Event('playing'));
    expect(introSeen()).toBe(true);
    await wait(INTRO_START_CAP_MS + 1000);
    expect(film()).toBeTruthy(); // playing: the start cap no longer applies
    Object.defineProperty(video(), 'ended', { value: true });
    fire(video(), new Event('ended'));
    await wait(600_000);
    expect(film()!.classList.contains('is-leaving')).toBe(false); // it rests on the logo, for as long as the player likes
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(play).toHaveBeenCalledTimes(1); // coming back to the window does not start it again
    click(button('Skip')!);
    expect(holdMusic).toHaveBeenLastCalledWith(false);
    expect(film()!.classList.contains('is-leaving')).toBe(true);
    await wait(INTRO_END_FADE_MS);
    expect(film()).toBeNull();
  });
  it('Skip and Esc both leave for the menu, and the game under it never hears the keys', async () => {
    const heard = vi.fn();
    window.addEventListener('keydown', heard);
    render(<IntroFilm />);
    for (const leave of [() => click(button('Skip')!), () => key('Escape')]) {
      act(() => watchIntro());
      await flush();
      expect(play).toHaveBeenCalled();
      key('e');
      leave();
      await wait(INTRO_SKIP_FADE_MS);
      expect(film()).toBeNull();
    }
    expect(heard).not.toHaveBeenCalled();
    window.removeEventListener('keydown', heard);
  });
  it('a film that does not start in time, or cannot be played, is dropped and not counted as seen', async () => {
    render(<IntroFilm />);
    play.mockImplementation(() => new Promise(() => {}));
    act(() => watchIntro());
    await wait(INTRO_START_CAP_MS + INTRO_SKIP_FADE_MS);
    expect(film()).toBeNull();
    play.mockImplementation(() => Promise.reject(new Error('no decoder')));
    act(() => watchIntro());
    await wait(INTRO_SKIP_FADE_MS + 10);
    expect(film()).toBeNull();
    expect(introSeen()).toBe(false);
  });
  it('a device that wants a tap first is offered one, for as long as it takes', async () => {
    render(<IntroFilm />);
    play.mockImplementationOnce(() => Promise.reject(Object.assign(new Error('gesture'), { name: 'NotAllowedError' })));
    act(() => watchIntro());
    await wait(INTRO_START_CAP_MS * 3);
    click(button('Play intro')!);
    await flush();
    expect(play).toHaveBeenCalledTimes(2);
    fire(video(), new Event('playing'));
    expect(button('Play intro')).toBeUndefined();
  });
});
