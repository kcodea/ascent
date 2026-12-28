/**
 * THE ECHO SKULL, the picture (R-FX-ECHO-SKULL-01, owner 2026-12-27: "lock in A for echo"). Pure functions of time (ms at 1x since the
 * skull's first frame), in card units: a minion's frame is `ECHO_CARD_W` wide.
 *
 * The skull bounces in as it always has. A dying card starts to dissolve almost at once, then what is left of it is drawn into the
 * skull, thin threads of mist going in with it, and the skull swells as
 * it takes the card. At the burst it flashes and comes apart, and a ring of smoke comes out of the skull itself and thins as it rolls
 * outward, with a few curling blades of mist and embers behind it.
 */
import { K, R, type FireBuf } from '../felFire/fireMesh';
import { smokeSheet } from '../felFire/smokeRing';
import { HAZE, RING, STRAND } from './echoFuel';
import { ECHO } from './echoTiming';

export const ECHO_CARD_W = 190;
/** The card's own oval. */
const RX = 90, RY = 108;
/** The skull stands this much above the middle of the card. */
const UP = 12;
/** One and a half times as big as the old one, so it reads over the card it takes in. */
const SIZE = 1.5;
const TAU = Math.PI * 2;
const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const step = (a: number, b: number, t: number): number => { const x = seg(t, a, b); return x * x * (3 - 2 * x); };
const easeIn = (x: number): number => x * x * x;
const easeOut = (x: number): number => 1 - (1 - x) ** 3;

/** What happens to the card under the skull. `pull`: it is dying and goes into the skull. `none`: there is no card (or it leaves some
 *  other way). `lives`: it stays, so nothing is drawn into the skull and the ring goes under it. */
export type EchoCard = 'pull' | 'none' | 'lives';
export interface Spot { x: number; y: number }

/** The skull's bounce: from a fifth of its size, past full size and back, then one small breath before it bursts. */
export function skullBounce(b: number): number {
  const k = clamp(b / ECHO.pop), e = k >= 1 ? 1 : 2 ** (-10 * k) * Math.sin((k - 0.075) * (TAU / 0.32)) + 1;
  return (0.2 + 0.8 * e) * (b > ECHO.pop ? 1 + Math.sin(seg(b, ECHO.pop, ECHO.burst) * Math.PI) * 0.03 : 1);
}

export interface SkullPose { s: number; up: number; alpha: number; /** Eaten away, 0 to 1. */ er: number; flash: number }
/** The skull at `b`; `p` is the pull's own clock (it can run faster than the skull's). Null once it is gone. */
export function skullPose(b: number, p: number): SkullPose | null {
  if (b <= 0) return null;
  const q = b - ECHO.burst;
  if (q >= ECHO.skullGone) return null;
  const taken = easeIn(seg(p, 280, ECHO.burst));
  if (q < 0) return { s: SIZE * skullBounce(b) * (1 + 0.16 * taken), up: UP * clamp(b / ECHO.pop), alpha: 1, er: 0, flash: 0.45 * taken };
  const k = q / ECHO.skullGone;
  return { s: SIZE * (1.16 + 0.5 * easeOut(k)), up: UP, alpha: 1 - step(90, ECHO.skullGone, q), er: 0.05 + 0.95 * k, flash: 0.55 * Math.exp(-0.022 * q) };
}

export interface CardPose { /** How far in it has gone, 0 to 1. */ in: number; /** Eaten away, 0 to 1 (the first holes show at about .2). */ er: number; flash: number }
/** The dying card: it comes apart from `ECHO.melt`, mostly from one side, and what is left goes into the skull from `ECHO.pull`. One
 *  motion: the holes travel in with it. `since` = when its picture was ready; a late one catches up instead of jumping. Null before it
 *  starts and once it is in. */
export function cardPose(p: number, since = 0): CardPose | null {
  if (p < ECHO.melt || p >= ECHO.gone) return null;
  const er = 0.24 * seg(p, ECHO.melt, 70) + 0.15 * seg(p, 60, 300) + 0.05 * seg(p, 300, 440), late = Math.max(0, since - ECHO.melt);
  return { in: Math.max(CARD_AT_REST, seg(p, ECHO.pull, ECHO.gone) ** 1.7), er: late > 0 ? Math.min(er, (p - since) * 0.0053) : er, flash: 0.35 * step(0, 110, p) * (1 - step(170, 360, p)) };
}
/** Not on its way in yet. Not 0: the shader tells the card from the skull by it. */
const CARD_AT_REST = 0.0001;
/** How much of its Attack and Health still shows. */
export const numbersAt = (p: number): number => 1 - step(ECHO.numbers, ECHO.numbersGone, p);

const POINTS = 23;
const wide = new Float32Array(POINTS * 4), thin = new Float32Array(POINTS * 4);
/** One soft curl of mist: a body of haze with one bright strand inside it. `at(v)` fills x, y and half width. */
function curl(e: FireBuf, n: number, at: (v: number) => [number, number, number], heat: number, alpha: number, seed: number, t: number): void {
  for (let j = 0; j < n; j++) {
    const v = j / (n - 1), [x, y, w] = at(v), o = j * 4;
    wide[o] = thin[o] = x; wide[o + 1] = thin[o + 1] = y; wide[o + 2] = w * 1.9; thin[o + 2] = w * 0.8; wide[o + 3] = thin[o + 3] = v;
  }
  e.ribbon(HAZE, wide, n, heat * 0.9, alpha * 0.6, 0.25, seed, 5, t * 0.0009);
  e.ribbon(STRAND, thin, n, heat + 0.08, alpha * 0.75, 0.25, seed, 0.35, 0);
}
const glow = (e: FireBuf, x: number, y: number, r: number, heat: number, alpha: number, add: number): void => e.q(K.GLOW, x, y, r, r, 0, heat, alpha, add);

