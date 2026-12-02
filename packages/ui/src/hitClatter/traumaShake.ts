import { prefersReducedMotion } from '../heroAttack/easing';
import { combatHeld } from '../combatHold';
import { onCombatHardStop } from '../combatHardStop';
import { toStage } from '../stage';
import { getHitClatterConfig } from './hitClatterConfig';
import { alongTiers, hitWeight, punchDivisor, RACE_SPEED } from './hitWeight';

/**
 * THE TRAUMA SHAKE (R-HIT-OOMPH-01, owner 2026-12-02). One shake for the whole fight, replacing the fixed 7 px kill
 * shake and the 13 px crit shake: every hit ADDS trauma by its size (`hitTrauma`), a kill, a crit and a massive slam add
 * more, and trauma drains linearly. The board moves by `max x trauma^2 x noise` (px and a small turn), so a tap is a
 * whisper, hits stack, and a massive blow rocks the table.
 *
 * Transform only, on the CARDS (`[data-zone] .unit .card`, as the board kick does), never a `.row`: a transformed row
 * is its own stacking context and breaks attacker-over-defender across the two boards. Each add rebuilds ONE running,
 * additive Web Animation per card from the new trauma down to zero, so the compositor plays it with no per-frame
 * script. The turn is the board's, not each card's: every card gets the slide its seat makes about the board's centre
 * (its rect, read once per add, before anything is written). Off under reduced motion and while a Skip races.
 */

/** Trauma a hit of `amount` adds (0 for a blocked or no-damage hit). */
export function hitTrauma(amount: number): number {
  if (!(amount > 0)) return 0;
  const c = getHitClatterConfig();
  return alongTiers(amount, [c.traumaSmall, c.traumaMedium, c.traumaLarge, c.traumaMassive]);
}

/** Trauma a kill adds on top of its hit: the full `traumaKill` for a 500+ killing blow, half for the smallest. */
export function killTrauma(amount: number): number {
  return getHitClatterConfig().traumaKill * (0.5 + 0.5 * hitWeight(amount));
}

/** Trauma left `ms` after it stood at `t0`, draining `ratePerS`. */
export function traumaAt(t0: number, ratePerS: number, ms: number): number {
  return Math.max(0, t0 - (ratePerS * Math.max(0, ms)) / 1000);
}

/** Stacking: what is left plus what is added, capped at 1. */
export function stackTrauma(left: number, add: number): number {
  return Math.min(1, Math.max(0, left) + Math.max(0, add));
}

/** Smooth noise in -1..1: hashed lattice values at `freq` Hz, cosine-blended, one stream per channel. */
function lattice(i: number, ch: number, seed: number): number {
  let h = (i * 374761393 + ch * 668265263 + seed * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}
export function shakeNoise(tMs: number, ch: number, freq: number, seed = 0): number {
  const x = (tMs / 1000) * freq;
  const i = Math.floor(x);
  const f = x - i;
  const k = (1 - Math.cos(f * Math.PI)) / 2;
  return lattice(i, ch, seed) * (1 - k) + lattice(i + 1, ch, seed) * k;
}

/** The board's offset at `tMs` into a shake that started at trauma `t0`: px along x / y and a turn in degrees. */
export function shakeOffset(t0: number, ratePerS: number, tMs: number, seed = 0): { x: number; y: number; deg: number } {
  const c = getHitClatterConfig();
  const t = traumaAt(t0, ratePerS, tMs);
  const s = t * t;
  return {
    x: c.shakeMaxPx * s * shakeNoise(tMs, 0, c.shakeFreq, seed),
    y: c.shakeMaxPx * s * shakeNoise(tMs, 1, c.shakeFreq, seed),
    deg: c.shakeMaxDeg * s * shakeNoise(tMs, 2, c.shakeFreq, seed),
  };
}

/** A shake under this many px at its peak plays nothing (a small hit's whisper is not worth an animation). */
const MIN_VISIBLE_PX = 0.6;
/** Keyframe step (ms): the noise moves at ~22 Hz, so 60 samples a second keep it smooth at any refresh rate. */
const STEP_MS = 1000 / 60;

let trauma = 0;
let since = 0;
let rate = 1;
let seed = 0;
let anims: Animation[] = [];
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);

/** The trauma standing right now (tests, the tuner). */
export function currentTrauma(): number {
  return traumaAt(trauma, rate, now() - since);
}

function cards(): HTMLElement[] {
  if (typeof document === 'undefined') return [];
  return [...document.querySelectorAll<HTMLElement>('[data-zone="tavern"] .unit .card, [data-zone="warband"] .unit .card')];
}

function stopAnims(): void {
  for (const a of anims) { try { a.cancel(); } catch { /* gone with its card */ } }
  anims = [];
}

/**
 * Add trauma. `speed` is the live combat speed: the shake drains faster at speed (by the same punch divisor the
 * hit-stop uses), and none plays while a Skip races (`racing`, or a speed above the slider's top).
 */
export function addTrauma(amount: number, speed = 1, racing = speed > RACE_SPEED): void {
  if (!(amount > 0) || racing || combatHeld() || prefersReducedMotion()) return;
  const c = getHitClatterConfig();
  if (c.shakeMaxPx <= 0 && c.shakeMaxDeg <= 0) return;
  const t = now();
  const left = traumaAt(trauma, rate, t - since);
  trauma = stackTrauma(left, amount);
  since = t;
  rate = Math.max(0.05, c.shakeDecay) * punchDivisor(speed, false);
  seed = (seed + 1) % 9973;
  const peakPx = c.shakeMaxPx * trauma * trauma;
  const els = cards();
  if (els.length === 0 || (peakPx < MIN_VISIBLE_PX && c.shakeMaxDeg * trauma * trauma < 0.05)) return;
  const durMs = (trauma / rate) * 1000;
  // Read every seat first (one read per card per add), then write: the board turns about the middle of both rows.
  const seats = els.map((el) => { const r = el.getBoundingClientRect(); return { el, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  let cx = 0; let cy = 0;
  for (const s of seats) { cx += s.x; cy += s.y; }
  cx /= seats.length; cy /= seats.length;
  const samples: { o: number; x: number; y: number; rad: number }[] = [];
  for (let ms = 0; ms < durMs; ms += STEP_MS) {
    const p = shakeOffset(trauma, rate, ms, seed);
    samples.push({ o: ms / durMs, x: p.x, y: p.y, rad: (p.deg * Math.PI) / 180 });
  }
  samples.push({ o: 1, x: 0, y: 0, rad: 0 });
  stopAnims();
  for (const s of seats) {
    if (typeof s.el.animate !== 'function') continue;
    const dx = toStage(s.x - cx);
    const dy = toStage(s.y - cy);
    const frames: Keyframe[] = samples.map((k) => {
      const cos = Math.cos(k.rad), sin = Math.sin(k.rad);
      // The seat's slide when the board turns by `rad` about its centre, plus the shared jitter.
      const tx = k.x + dx * cos - dy * sin - dx;
      const ty = k.y + dx * sin + dy * cos - dy;
      return { offset: k.o, transform: `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) rotate(${k.rad.toFixed(5)}rad)` };
    });
    try { anims.push(s.el.animate(frames, { duration: durMs, composite: 'add', easing: 'linear' })); } catch { /* no WAAPI */ }
  }
}

/** Stop the shake and forget its trauma (a seek, a reset, End Combat). */
export function resetTrauma(): void {
  stopAnims();
  trauma = 0;
  since = 0;
}

onCombatHardStop(resetTrauma);
