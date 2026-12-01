import { getHitClatterConfig } from './hitClatterConfig';

/**
 * THE CLATTER: where a struck card is `t` ms (1x) after the blow. Pure, and exactly at rest at both ends, so dropping
 * it at any time only ever returns the card to its slot. px are for a card `h` px tall; angles are degrees.
 * rx > 0 tips the top edge away, ry > 0 the right edge (CSS `rotateX` / `rotateY`).
 *
 * It is a game piece knocked on a table: slammed flat and thrown back by the blow, then rocking edge to edge, each
 * rock smaller and QUICKER than the last (a coin coming to rest), lifting off the table between the slaps.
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

/** The ring: a 8 ms attack (the blow is instant), an exponential die-away, and the last 15% eased to an exact stop. */
function envelope(t: number, end: number, decay: number): number {
  return Math.min(1, t / 8) * Math.exp((-decay * t) / end) * Math.min(1, (end - t) / (end * 0.15));
}

/** The rock's phase (radians) on one axis: it speeds up as the card settles (`chirp`). */
function phase(t: number, end: number, freq: number, chirp: number, jitter: number): number {
  const u = t / end;
  return TAU * freq * (t / 1000) * (1 + (chirp * u * u) / 3) + 0.25 * jitter;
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
  const env = envelope(t, end, c.decay);
  const wave = (f: number, n: number): number => env * Math.sin(phase(t, end, f, c.chirp, vary(input.seed, n)));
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
  // THE KNOCK: thrown back along the blow at once, and home again with a small recoil past its slot.
  const gate = Math.min(1, t / 8) * Math.min(1, (end - t) / (end * 0.15));
  const knock = lerp(c.knockMin, c.knockMax, punch) * h * gate * Math.exp(-t / c.knockMs) * Math.cos((TAU * 3.2 * t) / 1000);
  out.x = dx * knock;
  out.y = dy * knock;
  // Slammed flat at the instant of the hit, then lifted off the table between slaps.
  // (the lift is the rock's own arc: highest mid-rock, zero at each slap)
  out.scale = 1 - c.squash * s * gate * Math.exp(-t / 30) + c.bounce * punch * Math.abs(wx);
  return out;
}

/**
 * THE SLAPS: the moments the card is flat on the table again (its main rock crosses zero), each quieter than the last.
 * `gain` is 0..1. A tap makes none; a hit makes at most `clackMax`.
 */
export function clatterSlaps(input: ClatterInput): { t: number; gain: number }[] {
  const c = getHitClatterConfig();
  const s = input.strength;
  const end = clatterLengthMs(s);
  const slaps: { t: number; gain: number }[] = [];
  if (s <= 0) return slaps;
  const jitter = vary(input.seed, 1);
  let prev = Math.sin(phase(20, end, c.freqX, c.chirp, jitter));
  for (let t = 22; t < end && slaps.length < c.clackMax; t += 2) {
    const cur = Math.sin(phase(t, end, c.freqX, c.chirp, jitter));
    if ((prev < 0) !== (cur < 0)) {
      const gain = envelope(t, end, c.decay) * s;
      if (gain < 0.12) break;
      slaps.push({ t, gain });
    }
    prev = cur;
  }
  return slaps;
}
