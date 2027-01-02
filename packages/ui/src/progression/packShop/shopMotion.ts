/**
 * The pack shop's small motion rules, pure (no Pixi, no DOM) so they are testable: the shake detector, the counter
 * line's rubber band, the price tag's swing, the hand's fan places and when the hidden scene sleeps. State objects are
 * mutated in place so a per-frame or per-event caller allocates nothing. `dt` is in 60 Hz frames.
 */
import { handPile } from './shopLayout';

// ---------------------------------------------------------------- shake to listen

/** A shake is this many direction changes ... */
export const SHAKE_CHANGES = 3;
/** ... within this long. */
export const SHAKE_WINDOW_MS = 400;
/** A move shorter than this (canvas px, per pointer event) has no direction: jitter never counts. */
export const SHAKE_MIN_STEP = 4;

export interface ShakeState { sx: number; sy: number; times: Float64Array; head: number; n: number }

export const newShake = (): ShakeState => ({ sx: 0, sy: 0, times: new Float64Array(SHAKE_CHANGES), head: 0, n: 0 });

export function resetShake(s: ShakeState): void {
  s.sx = 0; s.sy = 0; s.head = 0; s.n = 0;
}

/**
 * One pointer move of (`dx`, `dy`) at `nowMs`. A reversal on either axis is a direction change; true when the last
 * `SHAKE_CHANGES` changes all fall within `SHAKE_WINDOW_MS` (the history then starts over, so one shake fires once).
 */
export function stepShake(s: ShakeState, dx: number, dy: number, nowMs: number): boolean {
  let changed = false;
  if (Math.abs(dx) >= SHAKE_MIN_STEP) {
    const g = Math.sign(dx);
    if (s.sx !== 0 && g !== s.sx) changed = true;
    s.sx = g;
  }
  if (Math.abs(dy) >= SHAKE_MIN_STEP) {
    const g = Math.sign(dy);
    if (s.sy !== 0 && g !== s.sy) changed = true;
    s.sy = g;
  }
  if (!changed) return false;
  s.times[s.head] = nowMs;
  s.head = (s.head + 1) % SHAKE_CHANGES;
  if (s.n < SHAKE_CHANGES) s.n++;
  if (s.n < SHAKE_CHANGES) return false;
  const oldest = s.times[s.head]!; // the ring is full: the next write slot holds the oldest change
  if (nowMs - oldest > SHAKE_WINDOW_MS) return false;
  s.head = 0; s.n = 0;
  return true;
}

// ---------------------------------------------------------------- the counter line's rubber band

/** `y` below `lineY` pulled back toward the line: a soft limit that never goes more than `reach` past it. */
export function rubberY(y: number, lineY: number, reach: number): number {
  if (y <= lineY) return y;
  if (!(reach > 0)) return lineY;
  return lineY + reach * (1 - Math.exp(-(y - lineY) / reach));
}

// ---------------------------------------------------------------- the price tag's swing

/** The tag's spring (per frame^2), its damping (per frame), how hard the pack's acceleration pushes it, its limit. */
const SWING_K = 0.025;
const SWING_C = 0.14;
const SWING_PUSH = 0.9;
const SWING_MAX = 0.9;
const SWING_SETTLE = 1e-4;

/** The tag's angle (radians; positive = clockwise, its bottom swung left) and angular velocity. */
export interface Swing { a: number; v: number }

export const newSwing = (): Swing => ({ a: 0, v: 0 });

/**
 * Step the hanging tag by `dt` frames. `accel` is the pack's horizontal acceleration in pack heights per frame^2: the
 * tag's bottom lags behind it, then the damped spring settles it. False once it rests (snapped to exactly 0).
 */
export function stepSwing(s: Swing, accel: number, dt: number): boolean {
  const steps = Math.max(1, Math.ceil(dt));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    s.v += (-SWING_K * s.a - SWING_C * s.v + SWING_PUSH * accel) * h;
    s.a += s.v * h;
    if (s.a > SWING_MAX) { s.a = SWING_MAX; s.v = Math.min(0, s.v); }
    if (s.a < -SWING_MAX) { s.a = -SWING_MAX; s.v = Math.max(0, s.v); }
  }
  if (accel === 0 && Math.abs(s.a) < SWING_SETTLE && Math.abs(s.v) < SWING_SETTLE) { s.a = 0; s.v = 0; return false; }
  return true;
}

