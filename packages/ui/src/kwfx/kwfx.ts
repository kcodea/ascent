import type { CSSProperties } from 'react';
import { useSyncExternalStore } from 'react';
import { isPhone } from '../deviceClass';
import { reportEvent } from '../errorReport';
import { AuraPictures, pictureFault } from './auraPictures';
import manifest from './manifest.json';
import { riseLookChanged } from './riseClock';

/**
 * BAKED KEYWORD AURAS (perf 2026-11-18, R-PERF-KEYWORD-AURA-01).
 *
 * Rise, Flurry, Execute and Rebirth's crown are AUTHORED as DOM + CSS (Card.tsx's live markup, styles.css between the
 * KWFX-LIVE markers, flurryConfig / rebirthConfig; Rise and Execute are DRAWN, by scripts/kwfx/rise-bake.mjs). Live, each one is 10 to 40 animating compositor
 * layers and as many running CSS animations PER CARD: every keyword on 14 cards was 1,500 layers and 1,225 animations
 * and held an idle shop at 37 to 64 ms a frame on an RTX 4080. So the card shows a CAPTURE of the live aura instead:
 * one looping animated AVIF per aura (`/kwfx/<id>.avif`, made by `scripts/kwfx/capture.mjs` from the live markup),
 * on ONE layer with NO CSS animation. Chrome advances an animated image on the compositor and decodes each frame once
 * for every card that shows it, so the cost no longer scales with the element count or runs on the main thread.
 *
 * The live markup stays, and is what renders when:
 *  - the pictures have not loaded (or cannot: a browser without animated AVIF never reports them ready, so it keeps
 *    the live aura; nothing is ever blank);
 *  - the aura is being RETUNED (a DEV tuner has moved a value away from the shipped one: the picture would be stale);
 *  - `localStorage['ascent.kwfx'] = 'live'` (the capture script sets it: it photographs the live aura; also the switch
 *    to compare the two by eye);
 *  - the device is a phone (unchanged there until the capture is checked on WebKit: its animated-image path is not
 *    Chrome's, see the devlog);
 *  - under test (nothing loads there, so the suite keeps asserting the authored markup).
 * A moving picture that loads but does not DRAW leaves an empty box, so each is checked (`auraPictures.ts`, R-FX-AURA-SEEN-01):
 * an aura whose picture draws nothing shows its still, by `data-aura-still` on the root (styles.css), until it draws again.
 * A change to the authored look needs `node scripts/kwfx/capture.mjs` run again: `kwfx.test.ts` fails until the
 * manifest's signature matches the sources.
 */
export type AuraId = 'rise' | 'flurry' | 'execute' | 'rebirth';

function forcedLive(): boolean {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem('ascent.kwfx') === 'live'; } catch { return false; }
}
/**
 * WHICH AURAS STAY LIVE BY DEFAULT: none. All four play their picture at 60 a second (measured 2026-11-19, devlog
 * 2026-11-19-kwfx-60fps): an animated image cannot play faster than about 90 a second in Chromium (a frame of 10 ms
 * or less is held for 100 ms), and keeping Flurry live, even with its no-op blend mode and idle breathe layer
 * removed, held 14 Flurry cards at 7.5 ms a frame (all four keywords: 11.6 ms). A per-display-frame canvas that
 * cross-fades the pictures cost about 4x the GPU time of the images.
 * `localStorage['ascent.kwfx.live']` lists auras to keep live (comma separated, e.g. `flurry`) to compare by eye.
 */
const DEFAULT_LIVE = '';
function liveList(): ReadonlySet<string> {
  let v: string | null = null;
  try { v = typeof localStorage !== 'undefined' ? localStorage.getItem('ascent.kwfx.live') : null; } catch { /* default */ }
  return new Set((v ?? DEFAULT_LIVE).split(',').map((s) => s.trim()).filter(Boolean));
}
const LIVE_AURAS = liveList();

/** Decided once per page: may this device show the baked auras at all? */
export const KWFX_ENABLED: boolean = typeof window !== 'undefined' && !forcedLive() && !isPhone();

/** What each aura can show. Until its pictures are in (and as long as its still will not load) the live aura renders. */
let pictures: AuraPictures<HTMLImageElement> | null = null;
const loaded = (id: AuraId): boolean => pictures !== null && pictures.of(id) !== 'live';
const retuned = new Set<AuraId>();
const listeners = new Set<() => void>();
const notify = (): void => { for (const fn of listeners) fn(); };
const subscribe = (fn: () => void): (() => void) => { listeners.add(fn); return () => listeners.delete(fn); };

/** The same for Rise, whose arriving souls must know where the loop is (`riseClock.ts`): each card's look coming and going is noted. */
const subscribeRise = (fn: () => void): (() => void) => { const off = subscribe(fn); riseLookChanged(); return () => { off(); riseLookChanged(); }; };

