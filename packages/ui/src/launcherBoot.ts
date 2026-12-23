import { behindLauncher, launcherLightOn, onLauncherEnter, onLauncherRecede, reportEntered, reportLoaded, type LauncherEnter } from './desktop';
import { markEntered } from './entered';
import { releaseIntro } from './introFilm';

/**
 * THE GAME SIDE OF THE LAUNCHER HAND-OFF (desktop launcher design, "Enter Ascent and the hand-off").
 *
 * Behind the launcher the game window is on screen at opacity 0: `requestAnimationFrame` fires there, but nothing here
 * relies on it. Every wait has a timer fallback, so a window that never paints still lets the player in.
 *
 * At Enter the shell sends `enter`: the boot splash itself becomes the solid light (class `is-light`, background the
 * shell's colour; index.html hides its logo, bar and notes) and we answer `lightOn`. The shell then reveals this window,
 * closes the launcher and sends `recede`: the emblem fades in on the black, rests and fades out (`playEnterLogo`),
 * then we hold the light until the frames are steady (see the plan's "Spike result":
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
const DEFAULT_LIGHT = '#000000';
const DEFAULT_RECEDE_MS = 500;
const DEFAULT_REDUCED_FADE_MS = 300;
const MAX_FADE_MS = 5000;
/**
 * THE EMBLEM ON THE BLACK (owner 2026-12-08: "when the screen fades to black. have this ... logo fade in, then fade
 * out, then the screen fades to the menu"). Fade in, rest, fade out, in ms; opacity only (compositor-only).
 */
export const ENTER_LOGO = { inMs: 900, holdMs: 1100, outMs: 900 } as const;
/** Reduced motion: the emblem still shows, with short fades. */
export const ENTER_LOGO_REDUCED = { inMs: 300, holdMs: 900, outMs: 300 } as const;
/**
 * THE SOUND STARTS AT THE CLICK (owner 2026-12-08: "start the woosh and boom earlier", then "the sound effects are
 * still starting too late"): the whoosh rises while the screen fades to black and the boom lands as the black
 * completes, which is when the emblem starts to appear.
 */
// Set by the owner by ear on a tuning panel (2026-12-08): whoosh 125 ms after the click, boom 1750 ms after it.
export const ENTER_SOUND_AFTER_ENTER_MS = 125;
/** The boom plays this long after the sound starts (audio/enterEmblem.ts ENTER_EMBLEM_BOOM_AT_S; a test keeps them equal). */
export const ENTER_BOOM_AT_MS = 1625;
/** The boom lands this far through the emblem's fade-in. */
export const ENTER_BOOM_IN_FADE = 0.6;
/** The emblem never waits on the black longer than this for the boom. */
const MAX_LEAD_MS = 1500;
/** Wall clock: only differences of a second or two are used, and tests can drive it. */
const nowMs = (): number => Date.now();
/**
 * The emblem's sound. The sound module is loaded on demand so it never sits on the boot path; a failed load is a
 * silent emblem. An object so tests can swap `play`.
 */
export const enterEmblemSound = {
  /** At Enter: load the sound module and decode the clips, over a second before they are needed. */
  prepare(): void {
    void import('./sfx').then((m) => m.prepareEnterEmblem()).catch(() => { /* no sound */ });
  },
  play(): void {
    void import('./sfx').then((m) => m.playEnterEmblem()).catch(() => { /* the emblem plays silent */ });
  },
};
/** The emblem's element inside the splash (index.html). */
const ENTER_LOGO_ID = 'bootsplash-enter';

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

/**
 * Play the emblem on the black cover, then call `done` exactly once. No emblem, an image that did not load, or no Web
 * Animations: `done` at once, so the menu never waits on a picture. A timer backs the animation's own finish.
 */
const emblemReady = (logo: HTMLImageElement | null | undefined): logo is HTMLImageElement =>
  !!logo && logo.complete && logo.naturalWidth > 0 && typeof logo.animate === 'function';

/** Start the emblem's sound, once per hand-off, and note when. Silent if it cannot play. */
function startEnterSound(h: HandOff): void {
  if (h.soundTimer !== null) { clearTimeout(h.soundTimer); h.soundTimer = null; }
  if (h.soundAt !== null) return;
  h.soundAt = nowMs();
  try { enterEmblemSound.play(); } catch { /* the emblem plays silent */ }
}