// ---------------------------------------------------------------- the hand

export interface HandFan { places: number; shown: number; piled: number }

/**
 * The hand's fan for `n` owned packs plus `reserve` places held for packs on their way in (a purchase): the fanned
 * packs, the piled ones and the number of places (`shopLayout.ts` `handPoseInto`'s `shown`, which counts the pile).
 * Allocates (via `handPile`): call it when the hand changes, not per frame.
 */
export function handFanInto(out: HandFan, n: number, reserve: number): HandFan {
  const p = handPile(Math.max(0, n) + Math.max(0, reserve));
  out.shown = p.shown;
  out.piled = p.piled;
  out.places = p.shown + (p.piled > 0 ? 1 : 0);
  return out;
}

// ---------------------------------------------------------------- the hidden scene

/**
 * Whether the scene may sleep this frame: it is hidden (faded all the way out and meant to stay out, as under the
 * opener) and no Aether is in flight. Then nothing on it can be seen, so the ticker stops (the stage's dust and the
 * shelf's idle light included) until `setVisible(true)` or another call wakes it.
 */
export function hiddenAsleep(fadeAlpha: number, fadeTo: number, aetherInFlight: number): boolean {
  return fadeAlpha <= 0 && fadeTo <= 0 && aetherInFlight <= 0;
}

// ---------------------------------------------------------------- hit tests and the carry's small decisions

/**
 * Whether (px, py) lies inside a `w` x `h` rectangle centred on (cx, cy) and rotated by `rot` radians (as Pixi rotates a
 * view: positive is clockwise on a y-down canvas). The point is turned back into the rectangle's own frame; no
 * allocation.
 */
export function inRotatedRect(px: number, py: number, cx: number, cy: number, w: number, h: number, rot: number): boolean {
  const dx = px - cx, dy = py - cy;
  const c = Math.cos(-rot), s = Math.sin(-rot);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2;
}

/**
 * Whether a pack that reaches the pedestal stays parked there: only when it is arriving from a play (`toPedestal`) and
 * the scene was not shown again meanwhile (`shownAgain`: `setVisible(true)` landed during the travel, so the handoff is
 * already over and the shelf must come back).
 */
export function parksOnArrival(phase: string, shownAgain: boolean): boolean {
  return phase === 'toPedestal' && !shownAgain;
}

/**
 * Whether hand place `j` (of `places`) is hidden because a bought pack is on its way into it: the shell has already
 * grown the hand (`n` > `buyN`, the hand's size when the purchase was dropped) while the purchase waits (`buying`) or
 * travels in (`toHand`), so the travelling pack is drawn in its place instead. The bought pack is the fan's last place.
 */
export function arrivingPlaceHidden(phase: string, n: number, buyN: number, j: number, places: number): boolean {
  return (phase === 'buying' || phase === 'toHand') && n > buyN && j === places - 1;
}

// ---------------------------------------------------------------- the carried pack's dive

/** `v` with a dead zone of `dead` taken off its magnitude: 0 inside it, continuous at its edge (no step in the dive). */
export function softDead(v: number, dead: number): number {
  const a = Math.abs(v) - dead;
  return a > 0 ? (v < 0 ? -a : a) : 0;
}

/**
 * THE POINTER'S VELOCITY, measured from the pointer's own samples (coalesced events, with their timestamps), not from
 * how far the pack happened to move between two frames: pointer events land unevenly against frames (two in one
 * frame, none in the next), and a per-frame difference turns that into a shiver in the dive. `vx` / `vy` are px per 60 Hz
 * frame, low-passed with a time constant of `VEL_TAU_MS`.
 */
export interface PointerVel { x: number; y: number; t: number; vx: number; vy: number }
const FRAME_MS = 1000 / 60;
const VEL_TAU_MS = 40;
/** No sample for longer than this and the pointer is taken to be slowing to a stop ... */
const VEL_GRACE_MS = 34;
/** ... over this time constant. */
const VEL_STOP_TAU_MS = 40;

