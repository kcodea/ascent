import { useEffect, useState, type ReactNode } from 'react';
import './styles.css'; // ensure the boot loading screen is styled even before <Game/> mounts
import type { SetId } from '@game/content';
import { preloadBootArt, startBackgroundArt } from './preloadPlan';
import { artMemoryStats, setArtConcurrency, whenArtReady } from './artPreload';
import { applyPhoneCssArt, LITE_ART } from './phoneArt';
import { useGame } from './store';
import { cosmeticOf } from '@game/progression';
import { gameArtUrls } from './gameArt';
import { useProgression } from './progression/progressionStore';
import { skinArtOf } from './skins/skinArt';
import { crumb } from './crashLog';
import { bootWarm } from './bootWarm';
import { popInEnabled, startPopIn } from './popInFlag';
import { watchUpdateCheck } from './updateCheck';
import { behindLauncher, reportEntered, reportLauncherNews, reportLauncherNotes, reportLoadProgress } from './desktop';
import { releaseIntro } from './introFilm';
import { armLauncherHandOff, progressReporter, runLauncherHandOff } from './launcherBoot';
import { versusEnabled } from './versus/versusFlag';
import { hasResumableVersusMatch } from './versus/versusStore';

/** For the launcher's `loaded` report: a Versus match waiting to be resumed lets Enter light before an update install. */
const resumableMatch = (): boolean => versusEnabled() && hasResumableVersusMatch();

/**
 * ON A PHONE the gate is shorter (owner 2026-10-18, approved for phones / touch only: "the iPhone crashes a lot"): the
 * splash waits for the title + menu art, and everything else streams in behind it (`preloadPlan.ts`, `phoneArt.ts`).
 * Desktop keeps the full gate described below.
 *
 * THE LOADING GATE (owner 2026-09-30: "i think id rather load everything. i dont want blurry images, i wanna stop
 * pop in."). The splash stays up until every image a session on the live set can show is fetched AND decoded
 * (`preloadBootArt` returns that list, `whenArtReady` waits on it), and its bar is REAL progress: items decoded /
 * total. A slow line just waits longer; there is never a partial game. A returning visit reads everything from
 * the HTTP cache (`_headers`, 2026-09-29), so the gate is short. The splash replaced a fixed 3.5 s fake timer
 * (owner ask 2026-08-25), which this ask supersedes. Measured in docs/devlog/2026-09-30-art-loading-gate.md.
 *
 * THE SPLASH ITSELF IS NOT RENDERED HERE (owner ask 2026-08-22: "an image that fades out after art is
 * loaded"). It lives in `apps/web/index.html` with inline CSS so it paints on the FIRST frame — a
 * React-rendered splash cannot appear until the ~3 MB bundle has parsed and mounted, which is precisely the
 * window it exists to cover. This component only drives it: progress while loading, then a fade-out.
 *
 * The fade is why children now mount BEFORE the splash leaves: the game renders underneath at full opacity
 * and the image dissolves off it. Swapping one for the other (the old behaviour) is what made it a cut.
 */
/** Must match the `#bootsplash` opacity transition in index.html (900ms — the owner asked for a gentle
 *  dissolve into the menu rather than a quick wipe). */
const FADE_MS = 900;
/** Must match `#bootsplash-img`'s fade-IN in index.html. The out-fade never begins before this has run its
 *  course, so the art is always fully present before it starts dissolving. */
const FADE_IN_MS = 700;
/** Tasks in flight while the gate is up. Nothing is on screen to protect, so throughput is all that matters: a
 *  wider pipe hides per-request latency on a fast line (HTTP/2 multiplexes them; on HTTP/1.1 the browser caps a
 *  host at 6 anyway). Back to the pipe's normal 6 once the menu is up. */
const GATE_CONCURRENCY = 32;
const PLAY_CONCURRENCY = 6;

/** Progress + teardown for the document-level splash. No-ops when it is absent (tests, Storybook, the
 *  desktop shell loading a different host page) — never assume the node is there. */
function splashEl(): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.getElementById('bootsplash');
}

/** The set of the saved run Continue would resume, when it is not a live set: the gate covers it too. */
function savedRunSets(): SetId[] {
  try {
    const saved = useGame.getState().savedRun;
    return saved?.setId ? [saved.setId] : [];
  } catch { return []; }
}

/** The pictures only this player needs at launch: the skins they own (as last seen on this device), the saved run's whole
 *  table, and their backdrop (`gameArtUrls` names it). A device that has never signed in knows none: the game waits then. */
function ownArt(): ReadonlySet<string> {
  const out = new Set<string>();
  try {
    const { savedRun, run } = useGame.getState();
    for (const u of gameArtUrls(savedRun ?? run)) out.add(u);
    const mirror = useProgression.getState().mirror;
    for (const id of mirror?.cosmetics ?? []) { const u = skinArtOf(cosmeticOf(id)); if (u) out.add(u); }
  } catch { /* unknown: nothing extra to wait for */ }
  return out;
}

