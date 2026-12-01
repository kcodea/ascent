import { getHitClatterConfig } from './hitClatterConfig';

/**
 * THE CLATTER: where a struck card is `t` ms (1x) after the blow. Pure, and exactly at rest at both ends, so dropping
 * it at any time only ever returns the card to its slot. px are for a card `h` px tall; angles are degrees.
 * rx > 0 tips the top edge away, ry > 0 the right edge (CSS `rotateX` / `rotateY`).
 *
 * It is a HEAVY game piece struck on a table, in three parts:
 *   1. the slam (0 to ~45 ms): smeared along the blow, squashed flat, thrown back;
 *   2. the recoil: it snaps home past its slot and pops off the table;
 *   3. the rattle: short, sharp rocks edge to edge, each smaller and QUICKER than the last (a coin coming to rest).
 */
export interface ClatterPose {
  x: number; y: number; rx: number; ry: number; rz: number;
  /** Uniform size: below 1 slammed flat, above 1 lifted off the table. */
  scale: number;
  /** The smear along the blow (1 = none): the card is this much longer along the push, and narrower across it. */
  stretch: number;
}

export interface ClatterInput {
  /** 0..1 (`hitStrength`, or a share of it for an aftershock). */
  strength: number;
  /** Unit push away from the source, in screen axes (+x right, +y down). */
  dir: { x: number; y: number };
  /** Where the blow landed on this card, -1..1 from its centre. (0,0) = dead centre. */
  lever: { x: number; y: number };
  seed: number;
}

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
export const REST_POSE: Readonly<ClatterPose> = { x: 0, y: 0, rx: 0, ry: 0, rz: 0, scale: 1, stretch: 1 };

export function clatterLengthMs(strength: number): number {
  const c = getHitClatterConfig();
  return lerp(c.ringMin, c.ringMax, strength);
}

/** A stable integer from the struck unit and its event, so a rewatch tumbles the same way. */
export function clatterSeed(uid: string, eventIndex: number): number {
  let h = 2166136261 ^ eventIndex;
  for (let i = 0; i < uid.length; i++) h = Math.imul(h ^ uid.charCodeAt(i), 16777619);
  return Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
}

/** -1..1 from the seed, independent per `n`. */
function vary(seed: number, n: number): number {
  let h = Math.imul(seed + Math.imul(n, 2654435761), 1597334677);
  h ^= h >>> 15;
  return ((Math.imul(h, 3812015801) >>> 0) / 4294967295) * 2 - 1;
}

/** In over the first 8 ms (the blow is instant) and out over the last 15%, so both ends are exactly at rest. */
const gateOf = (t: number, end: number): number => Math.min(1, t / 8) * Math.min(1, (end - t) / (end * 0.15));

/** The rock's phase (radians) on one axis: its rate climbs as the card settles (`chirp`: e^chirp times faster at the end). */
function phase(t: number, end: number, freq: number, chirp: number, jitter: number): number {
  const u = t / end;
  const sweep = chirp > 0.001 ? (Math.exp(chirp * u) - 1) / chirp : u;
  return TAU * freq * (end / 1000) * sweep + 0.25 * jitter;
}

/** A rock with SHARP contacts: it snaps through flat instead of gliding through it. */
const rock = (p: number): number => { const s = Math.sin(p); return Math.sign(s) * Math.abs(s) ** 0.6; };

export function clatterPose(t: number, h: number, input: ClatterInput, out: ClatterPose = { ...REST_POSE }): ClatterPose {
  const c = getHitClatterConfig();
  const s = input.strength;
  const end = clatterLengthMs(s);
  if (t <= 0 || t >= end || s <= 0) {
    out.x = 0; out.y = 0; out.rx = 0; out.ry = 0; out.rz = 0; out.scale = 1; out.stretch = 1;
    return out;
  }
  const gate = gateOf(t, end);
  const env = gate * Math.exp((-c.decay * t) / end);
  const wave = (f: number, n: number): number => env * rock(phase(t, end, f, c.chirp, vary(input.seed, n)));
  // Big hits move far harder than small ones: the motion follows strength to a power, the ring-out length does not.
  const punch = s ** c.curve;
  const tilt = lerp(c.tiltMin, c.tiltMax, punch);
  const spin = lerp(c.spinMin, c.spinMax, punch);
  const wx = wave(c.freqX, 1);
  const wy = wave(c.freqY, 2);
  const wz = wave(c.freqZ, 3);
  // The main tilt follows the blow; a smaller one across it makes the tumble, its side picked by the seed.
  const side = vary(input.seed, 4) < 0 ? -1 : 1;
  const { x: dx, y: dy } = input.dir;
  out.rx = tilt * (-dy + dx * 0.45 * side) * wx;
  out.ry = tilt * (dx + dy * 0.45 * side) * wy;
  // A blow off the centre twists the card about it (lever x push); a centred one still spins a little, either way.
  const torque = input.lever.x * dy - input.lever.y * dx;
  out.rz = spin * wz * (torque !== 0 ? torque : side);
  // THE KNOCK: thrown back along the blow at once, and snapped home with a hard recoil past its slot.
  const knock = lerp(c.knockMin, c.knockMax, punch) * h * gate * Math.exp(-t / c.knockMs) * Math.cos((TAU * 5 * t) / 1000);
  out.x = dx * knock;
  out.y = dy * knock;
  // THE SLAM: smeared along the blow for an instant, squashed flat, and only then popped off the table.
  out.stretch = 1 + c.smear * s * gate * Math.exp(-t / 14);
  const lift = Math.min(1, Math.max(0, (t - 45) / 40));
  out.scale = 1 - c.squash * s * gate * Math.exp(-t / 45) + c.bounce * punch * lift * Math.abs(wx);
  return out;
}

/**
 * THE SLAPS: the card landing flat on the table again, as a hard piece does: each gap shorter and each slap quieter
 * than the last. `gain` is 0..1 and has a floor, so a small hit's single slap is still heard. Capped at `max`.
 */
export function clatterSlaps(input: ClatterInput, max = Infinity): { t: number; gain: number }[] {
  const c = getHitClatterConfig();
  const s = input.strength;
  const end = clatterLengthMs(s);
  const slaps: { t: number; gain: number }[] = [];
  if (s <= 0) return slaps;
  const count = Math.min(c.clackMax, max);
  let t = Math.max(48, end * 0.11);
  let gap = end * 0.15 * (1 + 0.1 * vary(input.seed, 5));
  let gain = 0.35 + 0.65 * s;
  for (let i = 0; i < count && t < end * 0.85; i++) {
    slaps.push({ t: Math.round(t), gain });
    t += gap;
    gap *= 0.76;
    gain *= 0.62;
  }
  return slaps;
}