export const newPointerVel = (): PointerVel => ({ x: 0, y: 0, t: 0, vx: 0, vy: 0 });

/** Start measuring from rest at (x, y), time `t` (ms). */
export function resetPointerVel(p: PointerVel, x: number, y: number, t: number): void {
  p.x = x; p.y = y; p.t = t; p.vx = 0; p.vy = 0;
}

/** One pointer sample at (x, y), time `t` (ms). A sample at the same (or an earlier) time only moves the position. */
export function samplePointerVel(p: PointerVel, x: number, y: number, t: number): void {
  const dt = t - p.t;
  if (dt > 0) {
    const a = 1 - Math.exp(-dt / VEL_TAU_MS);
    p.vx += (((x - p.x) / dt) * FRAME_MS - p.vx) * a;
    p.vy += (((y - p.y) / dt) * FRAME_MS - p.vy) * a;
    p.t = t;
  }
  p.x = x; p.y = y;
}

/** What share of the measured velocity still holds at `now` (ms): 1 while samples keep arriving, falling to 0 after. */
export function pointerVelDecay(p: PointerVel, now: number): number {
  const age = now - p.t - VEL_GRACE_MS;
  return age <= 0 ? 1 : Math.exp(-age / VEL_STOP_TAU_MS);
}

// ---------------------------------------------------------------- a returned pack sits down

/** How long a returned pack's settle lasts (60 Hz frames) and how deep it dips (its own heights). */
export const SETTLE_FRAMES = 16;
export const SETTLE_DEPTH = 0.022;

/** The settle's dip at progress `u` (0..1): a smooth bob, 0 with no kink at either end and 1 in the middle. */
export function settleDip(u: number): number {
  if (!(u > 0) || u >= 1) return 0;
  const s = Math.sin(Math.PI * u);
  return s * s;
}

// ---------------------------------------------------------------- the shelf drops back in

/**
 * THE SHELF COMES BACK WITH A BOUNCE (owner 2026-12-04: "just after the cards fly into the session deck, the shop packs should
 * drop down with a bounce"): when the showcase leaves, each shelf pack falls from above the room into its place, left to
 * right, and bounces. Frames are 60 Hz; the height is the scene's.
 */
export const SHELF_DROP_FRAMES = 42;
export const SHELF_DROP_STAGGER = 4;
export const SHELF_DROP_HEIGHT = 0.75;

/** How far above its place a dropping pack still is at progress `u` (1 = the full drop, 0 = home): a fall and two bounces. */
export function shelfDropLeft(u: number): number {
  if (!(u > 0)) return 1;
  if (u >= 1) return 0;
  // the classic bounce-out (a fall, then bounces of 0.25, 0.06, 0.016), its bounces halved
  const n = 7.5625, d = 2.75;
  let e: number;
  if (u < 1 / d) e = n * u * u;
  else if (u < 2 / d) { const t = u - 1.5 / d; e = n * t * t + 0.75; }
  else if (u < 2.5 / d) { const t = u - 2.25 / d; e = n * t * t + 0.9375; }
  else { const t = u - 2.625 / d; e = n * t * t + 0.984375; }
  return u < 1 / d ? 1 - e : (1 - e) * 0.5;
}

// ---------------------------------------------------------------- the hand's views, keyed by pack

/**
 * Bind the first `count` packs of `hand` (their fan places) to the hand's pool of views, KEYED BY PACK: a pack already
 * on a view keeps it (so it keeps its own motion and glides to its new place), a view whose pack left the fan is freed,
 * and a pack new to the fan takes a free view and is marked in `fresh`. Writes `placeView` (place -> view, -1 past
 * `count`). Allocates nothing. True when any binding changed.
 */