/**
 * Paint gate progress onto the splash bar: `transform: scaleX(p)` on the fill (compositor-only; index.html gives it
 * a short transform transition so steps glide) and a small count under it. Coalesced to one write per frame.
 */
function progressPainter(): (done: number, total: number) => void {
  let raf = 0;
  let last = { done: 0, total: 0 };
  const paint = (): void => {
    raf = 0;
    const el = splashEl();
    const p = last.total ? last.done / last.total : 1;
    const fill = el?.querySelector<HTMLElement>('#bootsplash-bar > i');
    if (fill) fill.style.transform = `scaleX(${p.toFixed(4)})`;
    const note = el?.querySelector<HTMLElement>('#bootsplash-note');
    if (note) note.textContent = last.total ? `Loading art ${last.done} / ${last.total}` : '';
    const fb = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('.bootload-fill');
    if (fb) fb.style.transform = `scaleX(${p.toFixed(4)})`;
  };
  return (done, total) => {
    last = { done, total };
    if (!raf && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(paint);
  };
}

let newsSent = false; // the launcher gets its news once, even when StrictMode runs the first effect twice

export function Boot({ children }: { children: ReactNode }): React.ReactElement {
  // The splash leaves when BOTH hold: the art is loaded, and the update check has let go (it holds the loading screen
  // while a found update downloads, R-UPDATE-HOLD-LOADING-01; released at once in the browser).
  const [artReady, setArtReady] = useState<boolean>(false);
  // Behind the desktop launcher the launcher owns the update flow, so the check never holds the gate here.
  const [updateOk, setUpdateOk] = useState<boolean>(() => behindLauncher());
  const ready = artReady && updateOk;

  useEffect(() => {
    // Behind the desktop launcher, listen for the shell's enter / recede from the very start: they are not buffered and
    // can come during loading (launcherBoot.ts). Idempotent, so StrictMode's second run is harmless.
    armLauncherHandOff();
    if (!newsSent && behindLauncher()) {
      newsSent = true;
      // Loaded on demand: the notes never sit on the boot path, and a malformed note file can never break boot.
      void import('./launcherNews').then((m) => { reportLauncherNews(m.launcherNews()); reportLauncherNotes(m.launcherNotes()); }).catch(() => {});
      // The friends tile's numbers: a read only, so the player still shows as offline until they enter.
      void import('./launcherFriends').then((m) => m.startLauncherFriends()).catch(() => {});
    }
    if (artReady) return;
    // NB: no cross-run guard — under StrictMode the effect runs twice, and the first run's cleanup flips its
    // `alive` to false; a ref guard would block the second run from re-wiring state and deadlock the loader.
    // Running it again is harmless: `preloadBootArt` queues once and returns the same list, and `whenArtReady`
    // only listens.
    let alive = true;
    // The pop-in probe (opt-in: ?popin=1 or the Dev menu). Lazy, so a normal boot fetches none of it.
    if (popInEnabled()) startPopIn();
    // PHONES (owner 2026-10-18) gate on the title + menu art only and stream the rest (preloadPlan.ts); the board
    // art switches to its phone copy here, before anything paints it.
    applyPhoneCssArt();
    if (typeof window !== 'undefined') (window as unknown as { __artMem?: unknown }).__artMem = artMemoryStats;
    const gate = preloadBootArt(savedRunSets(), LITE_ART, ownArt());
    setArtConcurrency(GATE_CONCURRENCY);
    const painter = progressPainter();
    // Behind the desktop launcher the same progress also goes to the launcher's loading row (throttled, timer-driven).
    const reporter = behindLauncher() ? progressReporter(reportLoadProgress, () => performance.now()) : null;
    const paint = reporter ? (done: number, total: number): void => { painter(done, total); reporter.report(done, total); } : painter;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    void whenArtReady(gate, paint).then(() => {
      reporter?.flush();
      setArtConcurrency(PLAY_CONCURRENCY);
      crumb('gate open', { items: gate.length });
      startBackgroundArt(); // a phone's stream behind the short gate (no-op on desktop: everything is already queued)
      if (typeof window !== 'undefined') {
        // Read by the devlog's measuring script (and handy in a bug report): how long the gate held, for how many.
        (window as unknown as { __artGate?: unknown }).__artGate = { items: gate.length, ms: Math.round(performance.now() - t0), lite: LITE_ART };
      }
      if (alive) setArtReady(true);
    });
    return () => { alive = false; };
  }, [artReady]);

  // The desktop app's update check, reported on the splash (updateCheck.ts). It holds the loading screen while a found
  // update downloads and on the "restart and install" line; everything else (and a host page without the line) lets go.
  useEffect(() => {
    if (behindLauncher()) { setUpdateOk(true); return undefined; } // the launcher runs the update flow
    const splash = splashEl();
    const line = splash?.querySelector<HTMLElement>('#bootsplash-update');
    if (!line) { setUpdateOk(true); return undefined; }
    return watchUpdateCheck(line, () => setUpdateOk(true), splash?.querySelector<HTMLElement>('#bootsplash-skip') ?? null, splash?.querySelector<HTMLElement>('#bootsplash-dl') ?? null);
  }, []);

  // READY → fade the splash off the mounted game, then remove the node.
  //
  // The removal is belt-and-braces: `transitionend` normally fires, but it does NOT when the element is
  // display:none'd, when the tab is backgrounded mid-fade, or under `prefers-reduced-motion` where the
  // transition is `none` and there is no event at all. A timer guarantees teardown in every one of those
  // cases; whichever lands first wins, and removing an already-removed node is a no-op.
  useEffect(() => {
    if (!ready) return;
    const el = splashEl();
    if (!el) {
      // Behind the launcher with no splash on the page: still report loaded, so the launcher is never left waiting.
      if (!behindLauncher()) { releaseIntro(); return; }
      let gone = false;
      void bootWarm().then(() => { if (!gone) runLauncherHandOff(null, { resumable: resumableMatch() }); });
      return () => { gone = true; };
    }
    // The bar is full: the gate only opens once every item has settled.
    // HOLD until the fade-IN has finished. With art HTTP-cached the gate can resolve in a few hundred ms —
    // well inside the 700ms in-fade — and cutting to the out-fade there would snatch a half-visible image
    // away. `inAt` is stamped by the inline reveal script; absent (image still loading) we wait the full
    // in-fade rather than guess.
    const inAt = Number(el.dataset.inAt ?? NaN);
    const elapsed = Number.isFinite(inAt) ? performance.now() - inAt : 0;
    const hold = Math.max(0, FADE_IN_MS - elapsed);
    // THE BOOT WARM-UP (desktop, R-PERF-BOOT-WARM-01): the game is mounted underneath; its GPU layers build and its FX
    // shaders link while the splash is still opaque, so the title's first frames are smooth (`bootWarm.ts`, capped).
    // Then next frame, so the browser has painted the game underneath before the fade starts.
    let raf = 0;
    let start = 0;
    let t = 0;
    let alive = true;
    // Set when the launcher's recede came during loading: this fade is then the player's way in (launcherBoot.ts).
    let enteredOnFade = false;
    const fadeStarted = (): void => { if (enteredOnFade) { enteredOnFade = false; reportEntered(); } };
    const drop = (): void => { fadeStarted(); el.remove(); };
    // Only the splash's OWN opacity fade ends it: the bar fill's transform transition (and the art's fade-in) bubble
    // `transitionend` up here too, and the warm-up below can outlast them, so an unfiltered listener cut the splash.
    const onEnd = (e: TransitionEvent): void => { if (e.target === el && e.propertyName === 'opacity' && el.classList.contains('is-out')) drop(); };
    el.addEventListener('transitionend', onEnd);
    const t0 = performance.now();
    void bootWarm().then(() => {
      if (!alive) return;
      // BEHIND THE DESKTOP LAUNCHER the splash does not fade: it holds until the player clicks Enter Ascent, then
      // becomes the solid light and recedes (launcherBoot.ts, which also reports loaded, with whether a Versus match is
      // waiting to be resumed). Only if the shell already let the player in during loading does today's fade run below.
      if (behindLauncher()) {
        if (runLauncherHandOff(el, { resumable: resumableMatch() })) return;
        enteredOnFade = true;
      }
      const wait = Math.max(0, hold - (performance.now() - t0));
      start = window.setTimeout(() => { raf = requestAnimationFrame(() => { el.classList.add('is-out'); fadeStarted(); releaseIntro(); }); }, wait);
      t = window.setTimeout(drop, wait + FADE_MS + 250);
    });
    return () => {
      alive = false;
      window.clearTimeout(start); window.clearTimeout(t);
      if (raf) cancelAnimationFrame(raf);
      el.removeEventListener('transitionend', onEnd);
    };
  }, [ready]);

  // The FALLBACK loader renders only where the document splash is absent (a host page without it). With the
  // splash present this branch never runs — it would sit uselessly behind a full-bleed image.
  const useFallback = !ready && !splashEl();

  return (
    <>
      {ready ? children : null}
      {useFallback && (
        <div className="bootload" aria-live="polite" aria-busy="true">
          <div className="bootload-mark">ASCENT</div>
          <div className="bootload-bar"><div className="bootload-fill" /></div>
          <div className="bootload-sub">Loading…</div>
        </div>
      )}
    </>
  );
}
