import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type LauncherBootModule = typeof import('./launcherBoot');
type EnteredModule = typeof import('./entered');
interface EnterPayload { light: string; recedeMs: number; reducedFadeMs: number }

const holder = globalThis as { ascentDesktop?: unknown };

/** A fake game-window bridge: records every message the game sends and lets the test fire the shell's two pushes. */
function fakeBridge() {
  const sent: string[] = [];
  let enterCb: ((p: EnterPayload) => void) | null = null;
  let recedeCb: (() => void) | null = null;
  const bridge = {
    isDesktop: true as const,
    launcher: true,
    quit: () => {},
    toggleFullscreen: () => {},
    reportLoadProgress: (done: number, total: number) => { sent.push(`progress ${done}/${total}`); },
    reportLoaded: (resumable: boolean) => { sent.push(`loaded ${resumable}`); },
    reportNews: () => { sent.push('news'); },
    onEnter: (cb: (p: EnterPayload) => void) => { enterCb = cb; return () => { enterCb = null; }; },
    lightOn: () => { sent.push('light-on'); },
    onRecede: (cb: () => void) => { recedeCb = cb; return () => { recedeCb = null; }; },
    reportEntered: () => { sent.push('entered'); },
  };
  holder.ascentDesktop = bridge;
  return {
    sent,
    enter: (p: EnterPayload) => enterCb?.(p),
    recede: () => recedeCb?.(),
  };
}

/** A controllable requestAnimationFrame: nothing fires until the test calls `frame(ts)`. */
function fakeFrames() {
  let queue: Array<{ id: number; cb: FrameRequestCallback }> = [];
  let nextId = 1;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback): number => {
    const id = nextId++;
    queue.push({ id, cb });
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number): void => { queue = queue.filter((q) => q.id !== id); });
  return {
    frame(ts: number): void {
      const now = queue;
      queue = [];
      for (const q of now) q.cb(ts);
    },
    pending: (): number => queue.length,
  };
}

/** A fake Web Animations `animate`: records the call and lets the test finish it. */
function fakeAnimate(el: HTMLElement) {
  const calls: Array<{ keyframes: Keyframe[]; options: KeyframeAnimationOptions }> = [];
  let anim: { onfinish: (() => void) | null; oncancel: (() => void) | null } | null = null;
  (el as unknown as { animate: unknown }).animate = (keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    calls.push({ keyframes, options });
    anim = { onfinish: null, oncancel: null };
    return anim;
  };
  return { calls, finish: (): void => { anim?.onfinish?.(); } };
}

function makeSplash(): HTMLElement {
  const el = document.createElement('div');
  el.id = 'bootsplash';
  el.innerHTML = '<div id="bootsplash-bar"><i></i></div><div id="bootsplash-note"></div>';
  document.body.appendChild(el);
  return el;
}

const P: EnterPayload = { light: '#fff3cf', recedeMs: 500, reducedFadeMs: 300 };

const playEnterEmblem = vi.fn();
const prepareEnterEmblem = vi.fn();
vi.mock('./sfx', () => ({ playEnterEmblem: vi.fn(), prepareEnterEmblem: vi.fn() }));