export function bindFan(
  viewId: (string | null)[], placeView: Int32Array, fresh: Uint8Array, hand: readonly { packId: string }[], count: number,
): boolean {
  const views = viewId.length;
  const n = Math.min(count, hand.length, views, placeView.length);
  let used = 0, changed = false;
  placeView.fill(-1);
  for (let j = 0; j < n; j++) {
    const id = hand[j]!.packId;
    for (let v = 0; v < views; v++) if (!(used & (1 << v)) && viewId[v] === id) { placeView[j] = v; used |= 1 << v; break; }
  }
  for (let v = 0; v < views; v++) if (!(used & (1 << v)) && viewId[v] !== null) { viewId[v] = null; changed = true; }
  for (let j = 0; j < n; j++) {
    if (placeView[j] !== -1) continue;
    for (let v = 0; v < views; v++) {
      if (used & (1 << v)) continue;
      viewId[v] = hand[j]!.packId; fresh[v] = 1; used |= 1 << v; placeView[j] = v; changed = true;
      break;
    }
  }
  return changed;
}

/**
 * A hand that grew by more than one pack at once (a box bought): the new packs arrive one after another, `step` apart
 * from `now` (any clock), in hand order. Writes each new pack's arrival into `out` and returns how many were staggered
 * (0 for a single new pack, which simply arrives). Allocates nothing beyond `out`'s entries; call it on a hand change.
 */
export function staggerArrivals(
  prev: ReadonlySet<string>, next: readonly { packId: string }[], now: number, step: number, out: Map<string, number>,
): number {
  let fresh = 0;
  for (const p of next) if (!prev.has(p.packId)) fresh++;
  if (fresh < 2) return 0;
  let k = 0;
  for (const p of next) if (!prev.has(p.packId)) out.set(p.packId, now + step * k++);
  return k;
}

// ---------------------------------------------------------------- a refused purchase flies back to the shelf

/** A taken-back pack on its way to the shelf (owner 2026-11-30; R-PROG-PACK-14): as drawn now (canvas px; `lie` in degrees). */
export interface ReturnFlight { x: number; y: number; h: number; rot: number; alpha: number; lie: number; glow: number }
export const newReturnFlight = (): ReturnFlight => ({ x: 0, y: 0, h: 0, rot: 0, alpha: 0, lie: 0, glow: 0 });
/** Its ease per frame, its fade, and how near its place counts as there (px). */
const RETURN_EASE = 0.13;
const RETURN_FADE = 0.16;
const RETURN_NEAR = 0.75;

/**
 * Step the flight by `dt` frames toward `goal`; null (its place is not on the shelf shown: another tab, the offer gone)
 * fades it where it is. `hide` fades it on its way (a pack is being played, or its place is not to be filled). True once
 * it is done: on its place exactly, or faded out.
 */
export function stepReturn(
  r: ReturnFlight, goal: Readonly<{ x: number; y: number; h: number; rot: number; alpha: number }> | null, hide: boolean, dt: number,
): boolean {
  const k = 1 - Math.pow(1 - RETURN_EASE, dt), ka = 1 - Math.pow(1 - RETURN_FADE, dt);
  const to = hide || !goal ? 0 : goal.alpha;
  r.alpha += (to - r.alpha) * ka;
  if (Math.abs(to - r.alpha) < 0.01) r.alpha = to;
  r.lie -= r.lie * k;
  r.glow -= r.glow * ka;
  if (goal) {
    r.x += (goal.x - r.x) * k; r.y += (goal.y - r.y) * k; r.h += (goal.h - r.h) * k; r.rot += (goal.rot - r.rot) * k;
    if (Math.abs(goal.x - r.x) < RETURN_NEAR && Math.abs(goal.y - r.y) < RETURN_NEAR && Math.abs(goal.h - r.h) < RETURN_NEAR) {
      r.x = goal.x; r.y = goal.y; r.h = goal.h; r.rot = goal.rot; r.alpha = to; r.lie = 0; r.glow = 0;
      return true;
    }
  }
  return to === 0 && r.alpha === 0;
}

/**
 * Where a refused purchase (`ids`, of `offerId`) is drawn when it is taken back: `carried` (the held pack: in the player's
 * hand, on its way somewhere, or on the pedestal), `counter` (its place on the counter) or `none` (another pack is being
 * played: the counter is faded out, so nothing flies). A bought pack still travelling in stands for the refused one only
 * when the refused one is the newest of its type (`newest`).
 */
