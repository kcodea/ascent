import { playFxSound, type FxSoundHandle } from '../../sfx';

/**
 * THE AWAKENING'S SCORE: the owner's own mix from the sound editor (2026-12-29), on the same clock as the picture. Times
 * are ms from the start; `v` is the volume, `p` the pitch in semitones (it changes the speed too), `c0` / `c1` what is cut
 * off the clip's start / end, `fi` / `fo` the fades. Clips are named without their folder, so the phone's decode-ahead
 * scan (audio/codeClips.ts) leaves them out: a phone never plays this (R-ANCIENT-PHONE-MEMORY-01).
 */
interface Hit { clip: string; at: number; v: number; p?: number; c0?: number; c1?: number; fi?: number; fo?: number }
const MASTER = 0.8;
const FX = 'fx/';
export const AWAKEN_SCORE: readonly Hit[] = [
  { clip: `${FX}ancient-whoosh-in`, at: -50, v: 0.22, c0: 672, fi: 320 },
  { clip: `${FX}stars-rumble`, at: -10, v: 0.33, c0: 385, fi: 330 },
  { clip: `${FX}ancient-opening-rise`, at: 0, v: 0.3, c0: 450, c1: 1600, fo: 500 },
  { clip: 'gateslam', at: 770, v: 0.14, p: 5.2 }, // ring 1 locks
  { clip: 'gateslam', at: 1110, v: 0.28, p: 2.4 },
  { clip: 'gateslam', at: 1410, v: 0.36, p: -0.9 },
  // STAND-INS for the owner's two own files (the ring's grind at 1580 ms, v 0.72, p 0.6; the eyes' ding at v 0.09 /
  // 0.09 / 0.10, p -3.2 / -8.4 / -10.4, c1 505 / 615 / 900, fo 820 / 700 / 850), until they are in the repo.
  { clip: 'wipegears', at: 2130, v: 0.22, p: -3.9 },
  { clip: `${FX}ancient-hp-explosion`, at: 2050, v: 0.22, p: -7.4 },
  { clip: `${FX}ancient-explosion-swoosh`, at: 2082, v: 0.3 },
  { clip: `${FX}grim-eyes-ignite`, at: 2920, v: 0.3, p: -3.2 },
  { clip: `${FX}grim-eyes-ignite`, at: 3074, v: 0.3, p: -5.4 },
  { clip: `${FX}grim-eyes-ignite`, at: 3178, v: 0.3, p: -7.4 },
  { clip: `${FX}ancient-slam`, at: 3602, v: 0.19, p: -3.9 }, // the light comes up
  { clip: `${FX}reveal-shimmer`, at: 3610, v: 0.5, p: -1.8 },
  { clip: `${FX}ancient-pick-pulse`, at: 4480, v: 0.13, p: -2.3 }, // three are chosen
  { clip: `${FX}reveal-shimmer`, at: 5180, v: 0.9 },
  { clip: `${FX}ancient-slam`, at: 5340, v: 0.36, p: -5 }, // the thrones settle
  { clip: 'gateslam', at: 5540, v: 0.46, p: -3.9 }, // the title lands
];

/** Decode every clip ahead (a silent play starts the decode). */
export function warmScore(): void {
  for (const clip of new Set(AWAKEN_SCORE.map((h) => h.clip))) playFxSound(clip, { gain: 0, bus: 'hero' })?.stop(0);
}

/** Play the score from `from` ms in. Returns its stop. */
export function playScore(from = 0): (fadeMs?: number) => void {
  const live: FxSoundHandle[] = [], timers: number[] = [];
  for (const h of AWAKEN_SCORE) {
    const wait = h.at - from, rate = 2 ** ((h.p ?? 0) / 12);
    if (wait < -60) continue;
    // Booked a moment ahead on the audio clock, so a sound still lands on its frame when the page is busy.
    timers.push(window.setTimeout(() => {
      const v = playFxSound(h.clip, { gain: h.v * MASTER, rate, bus: 'hero', delayMs: Math.min(120, Math.max(0, wait)), startOffsetMs: (h.c0 ?? 0) + Math.max(0, -wait) * rate, endOffsetMs: h.c1, fadeInMs: h.fi, fadeOutMs: h.fo });
      if (v) live.push(v);
    }, Math.max(0, wait - 120)));
  }
  return (fadeMs = 200) => { for (const t of timers) window.clearTimeout(t); for (const v of live) v.stop(fadeMs); };
}
