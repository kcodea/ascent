/**
 * THE INTRO FILM (R-INTRO-FILM-01): "The Climb", 3:40, played once for every player on their way into the menu.
 *
 * WHEN: right after Enter Ascent (the launcher's light recedes onto it) or, with no launcher, as the loading splash
 * fades. Once per device: it counts as seen the moment it starts playing. Settings has "Watch intro" to see it again.
 *
 * THE END: it plays out to the logo and stays there until the player presses Skip (or Esc). It never closes itself.
 *
 * NEVER IN THE WAY: Skip is on screen from the first second and Esc does the same. A film that is not playing within
 * `INTRO_START_CAP_MS` (a slow line, a format the device cannot play) is dropped, the player lands on the menu, and it
 * is NOT counted as seen. It does not start by itself for a player who asked for reduced motion, who has a Versus match
 * to go back to, on a dev server, or in a browser driven by a script (one driven over raw CDP reads as a person: those scripts set `INTRO_SEEN_KEY`).
 * `?intro=1` starts it anywhere.
 *
 * THE FILES (`apps/web/public`): `intro/intro.mp4` is the 1080p AV1 film; `m1/intro/intro.mp4` is the small H.264 copy a
 * phone plays. The `m1/` path is what keeps the big one out of the phone pack (phonePackBuild.mjs). They ship inside the
 * game rather than being fetched later, because a new player needs the film at their very first Enter.
 */
import { FIGHT_BENCH_ON, PHONE_BENCH_ON } from './perfLogFlag';
import { useSyncExternalStore } from 'react';
import { masterLevel } from './audio/master';
import { crumb } from './crashLog';
import { isDesktop } from './desktop';
import { LITE_ART, PHONE_ART_DIR } from './phoneArt';
import { getVolume, isMuted } from './sfx';

export const INTRO_SEEN_KEY = 'ascent.introSeen.v1';
/** A film that has not started this long after it was asked to is dropped. */
export const INTRO_START_CAP_MS = 5000;
/** The fade into the menu: from the logo it ends on, and from a Skip part-way through. */
export const INTRO_END_FADE_MS = 1200;
export const INTRO_SKIP_FADE_MS = 450;
export const INTRO_FILE = 'intro/intro.mp4';
const AV1 = 'video/mp4; codecs="av01.0.08M.08"';

export function introSeen(): boolean {
  try { return localStorage.getItem(INTRO_SEEN_KEY) === '1'; } catch { return true; } // no storage: never nag every launch
}
export function markIntroSeen(): void {
  try { localStorage.setItem(INTRO_SEEN_KEY, '1'); } catch { /* it plays again next time */ }
}

/** Everything the "does it start by itself" decision reads. */
export interface IntroProbe {
  seen: boolean;
  forced: boolean;
  dev: boolean;
  automated: boolean;
  reducedMotion: boolean;
  resumableMatch: boolean;
}
export function introAutoPlays(p: IntroProbe): boolean {
  if (p.forced) return true;
  return !p.seen && !p.dev && !p.automated && !p.reducedMotion && !p.resumableMatch;
}
export function probeIntro(resumableMatch: boolean): IntroProbe {
  const has = typeof window !== 'undefined';
  return {
    seen: introSeen(),
    forced: has && new URLSearchParams(window.location.search).get('intro') === '1',
    dev: import.meta.env.DEV,
    automated: !has || navigator.webdriver === true || PHONE_BENCH_ON || FIGHT_BENCH_ON, // a bench drives the menu itself
    reducedMotion: has && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    resumableMatch,
  };
}

/** The film this device plays: the phone copy on a phone, and wherever AV1 cannot be played. */
export function introUrl(canPlay: (type: string) => string, lite = LITE_ART, base: string = import.meta.env.BASE_URL): string {
  return lite || canPlay(AV1) === '' ? `${base}${PHONE_ART_DIR}/${INTRO_FILE}` : `${base}${INTRO_FILE}`;
}

/** The desktop shell answers a request with the whole file and no byte ranges, so there the film is read once into
 *  memory and played from that. A browser and the phone app stream it. */
export async function introSource(url: string): Promise<{ src: string; release: () => void }> {
  if (!isDesktop()) return { src: url, release: () => {} };
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const src = URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: 'video/mp4' }));
  return { src, release: () => URL.revokeObjectURL(src) };
}

/** The film follows Game sounds and the Master volume. */
export function introVolume(): number {
  return isMuted() ? 0 : Math.min(1, Math.max(0, getVolume() * masterLevel()));
}

// ── "The screen is ours": the splash or the launcher's light has begun to leave ──────────────────────────────────
let released = false;
const waiting = new Set<() => void>();
/** Called as the loading splash (Boot.tsx) or the launcher's light (launcherBoot.ts) starts to fade. Idempotent. */
export function releaseIntro(): void {
  if (released) return;
  released = true;
  const run = [...waiting];
  waiting.clear();
  for (const cb of run) {
    try { cb(); } catch (e) { crumb('intro: start threw', { error: String(e).slice(0, 200) }); }
  }
}
export function whenIntroReleased(cb: () => void): () => void {
  if (released) { cb(); return () => {}; }
  waiting.add(cb);
  return () => { waiting.delete(cb); };
}

// ── Is the film up? ('auto' = on the way in, 'watch' = from Settings) ───────────────────────────────────────────
export type IntroShow = 'auto' | 'watch' | null;
let show: IntroShow = null;
const listeners = new Set<() => void>();
export function setIntroShow(next: IntroShow): void {
  if (next === show) return;
  show = next;
  for (const l of [...listeners]) l();
}
/** Settings' "Watch intro". */
export const watchIntro = (): void => setIntroShow('watch');
const read = (): IntroShow => show;
export function useIntroShow(): IntroShow {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, read, read);
}

export function __resetIntroForTests(): void {
  released = false;
  show = null;
  waiting.clear();
}