export function refusedFrom(
  phase: string, dragId: string | null, parkedId: string | null, ids: ReadonlySet<string>, offerId: string, newest: boolean,
): 'carried' | 'counter' | 'none' {
  if (parkedId !== null) return ids.has(parkedId) ? 'carried' : 'none';
  if (dragId !== null) {
    if ((phase === 'heldHand' || phase === 'toHandBack' || phase === 'toPedestal') && ids.has(dragId)) return 'carried';
    if (phase === 'toHand' && dragId === offerId && newest) return 'carried';
  }
  return phase === 'toPedestal' ? 'none' : 'counter';
}

// ---------------------------------------------------------------- the charge (a played pack winding up on the pedestal)
//
// Owner 2026-11-29 on the first cut ("it gets all wiggly and vibrates and suddenly stops once its ready"): "have it slowly
// rise and wiggle and then pulse with a warping aura that goes out ... it should pulse and then settle". So: a slow RISE with
// a gentle sway (never a vibration), held at the top while the purchase is still in flight; then the PULSE (the pack swells
// once and the warp ring of the hero-select ripple goes out from it) and the SETTLE (it springs back down to rest, where the
// opener's sealed pack takes over).

/** The rise at its top, a share of the pack's height (up). */
export const CHARGE_LIFT = 0.06;
/** The sway's turn at the top of the rise (radians), and its drift sideways (a share of the height). */
export const CHARGE_SWAY = 0.045;
export const CHARGE_DRIFT = 0.01;
/** The sway's rate (radians per 60 Hz frame: about 1.4 swings a second). */
const SWAY_RATE = 0.15;
/** The rarity glow at the top of the rise (0..1), and what the charge adds to the stage's light there. */
export const CHARGE_GLOW = 0.7;
export const CHARGE_ENERGY = 0.3;
/** The pulse's swell (a share of the pack's size at its peak). */
export const PULSE_POP = 0.09;

/** Offsets on top of the parked pose (px, radians), its size factor, and the glow / stage energy to show. */
export interface ChargePose { dx: number; dy: number; rot: number; scale: number; glow: number; energy: number }

export const newChargePose = (): ChargePose => ({ dx: 0, dy: 0, rot: 0, scale: 1, glow: 0, energy: 0 });

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
/** The pulse's shape: 0 at the start, 1 at u = 1/9, then it dies away (the hero-select light's own pop). */
export const pulseAt = (u: number): number => (u <= 0 ? 0 : u * 9 * Math.exp(1 - u * 9));

/**
 * The RISE at progress `p` (0..1, eased; it holds at 1 while the purchase is in flight), clock `t` (60 Hz frames), pack
 * height `h` (px). Slow sines only: the sway is about 1.4 swings a second and grows from nothing as it rises.
 */
export function chargePoseInto(out: ChargePose, p: number, t: number, h: number): ChargePose {
  const q = clamp01(p), rise = q * q * (3 - 2 * q), a = Math.sqrt(rise);
  out.rot = CHARGE_SWAY * a * Math.sin(t * SWAY_RATE);
  out.dx = CHARGE_DRIFT * h * a * Math.sin(t * SWAY_RATE + 0.6);
  out.dy = -CHARGE_LIFT * h * rise + 0.008 * h * a * Math.sin(t * SWAY_RATE * 2 + 1.1);
  out.scale = 1;
  out.glow = CHARGE_GLOW * rise;
  out.energy = CHARGE_ENERGY * rise;
  return out;
}

/**
 * The PULSE and SETTLE at `u` (0..1 over `SHOP_PLAY_PULSE_MS`), from the top of the rise: the pack swells once (`pulseAt`),
 * the sway dies, and it springs back down to rest (a damped spring: it dips a touch below its rest and comes back). At
 * u >= 1 it is exactly at rest.
 */
