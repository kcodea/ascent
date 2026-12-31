/**
 * FREE FALL, THE MOTION (R-PLAY-FREE-FALL-01): where a minion played from the hand is, `t` ms after it was let go.
 *
 * PURE: no DOM, no clock. `freeFall.ts` samples it once into keyframes, so nothing here runs per frame.
 *
 *   hang   the bare frame hangs where the hand let go, swells toward the camera, coasts with the throw, and is drawn
 *          toward its slot; the side it moves toward lifts, and its top starts to lift
 *   fall   gravity: distance fallen grows with time squared, the perspective tilt levels out, the shadow slides in
 *   land   flat, at the slot, with a small press. The dust and the sounds start on this instant (`freeFall.ts`)
 *
 * Owner-tuned 2026-12-23: first in the "Free fall drop" preview, then by feel in the game with the Free Fall tuner; last on
 * 2026-12-29 (hang 180 to 70, fall 120 to 60, throw 100% to 55%, pull 135% to 165%), 2026-12-30 (hang and fall to 40, the on-play
 * effect and the grab at 40) and 2026-12-31 ("lock these in": hang 64, fall 56, on-play 60, throw 55% to 5%, pull 165% to 40%;
 * later that day hang 55, fall 48 and on-play 55, as the fall starts).
 */

export const FREE_FALL = {
  /** How long it hangs after release, ms. */
  hangMs: 55,
  /** Hang to touchdown, ms. */
  fallMs: 48,
  /** When what the play sets off starts (its Shout, buffs, summons, offers), ms after release. Its own clock: the landing is hang plus fall. */
  playMs: 55,
  /** When it can be hovered and picked up again (to sell it, say), ms after release. Its own clock too. */
  grabMs: 40,
  /** How much it swells toward you as it hangs. */
  height: 0.04,
  /** How far the TOP lifts toward you, degrees (below 0 it dips away). */
  tilt: 29,
  /** When the tilt starts, as a share of the hang. */
  tiltStart: 0.2,
  /** How far the side it is moving toward lifts, degrees. */
  sideLift: 12,
  /** How far off the shadow sits while it hangs, px at `REF_W`. */
  shadow: 121,
  /** How much of the hand's speed it keeps (1 = all). */
  throw: 0.05,
  /** How strongly the slot draws it in while it hangs (1 = the plain pull; higher slides it closer before it drops). */
  pull: 0.4,
  /** Thrown UP from below the slot: how far past the slot it may go before it brakes, px at `REF_W`. */
  brakePast: 10,
  /** How hard it brakes past that point, 0 to 1. */
  brake: 0.9,
  /** The squash on the hit. */
  press: 0.03,
  pressMs: 110,
  /** Under rapid input there is no hang and no Coalesce, only a quick drop this long (R-PERF-APM-01). */
  rapidMs: 60,
  /** Playback rate: slow motion for the DEV tuner. Always ships at 1. */
  speed: 1,
};
export type FallConfig = typeof FREE_FALL;

/** Slider bounds of the DEV tuner (`FreeFallTuner.tsx`): [min, max, step], in the config's own units. */
export const FALL_RANGES: Record<keyof FallConfig, [number, number, number]> = {
  hangMs: [0, 600, 1], fallMs: [20, 500, 1], playMs: [0, 1500, 10], grabMs: [0, 1500, 10], rapidMs: [60, 300, 5], height: [0, 0.6, 0.01], shadow: [0, 220, 1],
  tilt: [-60, 60, 1], tiltStart: [0, 1, 0.05], sideLift: [0, 50, 1], throw: [0, 2.5, 0.05], pull: [0, 4, 0.05],
  brakePast: [0, 120, 1], brake: [0, 1, 0.05], press: [0, 0.15, 0.005], pressMs: [40, 300, 5], speed: [0.1, 1, 0.05],
};

