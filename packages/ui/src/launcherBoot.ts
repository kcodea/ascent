import { launcherLightOn, onLauncherEnter, onLauncherRecede, reportEntered, type LauncherEnter } from './desktop';
import { markEntered } from './entered';

/**
 * THE GAME SIDE OF THE LAUNCHER HAND-OFF (desktop launcher design, "Enter Ascent and the hand-off").
 *
 * Behind the launcher the game window is on screen at opacity 0: `requestAnimationFrame` fires there, but nothing here
 * relies on it. Every wait has a timer fallback, so a window that never paints still lets the player in.
 *
 * At Enter the shell sends `enter`: the boot splash itself becomes the solid light (class `is-light`, background the
 * shell's colour; index.html hides its logo, bar and notes) and we answer `lightOn`. The shell then reveals this window,
 * closes the launcher and sends `recede`: we hold the light until the frames are steady (see the plan's "Spike result":
 * a hitch right after the reveal lands under the light, where the player cannot see it), mark the player entered, fade
 * the light on `opacity` only (compositor-only), remove the splash and report `entered`.
 */

/** Steady means this many consecutive frame gaps of at most `STEADY_GAP_MS`... */
export const STEADY_FRAMES = 3;
export const STEADY_GAP_MS = 34;
/** ...or this long after `recede`, whichever comes first. A timer, so it fires even when no frame ever arrives. */
export const STEADY_CAP_MS = 600;
/** `lightOn` goes on the next frame after the light is applied, or after this, whichever is first. */
const LIGHT_ON_FALLBACK_MS = 100;
/** At most one progress message per this many ms. */
const PROGRESS_GAP_MS = 16;
/** Teardown after the fade even if the animation never reports finishing. */
const FADE_SLACK_MS = 250;
/** Used only when the shell's enter message is missing a value (the shell sends launchTiming.cjs's). */
const DEFAULT_LIGHT = '#fff3cf';
const DEFAULT_RECEDE_MS = 500;
const DEFAULT_REDUCED_FADE_MS = 300;
const MAX_FADE_MS = 5000;

/**
 * Throttle progress reports to the shell: at most one send per `minGapMs` by the clock `now()`. A report inside the gap
 * is kept and sent by a timer when the gap ends (so the last numbers are never lost), or by `flush()`. Never uses
 * `requestAnimationFrame`.
 */
export function progressReporter(
  send: (done: number, total: number) => void,
  now: () => number,
  minGapMs: number = PROGRESS_GAP_MS,
): { report(done: number, total: number): void; flush(): void } {
  let lastSent = Number.NEGATIVE_INFINITY;
  let pending: { done: number; total: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const sendNow = (done: number, total: number): void => {
    lastSent = now();
    pending = null;
    if (timer !== null) { clearTimeout(timer); timer = null; }
    send(done, total);
  };
  const flush = (): void => {
    if (pending) sendNow(pending.done, pending.total);
  };
  return {
    report(done, total) {
      const elapsed = now() - lastSent;
      if (elapsed >= minGapMs) { sendNow(done, total); return; }
      pending = { done, total };
      if (timer === null) timer = setTimeout(() => { timer = null; flush(); }, Math.max(0, minGapMs - elapsed));
    },
    flush,
  };
}

/** Call `done` on the next frame or after `ms`, whichever comes first, once. */
function nextFrameOr(ms: number, done: () => void): void {
  let fired = false;
  let raf = 0;
  const fire = (): void => {
    if (fired) return;
    fired = true;
    clearTimeout(timer);
    if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
    done();
  };
  const timer = setTimeout(fire, ms);
  if (typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(fire);
}

/** Call `done` once `STEADY_FRAMES` consecutive frame gaps are each at most `STEADY_GAP_MS`, or at `STEADY_CAP_MS`. */
function whenFramesSteady(done: () => void): void {
  let finished = false;
  let raf = 0;
  let last = -1;
  let streak = 0;
  const finish = (): void => {
    if (finished) return;
    finished = true;
    clearTimeout(cap);
    if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
    raf = 0;
    done();
  };
  const cap = setTimeout(finish, STEADY_CAP_MS);
  const frame = (ts: number): void => {
    raf = 0;
    if (finished) return;
    if (last >= 0) {
      streak = ts - last <= STEADY_GAP_MS ? streak + 1 : 0;
      if (streak >= STEADY_FRAMES) { finish(); return; }
    }
    last = ts;
    raf = requestAnimationFrame(frame);
  };
  if (typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(frame);
}

const fadeMs = (v: number, fallback: number): number =>
  Number.isFinite(v) && v > 0 ? Math.min(v, MAX_FADE_MS) : fallback;

/**
 * Wire the hand-off for a game window held behind the launcher. Call once, after the game has mounted and warmed up
 * (Boot.tsx calls it where the normal boot would start the splash fade). One-shot: both subscriptions end at `recede`.
 */
export function runLauncherHandOff(splash: HTMLElement, opts: { reducedMotion: boolean }): void {
  let enter: LauncherEnter | null = null;
  let receding = false;

  const offEnter = onLauncherEnter((p) => {
    if (enter || receding) return;
    enter = p;
    splash.classList.add('is-light');
    splash.style.background = p.light || DEFAULT_LIGHT;
    splash.style.opacity = '1';
    nextFrameOr(LIGHT_ON_FALLBACK_MS, launcherLightOn);
  });

  let offRecede: () => void = () => {};
  offRecede = onLauncherRecede(() => {
    if (receding) return;
    receding = true;
    offEnter();
    offRecede();
    let finished = false;
    const letIn = (): void => {
      if (finished) return;
      finished = true;
      splash.remove();
      reportEntered();
    };
    const lit = enter;
    if (!lit) { markEntered(); letIn(); return; }
    // The game takes the pointer while the light fades.
    splash.style.pointerEvents = 'none';
    whenFramesSteady(() => {
      markEntered(); // the title's own entrance begins as the light STARTS to recede
      const ms = opts.reducedMotion ? fadeMs(lit.reducedFadeMs, DEFAULT_REDUCED_FADE_MS) : fadeMs(lit.recedeMs, DEFAULT_RECEDE_MS);
      if (typeof splash.animate !== 'function') { letIn(); return; }
      const anim = splash.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
      anim.onfinish = letIn;
      anim.oncancel = letIn;
      setTimeout(letIn, ms + FADE_SLACK_MS);
    });
  });
}