/** The mist going in with the card. */
function threads(e: FireBuf, p: number, T: Spot, C: Spot): void {
  for (let z = 0; z < 16; z++) {
    const k = (p - 275 - 85 * R(z, 61)) / (88 + 30 * R(z, 62));
    if (k <= 0 || k >= 1) continue;
    const a = ((z + 0.7 * R(z, 63)) / 16) * TAU, cu = 0.5 + 0.4 * R(z, 64), head = easeIn(clamp(k * 1.15)), tail = easeIn(clamp(k * 1.15 - 0.22));
    curl(e, 13, (v) => {
      const u = lerp(tail, head, v), r = lerp(1, 0.18, u), g = a + cu * u;
      return [lerp(T.x, C.x, u) + Math.cos(g) * RX * r, lerp(T.y, C.y, u) + Math.sin(g) * RY * r, 7 * Math.sin(Math.PI * (0.05 + 0.9 * v))];
    }, 0.6, 0.8 * step(0, 0.15, k) * (1 - step(0.85, 1, k)), z * 0.31, p);
  }
}
/** The thin blades of mist that curl out of the burst. */
function blades(e: FireBuf, q: number, C: Spot, T: Spot): void {
  if (q < 0 || q > 520) return;
  const k = q / 520, head = easeOut(clamp(k * 1.25)), tail = easeOut(clamp((k - 0.3) / 0.95));
  for (let z = 0; z < 9; z++) {
    const a = ((z + 0.5 * R(z, 21)) / 9) * TAU, c = (z % 3 ? 1.3 : -1.3) * (0.6 + 0.7 * R(z, 22)), far = 1.25 * (0.75 + 0.45 * R(z, 23)), near = 0.12 + 0.35 * R(z, 28);
    curl(e, POINTS, (v) => {
      const u = lerp(tail * 0.9, head, v), g = a + c * u * u, r = lerp(near, far, u);
      return [lerp(C.x, T.x, u) + Math.cos(g) * RX * r, lerp(C.y, T.y, u) + Math.sin(g) * RY * r, 9 * Math.sin(Math.PI * (0.06 + 0.88 * v)) * (1 - 0.35 * k)];
    }, 0.62 - 0.2 * k, 0.9 * (1 - step(0.45, 1, k)), z * 0.31 + 21, q);
  }
}
function embers(e: FireBuf, q: number, C: Spot): void {
  for (let i = 0; i < 18; i++) {
    const k = q / (470 * (0.7 + 0.6 * R(i, 31)));
    if (k >= 1) continue;
    const a = ((i + R(i, 32)) / 18) * TAU, r = 150 * easeOut(k) * (0.35 + 0.9 * R(i, 33)), s = (2 + 3 * R(i, 34)) * (1 - k), x = C.x + Math.cos(a) * r, y = C.y + Math.sin(a) * r;
    glow(e, x, y, s * 3, 0.6, 0.5 * (1 - k), 1);
    glow(e, x, y, s * 1.2, 1, 1 - k * k, 0.5);
  }
}

/** How far out the ring's front is, 0 (the middle of the skull) to 1. */
export const ringFront = (q: number): number => lerp(0.1, 0.8, 1 - (1 - clamp(q / ECHO.ring)) ** 2.6);
/** The ring: it opens inside the skull, and its middle settles from the skull's to the card's as it rolls out. */
function ring(e: FireBuf, q: number, C: Spot, T: Spot, k: number): void {
  if (q < 0 || q >= ECHO.ring || k <= 0) return;
  const p = q / ECHO.ring, f = ringFront(q), alpha = k * step(0, 0.04, p) * (1 - step(0.3, 1, p)), x = lerp(C.x, T.x, p), y = lerp(C.y, T.y, p), w = RX * 1.95, h = RY * 1.95;
  smokeSheet(e, RING, x, y, w, h, 0.66 - 0.16 * p, alpha, 0.28, 0.21, f, lerp(0.13, 0.2, p), 0.85 * step(0.12, 1, p));
  smokeSheet(e, RING, x, y, w, h, 0.52, alpha * 0.55, 0.15, 0.68, f * 0.8, lerp(0.13, 0.26, p), 0.3 + 0.7 * p);
}

/** Everything but the skull and the card. `S`: the place the skull stands on; `T`: the middle of the card. */
export function drawEchoSkull(over: FireBuf, under: FireBuf, b: number, p: number, S: Spot, T: Spot, card: EchoCard): void {
  if (b <= 0 || b >= ECHO.end) return;
  const C = { x: S.x, y: S.y - UP }, q = b - ECHO.burst;
  if (q < 0) {
    const taken = easeIn(seg(p, 280, ECHO.burst));
    if (card === 'pull') threads(under, p, T, C);
    glow(over, C.x, C.y, 92 * SIZE * skullBounce(b) * (1 + 0.16 * taken), 0.5 + 0.2 * taken, (0.36 + 0.34 * taken) * clamp(b / 210), 0.8);
    return;
  }
  if (q < 200) glow(over, C.x, C.y, 80 + 80 * easeOut(q / 200), 0.75, 0.75 * (1 - q / 200), 0.8);
  // Over a minion that lives it starts on top (it comes out of the skull) and is under the card by the time it reaches the rim.
  const out = card === 'lives' ? step(0.42, 0.6, ringFront(q)) : 1;
  ring(over, q, C, T, 0.55 * (1 - out));
  ring(under, q, C, T, out);
  // Behind the cards once this one is gone: its neighbours close up over the spot while the mist still rolls.
  const air = card === 'lives' ? over : under;
  blades(air, q - 20, C, T);
  embers(air, q, C);
}