/* The live values. Only a DEV build reads or keeps a tuned one: players always get FREE_FALL. */
const KEY = 'ascent.freefall.v1', DEV = !!import.meta.env?.DEV;
let cfg: FallConfig = (() => {
  if (!DEV) return FREE_FALL;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown> | null;
    const own = Object.entries(saved ?? {}).filter(([k, v]) => k in FREE_FALL && typeof v === 'number' && Number.isFinite(v));
    return { ...FREE_FALL, ...Object.fromEntries(own) };
  } catch { return FREE_FALL; }
})();
export function getFallConfig(): FallConfig { return cfg; }
export function setFallValue(key: keyof FallConfig, value: number): void {
  cfg = { ...cfg, [key]: value };
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* ignore */ }
}
export function resetFallConfig(): void {
  cfg = { ...FREE_FALL };
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** The board card's width every px above was tuned at. The real card's width over this scales them all. */
export const REF_W = 118.05;
const PERSPECTIVE = 520;
/** A throw's coast: its time constant (ms) and the furthest it can carry, px at `REF_W`. */
const COAST_MS = 110;
const COAST_MAX = 170;
/** A FLICK IS NEVER A BIG DROP (R-PLAY-FREE-FALL-01, owner 2026-12-29: "we need this removed completely"). How soon after release a
 *  card still big from being picked up is back at its held size, ms. */
const GRIP_MS = 60;
/** A quick drop from more than this far off its slot (px at `REF_W`) takes longer, up to `FAR_MS` more, so it is never a jump. */
const FAR_FROM = 120, FAR_TO = 320, FAR_MS = 100;

export interface FallInput {
  /** The held minion's centre from its slot's centre, layout px. */
  x: number; y: number;
  /** Its held size over its board size. */
  scale: number;
  /** The hand's velocity at release, layout px per ms. */
  vx: number; vy: number;
  /** The board card's width, layout px. */
  cardW: number;
  /** How much bigger than its settled held size it was let go: a flicked card is still easing down from the hover pop
   *  (`.dragshrink`). 1 = settled. It is back at the held size within `GRIP_MS` (or the hang, if that is shorter), so a flick never falls from higher than a slow drop. */
  grip?: number;
  /** Rapid input: the short form. */
  rapid?: boolean;
}

export interface FallPose {
  x: number; y: number; scale: number;
  /** Degrees. rx > 0 tips the top away, ry > 0 lifts the left side. */
  rx: number; ry: number; rz: number;
  /** Height over the table: 1 = hanging, 0 = down. */
  z: number;
  /** How far the burning plate and its light have travelled from the release point. */
  driftX: number; driftY: number;
  /** What is left of its size at release, from 1 down to 1 / `grip`: the burning plate shrinks with its minion. */
  ease: number;
}

const clamp = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);
const smooth = (u: number): number => { const c = clamp(u); return c * c * (3 - 2 * c); };
const easeOut = (u: number): number => 1 - Math.pow(1 - clamp(u), 3);

/** Release to touchdown, ms. `far` = how far from its slot it was let go, px at `REF_W`: only a quick drop minds. */
export function fallLandMs(rapid = false, far = 0): number {
  return rapid ? cfg.rapidMs + FAR_MS * clamp((far - FAR_FROM) / (FAR_TO - FAR_FROM)) : cfg.hangMs + cfg.fallMs;
}