export function pulsePoseInto(out: ChargePose, u: number, t: number, h: number): ChargePose {
  if (u >= 1) { out.dx = 0; out.dy = 0; out.rot = 0; out.scale = 1; out.glow = 0; out.energy = 0; return out; }
  const x = clamp01(u), spring = Math.exp(-x * 5) * Math.cos(x * 7), sway = Math.max(0, 1 - x * 2.5), pop = pulseAt(x);
  out.rot = CHARGE_SWAY * sway * Math.sin(t * SWAY_RATE);
  out.dx = CHARGE_DRIFT * h * sway * Math.sin(t * SWAY_RATE + 0.6);
  out.dy = -CHARGE_LIFT * h * spring;
  out.scale = 1 + PULSE_POP * pop;
  const fade = 1 - x * x * (3 - 2 * x);
  out.glow = clamp01(CHARGE_GLOW * fade + (1 - CHARGE_GLOW) * pop);
  out.energy = CHARGE_ENERGY * fade + 0.25 * pop;
  return out;
}

/** The warp ring's reach at the end of the pulse (stage heights), its strength, and how far the echo ring trails (0..1 of u). */
export const WARP_REACH = 1.15;
export const WARP_STRENGTH = 0.05;
export const WARP_ECHO = 0.16;
const WARP_ECHO_STRENGTH = 0.022;

export interface WarpRing { r: number; s: number; r2: number; s2: number }
export const newWarpRing = (): WarpRing => ({ r: -1, s: 0, r2: -1, s2: 0 });

/**
 * The warp aura of the pulse at `u` (0..1): the hero-select ripple's two rings (`heroRipple.ts`): a front that leaves the
 * pack fast and eases out, swelling then fading as it goes, and a softer echo `WARP_ECHO` behind it. Radii in stage heights
 * (-1: not out yet); strength 0 when it is not drawing.
 */
export function warpRingInto(out: WarpRing, u: number): WarpRing {
  const reach = (x: number): number => (x <= 0 ? -1 : WARP_REACH * x * (0.55 + 0.45 * x * (2 - x)));
  const swell = (x: number): number => (x > 0 && x < 1 ? Math.sin(Math.PI * x) ** 0.6 : 0);
  const x = clamp01(u), x2 = clamp01((u - WARP_ECHO) / (1 - WARP_ECHO));
  out.r = reach(x); out.s = WARP_STRENGTH * swell(x);
  out.r2 = u > WARP_ECHO ? reach(x2) : -1; out.s2 = WARP_ECHO_STRENGTH * swell(x2);
  return out;
}

/**
 * THE ROOM OUTLASTS THE CARDS (owner 2026-11-29: "have the card hover in the shop background and hold the transition until
 * the pulse. in the meantime have all the shop and counter cards fade out"; R-PROG-PACK-21). The room's alpha target while
 * a pack is played (`played`: on its way to the pedestal or parked there): it stays up while the pack charges and has not
 * pulsed (`pulseU < 0`), and fades from the pulse on. The shelf's and the counter's packs fade on `played` alone.
 */
export function roomFadeTo(played: boolean, chargeOn: boolean, pulseU: number): 0 | 1 {
  return played && !(chargeOn && pulseU < 0) ? 0 : 1;
}

// ---------------------------------------------------------------- a refused pack (R-PROG-PACK-48)

/** The refused glide home at `ms`: 0..1, quick off the mark and soft into its place, home at `glideMs`. */
export const refusedGlide = (ms: number, glideMs: number): number => {
  const u = Math.min(1, Math.max(0, ms / glideMs));
  return 1 - (1 - u) ** 3;
};
/** The full counter's answer: each stack in the way hops (canvas px) and glows, one a moment after the other. */
export const HOP_PX = 14;
export const HOP_MS = 300;
export const HOP_STEP_MS = 35;
/** How high a hopping stack is `ms` into its hop (0..1). */
export const hopAt = (ms: number): number => (ms <= 0 || ms >= HOP_MS ? 0 : Math.sin((ms / HOP_MS) * Math.PI));
/** How strongly it glows `ms` into it, over `glowMs` (0..1). */
export const hopGlowAt = (ms: number, glowMs: number): number => (ms <= 0 || ms >= glowMs ? 0 : Math.sin((ms / glowMs) * Math.PI));