function playEnterLogo(h: HandOff, splash: HTMLElement, reduced: boolean, done: () => void): void {
  const logo = splash.querySelector<HTMLImageElement>(`#${ENTER_LOGO_ID}`);
  if (!emblemReady(logo)) { done(); return; }
  const t = reduced ? ENTER_LOGO_REDUCED : ENTER_LOGO;
  startEnterSound(h); // already running when the fade to black took its usual time
  // Hold the black just long enough that the boom lands part-way through the fade-in.
  const boomIn = (h.soundAt ?? nowMs()) + ENTER_BOOM_AT_MS - nowMs();
  const leadMs = Math.min(MAX_LEAD_MS, Math.max(0, boomIn - t.inMs * ENTER_BOOM_IN_FADE));
  const total = leadMs + t.inMs + t.holdMs + t.outMs;
  let finished = false;
  const finish = (): void => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    done();
  };
  const timer = setTimeout(finish, total + FADE_SLACK_MS);
  try {
    const anim = logo.animate([
      { opacity: 0 },
      { opacity: 0, offset: leadMs / total, easing: 'ease-in-out' },
      { opacity: 1, offset: (leadMs + t.inMs) / total },
      { opacity: 1, offset: (leadMs + t.inMs + t.holdMs) / total, easing: 'ease-in-out' },
      { opacity: 0 },
    ], { duration: total, fill: 'forwards' });
    anim.onfinish = finish;
    anim.oncancel = finish;
  } catch {
    finish();
  }
}

/**
 * Start fetching the emblem. Only the desktop launcher shows it, so index.html carries its address in `data-src` and
 * the browser and phone builds never download it. Called as boot starts: it is decoded long before Enter.
 */
function loadEnterLogo(): void {
  try {
    const logo = typeof document === 'undefined' ? null : document.getElementById(ENTER_LOGO_ID);
    const src = logo?.getAttribute('data-src');
    if (logo instanceof HTMLImageElement && src && !logo.getAttribute('src')) logo.src = src;
  } catch { /* no emblem: the hand-off skips it */ }
}

const fadeMs = (v: number, fallback: number): number =>
  Number.isFinite(v) && v > 0 ? Math.min(v, MAX_FADE_MS) : fallback;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** `markEntered` already isolates its consumers; this guards the hand-off itself against anything else going wrong. */
const markEnteredSafely = (): void => { try { markEntered(); } catch { /* the hand-off must finish regardless */ } };

/**
 * THE LATCH. IPC pushes are not buffered, and the shell can send `recede` (with or without `enter`) at any time, even
 * during the art gate or the warm-up (the launcher itself failed). So the subscriptions are armed as soon as boot starts
 * and remember what arrived. One per page; the state lives at module scope.
 */
interface HandOff {
  /** The shell's enter message, once it arrived (before recede). */
  enter: LauncherEnter | null;
  /** The element the light was applied to. */
  lit: HTMLElement | null;
  /** `recede` arrived. */
  receded: boolean;
  /** Loading finished and `runLauncherHandOff` was called. */
  loaded: boolean;
  splash: HTMLElement | null;
  reducedMotion: boolean | undefined;
  /** `entered` has been reported (once). */
  reported: boolean;
  /** The timer that starts the emblem's sound during the fade to black. */
  soundTimer: ReturnType<typeof setTimeout> | null;
  /** When the emblem's sound started (`nowMs`), or null. */
  soundAt: number | null;
}
let handOff: HandOff | null = null;

function report(h: HandOff): void {
  if (h.reported) return;
  h.reported = true;
  reportEntered();
}

function applyLight(el: HTMLElement, p: LauncherEnter): void {
  el.classList.add('is-light');
  el.style.background = p.light || DEFAULT_LIGHT;
  el.style.opacity = '1';
}

function undoLight(el: HTMLElement): void {
  el.classList.remove('is-light');
  el.style.background = '';
  el.style.opacity = '';
}

const bootSplash = (): HTMLElement | null => (typeof document === 'undefined' ? null : document.getElementById('bootsplash'));