/** The whole motion of one drop, as a function of ms since release. */
export function fallMotion(p: FallInput): (t: number) => FallPose {
  const F = cfg, k = p.cardW / REF_W, land = fallLandMs(p.rapid, Math.hypot(p.x, p.y) / k), hang = p.rapid ? 0 : F.hangMs;
  const cap = COAST_MAX * k;
  // THE THROW: it leaves at the hand's own speed and eases to a stop; a hard flick tops out at `cap`.
  const reach = Math.hypot(p.vx, p.vy) * COAST_MS * F.throw;
  const held = reach > 0 ? (cap * Math.tanh(reach / cap)) / reach : 0;
  const throwX = p.vx * COAST_MS * F.throw * held, throwY = p.vy * COAST_MS * F.throw * held;
  // It only ever carries it TOWARD the slot, never away from it or sideways past it: a flick lands from where it was let go.
  const goX = throwX * p.x < 0 ? Math.sign(throwX) * Math.min(Math.abs(throwX), Math.abs(p.x)) : 0, goY = throwY * p.y < 0 ? throwY : 0;
  const coast = (t: number): number => 1 - Math.exp(-Math.max(0, t) / (COAST_MS * (held || 1)));
  // THE PULL: what is left of the way to the slot while it hangs.
  const left = (t: number): number => Math.pow(1 - smooth(t / land), F.pull);
  const wayX = (t: number): number => (p.x + goX * coast(t)) * left(t);
  // THE BRAKE: only for a card let go BELOW its slot and thrown up past it (y down, so past is negative).
  const past = F.brakePast * k, room = (6 + 160 * Math.pow(1 - F.brake, 1.5)) * k;
  const brake = (y: number): number => {
    const over = -y - past;
    return p.y > 0 && over > 0 ? -(past + room * Math.tanh(over / room)) : y;
  };
  const roll = Math.max(-1, Math.min(1, -p.x / (160 * k))) || 0.35;
  const tiltAt = hang * F.tiltStart;
  const grip = Math.max(1, p.grip ?? 1);
  const ease = (t: number): number => 1 - (1 - 1 / grip) * easeOut(t / Math.min(GRIP_MS, hang || GRIP_MS)); // over by the end of the hang
  return (at) => {
    const t = Math.max(0, at);
    const u = clamp((t - hang) / (land - hang)), z = 1 - u * u;
    const rise = hang > 0 ? easeOut(t / hang) : clamp(t / 30);
    const top = p.scale * ease(t) * (1 + (p.rapid ? 0 : F.height) * rise), scale = 1 / (1 - (1 - 1 / top) * z);
    const hx = wayX(t), hy = brake((p.y + goY * coast(t)) * left(t));
    const across = 1 - Math.pow(u, 1.55);
    // The side lift follows how fast it really moves sideways, and is level again by touchdown.
    const from = Math.max(0, t - 8), speed = (wayX(t + 8) - wayX(from)) / (t + 8 - from) / k;
    const ry = -Math.tanh(speed / 0.35) * F.sideLift * smooth(t / 70) * (1 - smooth(u));
    const lift = Math.sin(Math.PI * Math.pow(clamp((t - tiltAt) / (land - tiltAt)), 0.85)) * F.tilt * (p.rapid ? 0.5 : 1);
    const lean = (1 - u) * Math.exp(-t / 140) * clamp(t / 40);
    const hit = t > land ? F.press * Math.sin(Math.PI * clamp((t - land) / F.pressMs)) : 0;
    return {
      x: hx * across, y: hy * across, scale: scale * (1 - hit),
      rx: -lift - (goY / cap) * 16 * lean, ry, rz: lift * 0.4 * roll, z,
      driftX: hx - p.x, driftY: hy - p.y, ease: ease(t),
    };
  };
}

const n = (v: number): string => String(Math.round(v * 1000) / 1000);

/** The card's transform for one pose (one function list at every sample, so the browser blends each part on its own). */
export function poseTransform(p: FallPose, cardW: number): string {
  return `translate(${n(p.x)}px, ${n(p.y)}px) perspective(${n(PERSPECTIVE * (cardW / REF_W))}px) rotateX(${n(p.rx)}deg) rotateY(${n(p.ry)}deg) rotateZ(${n(p.rz)}deg) scale(${n(p.scale)})`;
}

/** `[0, step, 2 step, …, end]`: the sample times of one baked track, always ending exactly on `end`. */
export function sampleTimes(end: number, step = 10): number[] {
  const out: number[] = [];
  for (let t = 0; t < end - 0.5; t += step) out.push(t);
  out.push(end);
  return out;
}

/** The hand's velocity over its last 100 ms (px per ms). A hand that stopped first throws nothing. */
export function releaseVelocity(trail: readonly { x: number; y: number; t: number }[], now: number): { vx: number; vy: number } {
  const near = trail.filter((q) => now - q.t < 100);
  const a = near[0], b = near[near.length - 1];
  if (!a || !b || a === b) return { vx: 0, vy: 0 };
  const dt = Math.max(16, now - a.t);
  return { vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt };
}
