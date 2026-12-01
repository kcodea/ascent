import { getHitClatterConfig } from './hitClatterConfig';

/**
 * THE CLATTER: where a struck card is `t` ms (1x) after the blow. Pure, and exactly at rest at both ends, so dropping
 * it at any time only ever returns the card to its slot. px are for a card `h` px tall; angles are degrees.
 * rx > 0 tips the top edge away, ry > 0 the right edge (CSS `rotateX` / `rotateY`).
 */
export interface ClatterPose { x: number; y: number; rx: number; ry: number; rz: number; scale: number }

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

export function clatterPose(
  t: number, h: number, input: ClatterInput, out: ClatterPose = { x: 0, y: 0, rx: 0, ry: 0, rz: 0, scale: 1 },
): ClatterPose {
  const c = getHitClatterConfig();
  const s = input.strength;
  const end = clatterLengthMs(s);
  if (t <= 0 || t >= end || s <= 0) {
    out.x = 0; out.y = 0; out.rx = 0; out.ry = 0; out.rz = 0; out.scale = 1;
    return out;
  }
  const sec = t / 1000;
  // A 12 ms attack (the blow is instant), an exponential ring, and the last 15% eased to an exact stop.
  const env = Math.min(1, t / 12) * Math.exp((-3.4 * t) / end) * Math.min(1, (end - t) / (end * 0.15));
  const wave = (f: number, n: number): number => env * Math.sin(TAU * f * sec + 0.25 * vary(input.seed, n));
  const tilt = lerp(c.tiltMin, c.tiltMax, s);
  const spin = lerp(c.spinMin, c.spinMax, s);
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
  // Thrown along the blow a touch, and lifted off the table between slaps.
  out.x = dx * h * 0.02 * s * wx;
  out.y = dy * h * 0.02 * s * wx;
  out.scale = 1 + c.bounce * s * Math.abs(wy);
  return out;
}
