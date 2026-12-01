import { getHitClatterConfig } from './hitClatterConfig';

/**
 * THE CLATTER: where a struck card is `t` ms (1x) after the blow. Pure, and exactly at rest at both ends, so dropping
 * it at any time only ever returns the card to its slot. px are for a card `h` px tall; angles are degrees.
 * rx > 0 tips the top edge away, ry > 0 the right edge (CSS `rotateX` / `rotateY`).
 *
 * It is a HEAVY game piece struck on a table. The blow throws it back and tips it up on its far edge; it comes down
 * flat (a LANDING), rocks up onto the other edge, lands again, and so on: each rock smaller and each landing sooner
 * than the last, the way a coin comes to rest. The landings are the whole clock: the motion is built from them and the
 * slap sounds play on them (`clatterLandings`), so what is heard is what is seen.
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

/** In over the first 8 ms (the blow is instant) and out over the last 12%, so both ends are exactly at rest. */
const gateOf = (t: number, end: number): number => Math.min(1, t / 8) * Math.min(1, (end - t) / (end * 0.12));

/** The shortest rock worth drawing (ms): past it the piece is at rest. */
const MIN_ROCK_MS = 26;

/**
 * THE LANDINGS: every moment the card comes down flat (ms, 1x), first to last. The first is the throw landing; each
 * gap after it is `rockQuicken` of the one before. Stops when the rocks are too quick to see or the ring-out is over.
 */
export function clatterLandings(input: ClatterInput): number[] {
  const c = getHitClatterConfig();
  const end = clatterLengthMs(input.strength);
  const out: number[] = [];
  if (input.strength <= 0) return out;
  let t = Math.max(56, end * c.rockFirst);
  let gap = end * c.rockGap * (1 + 0.08 * vary(input.seed, 5));
  while (t < end * 0.9 && out.length < 12) {
    out.push(t);
    if (gap < MIN_ROCK_MS) break;
    t += gap;
    gap *= c.rockQuicken;
  }
  return out;
}

/** `lands`: this input's `clatterLandings`, when the caller samples many times (so they are worked out once). */
export function clatterPose(t: number, h: number, input: ClatterInput, out: ClatterPose = { ...REST_POSE }, lands?: readonly number[]): ClatterPose {
  const c = getHitClatterConfig();
  const s = input.strength;
  const end = clatterLengthMs(s);
  if (t <= 0 || t >= end || s <= 0) {
    out.x = 0; out.y = 0; out.rx = 0; out.ry = 0; out.rz = 0; out.scale = 1; out.stretch = 1;
    return out;
  }
  const gate = gateOf(t, end);
  // Big hits move far harder than small ones: the motion follows strength to a power, the ring-out length does not.
  const punch = s ** c.curve;
  const tilt = lerp(c.tiltMin, c.tiltMax, punch);
  const spin = lerp(c.spinMin, c.spinMax, punch);

  // WHICH ROCK: `i` counts the rocks (0 = the throw), `u` is how far through it (0 and 1 are landings, flat).
  lands ??= clatterLandings(input);
  let i = 0;
  while (i < lands.length && t >= lands[i]!) i++;
  let arc = 0;   // 0 at a landing, 1 at the top of the rock
  let twist = 0; // one way then back, within the rock
  let amp = 0;
  let sign = 1;
  if (i < lands.length) {
    const from = i === 0 ? 0 : lands[i - 1]!;
    const u = (t - from) / (lands[i]! - from);
    // The throw peaks early (the blow is sudden) and hangs; the rocks after it are even arcs.
    arc = i === 0 ? Math.sin(Math.PI * u ** 0.6) : Math.sin(Math.PI * u);
    twist = Math.sin(TAU * u);
    amp = (i === 0 ? c.throwTilt : 1) * c.rockFade ** i;
    sign = i % 2 === 0 ? 1 : -1; // tipped away first, then back onto the near edge, and so on
  }
  const rockNow = gate * amp * arc;
  // The main tilt follows the blow; a smaller one across it makes the tumble, its side picked by the seed.
  const side = vary(input.seed, 4) < 0 ? -1 : 1;
  const { x: dx, y: dy } = input.dir;
  const cross = 0.45 * side * (0.6 + 0.4 * vary(input.seed, 2 + i));
  out.rx = tilt * sign * rockNow * (-dy + dx * cross);
  out.ry = tilt * sign * rockNow * (dx + dy * cross);
  // A blow off the centre twists the card about it (lever x push); a centred one still spins a little, either way.
  const torque = input.lever.x * dy - input.lever.y * dx;
  out.rz = spin * (torque !== 0 ? torque : side) * gate * amp * (i === 0 ? arc : twist * 0.8 * sign);
  // THE KNOCK: thrown back along the blow at once, held out for a beat, and home with a recoil past its slot.
  const knock = lerp(c.knockMin, c.knockMax, punch) * h * gate * Math.exp(-t / c.knockMs) * Math.cos((TAU * 3.2 * t) / 1000);
  // ...and each rock skitters it a little along the blow, back and forth, so the rattle moves the piece and not just tips it.
  const skitter = c.skitter * h * punch * sign * rockNow * (i === 0 ? 0 : 1);
  out.x = dx * (knock + skitter);
  out.y = dy * (knock + skitter);
  // The instant of the hit: smeared along the blow and pressed a little flat. After it the card only lifts off the
  // table at the top of each rock (a solid piece does not change size, so both are small).
  out.stretch = 1 + c.smear * s * gate * Math.exp(-t / 16);
  out.scale = 1 - c.squash * s * gate * Math.exp(-t / 40) + c.bounce * punch * rockNow;
  return out;
}

/**
 * THE SLAPS: the first `max` landings, as sounds: each quieter than the last. `gain` is 0..1 and has a floor, so a
 * small hit's single slap is still heard.
 */
export function clatterSlaps(input: ClatterInput, max = Infinity): { t: number; gain: number }[] {
  const c = getHitClatterConfig();
  let gain = 0.35 + 0.65 * input.strength;
  return clatterLandings(input).slice(0, Math.max(0, Math.min(c.clackMax, max))).map((t) => {
    const slap = { t: Math.round(t), gain };
    gain *= 0.62;
    return slap;
  });
}
