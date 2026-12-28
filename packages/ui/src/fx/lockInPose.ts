/**
 * LOCK IN, the medallion's motion as pure arithmetic (R-MILESTONE-LOCKIN-01, owner 2026-12-18: "C - lock in, own color").
 *
 * A stat medallion that reaches a milestone lifts off its minion, turns over once like a coin to the new, bare ring, the
 * new medallion's own parts fly in and lock on, and it slaps back down in its seat.
 *
 * Cards lie flat and we look straight down, so "up" is TOWARD the camera: a lifted medallion gets bigger and its shadow
 * slides away. Shared by the two halves that must agree to the pixel: the medallion itself (`milestoneCoin.ts`, DOM) and
 * the light it throws (`lockInDraw.ts`, Pixi). Units are px at the authored card size.
 */
import type { StatKind } from '../choreo/statMilestones';

/** The parts lock on and the new version is complete: the big hit. */
export const LOCK_MS = 290;
/** It lands back in its seat. The def's slap sound starts here. */
export const SLAP_MS = 420;
export const LOCK_IN_END_MS = 840;
/** The medallion turns edge-on here, and the face swaps from the old version to the new. */
const TURN_START = 25;
const TURN_END = 195;
/** When the new medallion's parts appear. */
export const PARTS_MS = 150;

/** The medallion ring's outer radius on the card, px: the same ring in every version. */
export const RING_R = 24;

const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const easeIn = (x: number): number => x * x * x;
const easeOut = (x: number): number => 1 - Math.pow(1 - x, 3);

/** The directions each medallion's parts leave the ring in (radians, 0 = right, down is positive): the blade and the hilt
 *  of a sword; a heart's two lobes and its point. One sword at 50 and 150, a crossed pair from 500 up. The swords lean 49 degrees. */
const LEAN = (41 * Math.PI) / 180;
const SWORD = [-LEAN, Math.PI - LEAN] as const;
const SWORDS = [-LEAN, LEAN - Math.PI, Math.PI - LEAN, LEAN] as const;
const HEART = [-2.45, -0.69, Math.PI / 2] as const;
export function partAngles(stat: StatKind, tier: number): readonly number[] {
  if (tier < 2) return []; // plain silver has no parts
  if (stat === 'attack') return tier >= 4 ? SWORDS : SWORD;
  return HEART;
}

export interface LockInLift {
  /** How much bigger a fully lifted medallion is. Smaller when a row lifts at once, so neighbours stay apart. */
  big: number;
  /** Both stats on several minions at once: each drifts in over its own minion instead of out toward its neighbour. */
  tight: boolean;
}
export function liftFor(minions: number, bothStats: boolean): LockInLift {
  if (minions <= 1) return { big: 0.7, tight: false };
  return { big: bothStats ? 0.12 : 0.32, tight: bothStats };
}

export interface LockInPose {
  /** Lift off the table, 0..1. */
  z: number;
  /** Size, with the lift in it. */
  s: number;
  /** Drift from its seat, px. */
  ox: number;
  oy: number;
  /** Turn about an axis lying in the table, kept within a quarter turn either way (the face swaps at edge-on). */
  th: number;
  ax: number;
  /** Twist in the table plane. */
  rot: number;
  /** Which version faces the camera. */
  face: 'old' | 'new';
  /** The new version shows only its ring until its parts lock on. */
  bare: boolean;
  /** How white hot the metal is, 0..1. */
  flash: number;
  /** Where the glint is across the metal, 0..1, or -1 for none. */
  glint: number;
}

const REST: LockInPose = { z: 0, s: 1, ox: 0, oy: 0, th: 0, ax: 0, rot: 0, face: 'old', bare: false, flash: 0, glint: -1 };

/** Where the medallion is `t` ms in. `dir`: -1 for Attack (the left corner), 1 for Health. */
export function lockInPose(t: number, dir: number, lift: LockInLift): LockInPose {
  if (t <= 0) return REST;
  const size = (z: number): number => 1 + z * lift.big;
  const b = t - SLAP_MS;
  if (b >= 0) {
    // Landed: one quick bounce at its own size (down a touch, just past, and still within 150 ms), rattling flat.
    return {
      ...REST, s: 1 - 0.16 * Math.exp(-b * 0.02) * Math.sin(b * 0.045), face: 'new', flash: 0.9 * Math.exp(-b * 0.02),
      th: b < 180 ? 0.36 * Math.exp(-b * 0.022) * Math.cos(b * 0.055) * (1 - seg(b, 120, 180)) : 0, ax: b * 0.028,
    };
  }
  const up = easeOut(seg(t, 20, 180)) * (1 - easeIn(seg(t, 368, SLAP_MS)));
  const press = t < 60 ? -0.1 * Math.sin((Math.PI * t) / 60) : 0; // a small dip before it leaves
  const z = up + press;
  const turn = Math.PI * (1 - Math.pow(1 - seg(t, TURN_START, TURN_END), 1.6));
  const over = turn > Math.PI / 2;
  const d = t - LOCK_MS;
  const locked = d >= 0;
  const own = locked ? 1 + 0.24 * Math.exp(-d * 0.015) * Math.cos(d * 0.034) : 1 - 0.07 * easeIn(seg(t, 200, LOCK_MS));
  return {
    z,
    s: own * size(z),
    ox: lift.tight ? -dir * 10 * clamp(z) : dir * 14.5 * up,
    oy: -6 * up,
    th: locked ? 0 : over ? turn - Math.PI : turn,
    ax: dir * -0.5,
    rot: locked ? dir * -0.16 * Math.exp(-d * 0.018) * Math.cos(d * 0.04) : 0,
    face: over ? 'new' : 'old',
    bare: over && !locked,
    flash: locked ? 0.45 * Math.exp(-d * 0.045) : 0,
    glint: locked ? seg(d, 0, 130) : -1,
  };
}

/** How far out part `i` still is at `t`: 1 = where it appears, 0 = locked onto the ring. */
export function partOut(t: number, i: number): number {
  return 1 - easeIn(seg(t, PARTS_MS + i * 14, LOCK_MS));
}

/** The card under it takes the slap: it dips and tips toward the corner that was hit. `b` = ms since the slap. */
export function thudAt(b: number, dir: number): { s: number; rot: number; y: number } {
  if (b < 0) return { s: 1, rot: 0, y: 0 };
  return {
    s: 1 - 0.055 * Math.exp(-b * 0.013) * Math.cos(b * 0.026),
    rot: dir * 0.034 * Math.exp(-b * 0.011) * Math.cos(b * 0.024),
    y: 3 * Math.exp(-b * 0.012),
  };
}