function onEnter(h: HandOff, p: LauncherEnter): void {
  if (h.enter || h.receded) return;
  h.enter = p;
  const el = h.loaded ? h.splash : bootSplash();
  if (el) { applyLight(el, p); h.lit = el; }
  nextFrameOr(LIGHT_ON_FALLBACK_MS, launcherLightOn);
  // Have the sound module ready before the emblem needs it (the screen fade gives it over a second).
  try { enterEmblemSound.prepare(); } catch { /* no sound */ }
  // The sound leads the emblem: it starts during the fade to black. Only when there is an emblem to go with it.
  if (emblemReady(el?.querySelector<HTMLImageElement>(`#${ENTER_LOGO_ID}`))) {
    h.soundTimer = setTimeout(() => { h.soundTimer = null; startEnterSound(h); }, ENTER_SOUND_AFTER_ENTER_MS);
  }
}

function onRecede(h: HandOff): void {
  if (h.receded) return;
  h.receded = true;
  if (!h.loaded) {
    // Too early for the hand-off: the window is already visible, so the player is in. Show the loading splash again
    // (not a blank light); Boot runs today's fade when loading finishes and reports entered as it starts.
    if (h.lit) { undoLight(h.lit); h.lit = null; }
    if (h.soundTimer !== null) { clearTimeout(h.soundTimer); h.soundTimer = null; } // no emblem will play
    markEnteredSafely();
    return;
  }
  const splash = h.splash;
  const lit = h.enter;
  const letIn = (): void => {
    splash?.remove();
    report(h);
  };
  if (!splash || !lit) { markEnteredSafely(); releaseIntro(); letIn(); return; }
  // The game takes the pointer while the light fades.
  splash.style.pointerEvents = 'none';
  const reduced = h.reducedMotion ?? prefersReducedMotion();
  playEnterLogo(h, splash, reduced, () => whenFramesSteady(() => {
    const ms = reduced ? fadeMs(lit.reducedFadeMs, DEFAULT_REDUCED_FADE_MS) : fadeMs(lit.recedeMs, DEFAULT_RECEDE_MS);
    // Arm the teardown FIRST, so nothing after it (an entered consumer, a broken animate) can strand the player.
    setTimeout(letIn, ms + FADE_SLACK_MS);
    try {
      if (typeof splash.animate !== 'function') { letIn(); return; }
      const anim = splash.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
      anim.onfinish = letIn;
      anim.oncancel = letIn;
    } catch {
      letIn();
    } finally {
      markEnteredSafely(); // the title's own entrance begins as the light STARTS to recede
      releaseIntro(); // and so does the intro film, for a player who has not seen it (introFilm.ts)
    }
  }));
}

/**
 * Arm the hand-off as soon as boot starts (Boot's first effect). Idempotent and StrictMode-safe: subscribes once per
 * page. No-op without a launcher.
 */
export function armLauncherHandOff(): void {
  if (handOff || !behindLauncher()) return;
  const h: HandOff = { enter: null, lit: null, receded: false, loaded: false, splash: null, reducedMotion: undefined, reported: false, soundTimer: null, soundAt: null };
  handOff = h;
  loadEnterLogo();
  let offEnter: () => void = () => {};
  let offRecede: () => void = () => {};
  offEnter = onLauncherEnter((p) => onEnter(h, p));
  offRecede = onLauncherRecede(() => {
    offEnter();
    offRecede();
    onRecede(h);
  });
}

/**
 * Loading is done (gate open, game mounted, warm-up finished): report `loaded` (always, exactly once) and take over the
 * splash for the hand-off. Returns true when the hand-off owns the splash from here (including when there is none);
 * false when `recede` already came during loading, in which case the CALLER runs the normal splash fade and calls
 * `reportEntered()` as it starts. `reducedMotion` is read at recede time unless given (tests).
 */
export function runLauncherHandOff(splash: HTMLElement | null, opts: { resumable?: boolean; reducedMotion?: boolean } = {}): boolean {
  armLauncherHandOff();
  const h = handOff;
  if (!h) return false;
  if (h.loaded) return true;
  h.loaded = true;
  h.splash = splash;
  h.reducedMotion = opts.reducedMotion;
  reportLoaded(opts.resumable === true);
  // The sound starts at the Enter click, so its clips are fetched and decoded now, while the launcher is still up.
  try { enterEmblemSound.prepare(); } catch { /* no sound */ }
  if (h.receded) {
    if (splash) return false;
    report(h); // nothing to fade: the player is in
    return true;
  }
  // An enter that arrived during loading lit the document splash; keep it on the element we now own.
  if (h.enter && splash && h.lit !== splash) {
    if (h.lit) undoLight(h.lit);
    applyLight(splash, h.enter);
    h.lit = splash;
  }
  return true;
}