describe('launcher boot', () => {
  let lb: LauncherBootModule;
  let entered: EnteredModule;
  beforeEach(async () => {
    vi.resetModules();
    vi.useFakeTimers();
    playEnterEmblem.mockClear();
    prepareEnterEmblem.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete holder.ascentDesktop;
    document.body.innerHTML = '';
  });
  const loadModules = async (): Promise<void> => {
    lb = await import('./launcherBoot');
    lb.enterEmblemSound.play = playEnterEmblem;
    lb.enterEmblemSound.prepare = prepareEnterEmblem;
    entered = await import('./entered');
  };

  it('progressReporter sends at most one message per 16 ms and never relies on requestAnimationFrame', async () => {
    await loadModules();
    vi.stubGlobal('requestAnimationFrame', () => { throw new Error('must not use requestAnimationFrame'); });
    let t = 1000;
    const sends: Array<[number, number]> = [];
    const r = lb.progressReporter((d, n) => sends.push([d, n]), () => t);
    for (let i = 1; i <= 100; i++) r.report(i, 200);
    expect(sends).toEqual([[1, 200]]);
    r.flush();
    expect(sends).toEqual([[1, 200], [100, 200]]);
    r.flush(); // nothing new: nothing sent
    expect(sends.length).toBe(2);
    t += 16;
    r.report(150, 200);
    expect(sends[2]).toEqual([150, 200]);
    // A throttled report is not lost when no further report comes: a timer sends it.
    t += 5;
    r.report(160, 200);
    expect(sends.length).toBe(3);
    t += 11;
    vi.advanceTimersByTime(16);
    expect(sends[3]).toEqual([160, 200]);
  });

  it('on enter: the splash becomes the solid light, then lightOn is sent, even if requestAnimationFrame never fires', async () => {
    const b = fakeBridge();
    const frames = fakeFrames();
    await loadModules();
    const splash = makeSplash();
    lb.runLauncherHandOff(splash, { reducedMotion: false });
    b.enter(P);
    expect(splash.classList.contains('is-light')).toBe(true);
    expect(splash.style.background).not.toBe('');
    expect(splash.style.opacity).toBe('1');
    expect(b.sent).not.toContain('light-on');
    vi.advanceTimersByTime(99);
    expect(b.sent).not.toContain('light-on');
    vi.advanceTimersByTime(1);
    expect(b.sent.filter((s) => s === 'light-on')).toEqual(['light-on']);
    // A late frame does not send it twice.
    frames.frame(5000);
    expect(b.sent.filter((s) => s === 'light-on').length).toBe(1);
  });

  it('on enter: lightOn goes on the next frame when one comes first', async () => {
    const b = fakeBridge();
    const frames = fakeFrames();
    await loadModules();
    const splash = makeSplash();
    lb.runLauncherHandOff(splash, { reducedMotion: false });
    b.enter(P);
    frames.frame(16);
    expect(b.sent).toContain('light-on');
    vi.advanceTimersByTime(200);
    expect(b.sent.filter((s) => s === 'light-on').length).toBe(1);
  });

  it('on recede: marks entered, fades the light over recedeMs, removes the splash, reports entered', async () => {
    const b = fakeBridge();
    const frames = fakeFrames();
    await loadModules();
    const splash = makeSplash();
    const anim = fakeAnimate(splash);
    lb.runLauncherHandOff(splash, { reducedMotion: false });
    expect(entered.isEntered()).toBe(false);
    b.enter(P);
    vi.advanceTimersByTime(100);
    b.recede();
    expect(entered.isEntered()).toBe(false); // the light holds until frames are steady
    let ts = 0;
    for (let i = 0; i < 4; i++) { frames.frame(ts); ts += 16; vi.advanceTimersByTime(16); }
    expect(entered.isEntered()).toBe(true);
    expect(anim.calls.length).toBe(1);
    expect(anim.calls[0].options.duration).toBe(500);
    expect(anim.calls[0].keyframes.map((k) => k.opacity)).toEqual([1, 0]);
    expect(Object.keys(anim.calls[0].keyframes[0])).toEqual(['opacity']);
    expect(document.body.contains(splash)).toBe(true);
    expect(b.sent).not.toContain('entered');
    anim.finish();
    expect(document.body.contains(splash)).toBe(false);
    expect(b.sent.filter((s) => s === 'entered')).toEqual(['entered']);
    // The fallback timer after a finished fade does not report twice.
    vi.advanceTimersByTime(2000);
    expect(b.sent.filter((s) => s === 'entered').length).toBe(1);
  });

  it('on recede with the emblem: it fades in, rests and fades out on opacity only, and the light holds until it ends', async () => {
    const b = fakeBridge();
    const frames = fakeFrames();
    await loadModules();
    const splash = makeSplash();
    const logo = document.createElement('img');
    logo.id = 'bootsplash-enter';
    Object.defineProperty(logo, 'complete', { value: true });
    Object.defineProperty(logo, 'naturalWidth', { value: 1044 });
    splash.appendChild(logo);
    const cover = fakeAnimate(splash);
    const emblem = fakeAnimate(logo);
    lb.runLauncherHandOff(splash, { reducedMotion: false });
    b.enter(P);
    expect(prepareEnterEmblem).toHaveBeenCalledTimes(1); // at Enter, ahead of the emblem
    vi.advanceTimersByTime(899);
    expect(playEnterEmblem).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(playEnterEmblem).toHaveBeenCalledTimes(1); // the sound starts during the fade to black
    vi.advanceTimersByTime(800); // the screen reaches black and rests: recede comes 1.7 s after Enter
    b.recede();
    expect(playEnterEmblem).toHaveBeenCalledTimes(1); // not started twice
    expect(emblem.calls.length).toBe(1);
    // The boom is 550 ms away (900 + 1350 - 1700): the black holds 10 ms so it lands 60% through the 900 ms fade-in.
    const total = Number(emblem.calls[0].options.duration);
    expect(total).toBeCloseTo(2910, 0);
    expect(emblem.calls[0].keyframes.map((k) => k.opacity)).toEqual([0, 0, 1, 1, 0]);
    const offs = emblem.calls[0].keyframes.map((k) => (k.offset ?? 0) * total);
    expect(offs[1]).toBeCloseTo(10, 0);
    expect(offs[1] + 0.6 * 900).toBeCloseTo(550, 0);
    for (const k of emblem.calls[0].keyframes) expect(Object.keys(k).filter((p) => p !== 'offset' && p !== 'easing')).toEqual(['opacity']);
    let ts = 0;
    for (let i = 0; i < 6; i++) { frames.frame(ts); ts += 16; vi.advanceTimersByTime(16); }
    expect(cover.calls.length).toBe(0); // steady frames do not start the menu fade while the emblem plays
    expect(entered.isEntered()).toBe(false);
    emblem.finish();
    for (let i = 0; i < 4; i++) { frames.frame(ts); ts += 16; vi.advanceTimersByTime(16); }
    expect(cover.calls.length).toBe(1);
    expect(entered.isEntered()).toBe(true);
    cover.finish();
    expect(b.sent.filter((s) => s === 'entered')).toEqual(['entered']);
  });

  it('the emblem never strands the player: an animation that never finishes ends on its timer; reduced motion is shorter', async () => {
    const b = fakeBridge();
    await loadModules();
    const splash = makeSplash();
    const logo = document.createElement('img');
    logo.id = 'bootsplash-enter';
    Object.defineProperty(logo, 'complete', { value: true });
    Object.defineProperty(logo, 'naturalWidth', { value: 1044 });
    splash.appendChild(logo);
    const cover = fakeAnimate(splash);
    const emblem = fakeAnimate(logo);
    lb.runLauncherHandOff(splash, { reducedMotion: true });
    b.enter(P);
    vi.advanceTimersByTime(100);
    b.recede(); // the short fade: black arrives before the sound's own start, so the sound starts with it
    expect(playEnterEmblem).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(900);
    expect(playEnterEmblem).toHaveBeenCalledTimes(1);
    // The boom is a full 1350 ms away: the black holds 1170 ms so it lands 60% through the 300 ms fade-in.
    expect(Number(emblem.calls[0].options.duration)).toBeCloseTo(2670, 0);
    vi.advanceTimersByTime(2670 + 250 + 600);
    expect(cover.calls.length).toBe(1);
  });

  it('the emblem is fetched only behind the launcher: arming sets its src from data-src', async () => {
    document.body.innerHTML = '<div id="bootsplash"><img id="bootsplash-enter" data-src="./enter-logo.webp"></div>';
    const logo = document.getElementById('bootsplash-enter') as HTMLImageElement;
    await loadModules();
    lb.armLauncherHandOff(); // no launcher bridge: a browser
    expect(logo.getAttribute('src')).toBeNull();
    fakeBridge();
    lb.armLauncherHandOff();
    expect(logo.getAttribute('src')).toBe('./enter-logo.webp');
    expect(readFileSync(resolve(process.cwd(), 'apps/web/index.html'), 'utf8')).toContain('<img id="bootsplash-enter" data-src="./enter-logo.webp"');
    expect(existsSync(resolve(process.cwd(), 'apps/web/public/enter-logo.webp'))).toBe(true);
  });

  it('the boom offset here matches the sound module', async () => {
    await loadModules();
    const snd = await vi.importActual<typeof import('./audio/enterEmblem')>('./audio/enterEmblem');
    expect(lb.ENTER_BOOM_AT_MS).toBe(snd.ENTER_EMBLEM_BOOM_AT_S * 1000);
  });

  it('an emblem image that did not load is skipped', async () => {
    const b = fakeBridge();
    await loadModules();
    const splash = makeSplash();
    const logo = document.createElement('img');
    logo.id = 'bootsplash-enter';
    splash.appendChild(logo);
    const cover = fakeAnimate(splash);
    const emblem = fakeAnimate(logo);
    lb.runLauncherHandOff(splash, { reducedMotion: false });
    b.enter(P);
    vi.advanceTimersByTime(100);
    b.recede();
    expect(emblem.calls.length).toBe(0);
    expect(playEnterEmblem).not.toHaveBeenCalled(); // no emblem, no sound
    vi.advanceTimersByTime(600);
    expect(cover.calls.length).toBe(1);
  });

  it('holds the light through a slow frame: gaps 16, 80, 16, 16, 16 -> the fade starts after the fifth frame', async () => {
    const b = fakeBridge();
    const frames = fakeFrames();
    await loadModules();
    const splash = makeSplash();
    const anim = fakeAnimate(splash);
    lb.runLauncherHandOff(splash, { reducedMotion: false });
    b.enter(P);
    b.recede();
    let ts = 1000;
    frames.frame(ts);
    const gaps = [16, 80, 16, 16, 16];
    gaps.forEach((gap, i) => {
      vi.advanceTimersByTime(gap);
      ts += gap;
      expect(anim.calls.length).toBe(0);
      frames.frame(ts);
      expect(anim.calls.length).toBe(i === gaps.length - 1 ? 1 : 0);
    });
    expect(entered.isEntered()).toBe(true);
    expect(frames.pending()).toBe(0); // stops asking for frames once steady
  });

  it('starts the fade at 600 ms when frames never steady, or never arrive', async () => {
    // Frames that never steady: every gap is 50 ms.
    let b = fakeBridge();
    let frames = fakeFrames();
    await loadModules();
    let splash = makeSplash();
    let anim = fakeAnimate(splash);
    lb.runLauncherHandOff(splash, { reducedMotion: false });
    b.enter(P);
    b.recede();
    let ts = 0;
    frames.frame(ts);
    for (let elapsed = 50; elapsed < 600; elapsed += 50) {
      vi.advanceTimersByTime(50);
      ts += 50;
      frames.frame(ts);
    }
    vi.advanceTimersByTime(49);
    expect(anim.calls.length).toBe(0);
    vi.advanceTimersByTime(1);
    expect(anim.calls.length).toBe(1);
    expect(entered.isEntered()).toBe(true);

    // Frames that never arrive at all.
    vi.unstubAllGlobals();
    delete holder.ascentDesktop;
    document.body.innerHTML = '';
    vi.resetModules();
    b = fakeBridge();
    frames = fakeFrames();
    await loadModules();
    splash = makeSplash();
    anim = fakeAnimate(splash);
    lb.runLauncherHandOff(splash, { reducedMotion: false });
    b.enter(P);
    b.recede();
    vi.advanceTimersByTime(599);
    expect(anim.calls.length).toBe(0);
    expect(entered.isEntered()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(anim.calls.length).toBe(1);
    expect(entered.isEntered()).toBe(true);
  });

  it('reduced motion uses reducedFadeMs', async () => {
    const b = fakeBridge();
    fakeFrames();
    await loadModules();
    const splash = makeSplash();
    const anim = fakeAnimate(splash);
    lb.runLauncherHandOff(splash, { reducedMotion: true });
    b.enter(P);
    b.recede();
    vi.advanceTimersByTime(600);
    expect(anim.calls.length).toBe(1);
    expect(anim.calls[0].options.duration).toBe(300);
    // If the animation never reports finishing, a timer still lets the player in.
    vi.advanceTimersByTime(300 + 250);
    expect(document.body.contains(splash)).toBe(false);
    expect(b.sent).toContain('entered');
  });

  it('without element.animate the light is removed at once', async () => {
    const b = fakeBridge();
    fakeFrames();
    await loadModules();
    const splash = makeSplash();
    (splash as unknown as { animate: unknown }).animate = undefined;
    lb.runLauncherHandOff(splash, { reducedMotion: false });
    b.enter(P);
    b.recede();
    vi.advanceTimersByTime(600);
    expect(entered.isEntered()).toBe(true);
    expect(document.body.contains(splash)).toBe(false);
    expect(b.sent).toContain('entered');
  });

  it('recede without a prior enter still lets the player in', async () => {
    const b = fakeBridge();
    fakeFrames();
    await loadModules();
    const splash = makeSplash();
    const anim = fakeAnimate(splash);
    lb.runLauncherHandOff(splash, { reducedMotion: false });
    b.recede();
    expect(entered.isEntered()).toBe(true);
    expect(document.body.contains(splash)).toBe(false);
    expect(b.sent).toEqual(['loaded false', 'entered']);
    expect(anim.calls.length).toBe(0);
    // A late enter after that does nothing.
    b.enter(P);
    vi.advanceTimersByTime(1000);
    expect(b.sent).toEqual(['loaded false', 'entered']);
  });

  it('reports loaded once when the hand-off starts, with the resumable flag', async () => {
    const b = fakeBridge();
    fakeFrames();
    await loadModules();
    expect(lb.runLauncherHandOff(makeSplash(), { resumable: true })).toBe(true);
    expect(b.sent).toEqual(['loaded true']);
  });

  it('recede before loaded: the player is in at once, the normal splash stays, and Boot runs the normal fade', async () => {
    const b = fakeBridge();
    fakeFrames();
    await loadModules();
    const splash = makeSplash();
    lb.armLauncherHandOff();
    lb.armLauncherHandOff(); // StrictMode-safe: arming twice subscribes once
    b.recede();
    expect(entered.isEntered()).toBe(true);
    expect(splash.classList.contains('is-light')).toBe(false);
    expect(document.body.contains(splash)).toBe(true);
    expect(b.sent).toEqual([]); // entered is reported by Boot when its fade starts
    // Loading finishes later: loaded is still reported, and the caller is told to run the normal fade.
    expect(lb.runLauncherHandOff(splash, {})).toBe(false);
    expect(b.sent).toEqual(['loaded false']);
    expect(document.body.contains(splash)).toBe(true);
  });

  it('enter then recede before loaded: the light is undone, entered is marked at recede, the normal fade follows', async () => {
    const b = fakeBridge();
    const frames = fakeFrames();
    await loadModules();
    const splash = makeSplash();
    lb.armLauncherHandOff();
    b.enter(P);
    expect(splash.classList.contains('is-light')).toBe(true);
    frames.frame(16);
    expect(b.sent).toEqual(['light-on']);
    b.recede();
    expect(entered.isEntered()).toBe(true);
    expect(splash.classList.contains('is-light')).toBe(false);
    expect(splash.style.background).toBe('');
    expect(splash.style.opacity).toBe('');
    expect(lb.runLauncherHandOff(splash, {})).toBe(false);
    expect(b.sent).toEqual(['light-on', 'loaded false']);
  });

  it('a throwing entered start cannot stop the fade, the splash removal or reportEntered', async () => {
    const b = fakeBridge();
    fakeFrames();
    await loadModules();
    const splash = makeSplash();
    const anim = fakeAnimate(splash);
    entered.whenEntered(() => { throw new Error('boom'); });
    const later = vi.fn();
    entered.whenEntered(later);
    lb.runLauncherHandOff(splash, { reducedMotion: false });
    b.enter(P);
    b.recede();
    expect(() => vi.advanceTimersByTime(600)).not.toThrow();
    expect(later).toHaveBeenCalledTimes(1);
    expect(anim.calls.length).toBe(1);
    anim.finish();
    expect(document.body.contains(splash)).toBe(false);
    expect(b.sent).toContain('entered');
  });

  it('without a splash element: loaded is still reported, and recede lets the player in', async () => {
    let b = fakeBridge();
    fakeFrames();
    await loadModules();
    expect(lb.runLauncherHandOff(null, {})).toBe(true);
    expect(b.sent).toEqual(['loaded false']);
    b.enter(P);
    vi.advanceTimersByTime(100);
    b.recede();
    vi.advanceTimersByTime(1000);
    expect(entered.isEntered()).toBe(true);
    expect(b.sent).toEqual(['loaded false', 'light-on', 'entered']);

    // Recede before loaded and no splash: the hand-off reports entered itself once loaded.
    vi.unstubAllGlobals();
    delete holder.ascentDesktop;
    vi.resetModules();
    b = fakeBridge();
    fakeFrames();
    await loadModules();
    lb.armLauncherHandOff();
    b.recede();
    expect(entered.isEntered()).toBe(true);
    expect(lb.runLauncherHandOff(null, {})).toBe(true);
    expect(b.sent).toEqual(['loaded false', 'entered']);
  });
});
