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

describe('launcher boot', () => {
  let lb: LauncherBootModule;
  let entered: EnteredModule;
  beforeEach(async () => {
    vi.resetModules();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete holder.ascentDesktop;
    document.body.innerHTML = '';
  });
  const loadModules = async (): Promise<void> => {
    lb = await import('./launcherBoot');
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
    expect(b.sent).toEqual(['entered']);
    expect(anim.calls.length).toBe(0);
    // A late enter after that does nothing.
    b.enter(P);
    vi.advanceTimersByTime(1000);
    expect(b.sent).toEqual(['entered']);
  });
});