/** A tuner moved this aura away from its shipped values (or back): show the live markup while it differs. */
export function markAuraRetuned(id: AuraId, on: boolean): void {
  if (retuned.has(id) === on) return;
  if (on) retuned.add(id); else retuned.delete(id);
  notify();
}

/** Pure: which markup an aura renders. Exported for the test. */
export function auraIsLive(enabled: boolean, loaded: boolean, moved: boolean): boolean {
  return !enabled || !loaded || moved;
}

/** True when this aura must render its live DOM (see above). In production it flips once, when the pictures land. */
export function useAuraLive(id: AuraId): boolean {
  return useSyncExternalStore(id === 'rise' ? subscribeRise : subscribe, () => auraIsLive(KWFX_ENABLED, loaded(id), retuned.has(id) || LIVE_AURAS.has(id)), () => true);
}

type Baked = { w: number; h: number };
const AURAS = (manifest as { auras: Record<string, Baked> }).auras;
const box = (id: string): CSSProperties => {
  const a = AURAS[id];
  return a ? { width: `calc(var(--ccw) * ${a.w})`, height: `calc(var(--ccw) * ${a.h})` } : {};
};
/** The baked picture's box per file, in card-art widths (`--ccw`), from the capture's manifest. Static objects, so a
 *  card's props stay referentially stable. The picture itself is chosen by CLASS in styles.css (a literal `url()` in a
 *  stylesheet rule is one shared image; an inline url would be a new image per element, docs/performance.md 3m). */
export const KWFX_BOX = {
  rise: box('rise'),
  flurry: box('flurry'),
  execute: box('execute'),
  rebirth: box('rebirth'),
  rebirthShield: box('rebirth-shield'),
} as const;

/** Name the auras that must show their still on the root, where styles.css reads it, and any picture that moved to a new address
 *  (`--kwfx-<id>`). No card renders again for either. */
function markStills(ids: readonly string[]): void {
  for (const id of ids) {
    const src = pictures?.source(id);
    if (src) document.documentElement.style.setProperty(`--kwfx-${id}`, `url('${src}')`);
  }
  const still = (['rise', 'flurry', 'execute', 'rebirth'] as const).filter((id) => pictures?.of(id) === 'still');
  if (still.length > 0) document.documentElement.setAttribute('data-aura-still', still.join(' ')); else document.documentElement.removeAttribute('data-aura-still');
}

/** Idle time, and never while the game is out of sight: a hidden page may put off its decodes. */
function whenIdle(fn: () => void, ms: number): void {
  setTimeout(() => {
    if (document.visibilityState === 'hidden') { document.addEventListener('visibilitychange', () => whenIdle(fn, 1000), { once: true }); return; }
    if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 10_000 }); else fn();
  }, ms);
}

let loading = false;
/** Load every animated picture and every still, check that they draw, then show them. Called once, a moment after boot. */
export function loadKwfx(): void {
  if (loading || !KWFX_ENABLED || typeof Image === 'undefined') return;
  loading = true;
  // Only where the browser says it decodes AVIF through the same decoder family it animates images with (Chromium,
  // recent Firefox). A browser that showed an animated AVIF as a still would freeze every aura: it keeps the live ones.
  const dec = (globalThis as { ImageDecoder?: { isTypeSupported?: (t: string) => Promise<boolean> } }).ImageDecoder;
  if (!dec?.isTypeSupported) return;
  // Public-folder files carry BASE_URL (itch serves from a sub-path, the desktop shell from a file root).
  const base = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
  // An aura that stays live never shows its picture: do not fetch it.
  const ids = Object.keys(AURAS).filter((id) => !LIVE_AURAS.has(id.split('-')[0]!));
  const all = new AuraPictures<HTMLImageElement>(ids, `${base}kwfx/`, {
    open: (src) => new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error(src));
      img.src = src;
    }),
    fault: pictureFault,
    later: whenIdle,
    changed: () => { markStills(ids); notify(); riseLookChanged(); },
    report: (aura, fault, when) => {
      if (import.meta.env?.DEV) console.warn('[kwfx] a moving aura picture does not draw; its still stands in', aura, fault);
      reportEvent('aura_still', 'a keyword aura shows its still', { aura, fault, when });
    },
  });
  void dec.isTypeSupported('image/avif')
    .then((ok) => { if (ok) { pictures = all; return all.load(); } return undefined; })
    .catch((err: unknown) => { if (import.meta.env?.DEV) console.warn('[kwfx] the baked auras did not load; the live auras stay', err); });
}
if (KWFX_ENABLED && import.meta.env?.MODE !== 'test') setTimeout(loadKwfx, 1500);
