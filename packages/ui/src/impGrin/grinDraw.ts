/**
 * THE WICKED GRIN, the picture (R-IMP-GRIN-01). Owner 2026-12-17: *"We like the grin, go ahead and build that"*.
 *
 * Every Imp buff: an ember skims from the giver to each Imp, two burning eyes snap open on its card, a grin tears across,
 * it snickers, and the face sinks into the card as the stats go up.
 *
 * A pure function of time: the same `t` always fills the same pictures. THE TABLE RULE (owner + Mike, 2026-12-17): minions
 * lie flat and the camera looks straight down, so rings pulse out from the card's own rim and flames leave the face
 * outward. Nothing rises toward the top of the screen and nothing falls.
 *
 * Units: card units, a minion is 190 wide (`GRIN_CARD_W`); the layer is scaled to the real size on screen.
 */
import { type FireBuf, K, R, type StripPoint } from '../felFire/fireMesh';

const TAU = Math.PI * 2;
const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Smooth step; also works with `a > b` (it then falls instead of rising). */
const sst = (a: number, b: number, x: number): number => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const eIn = (x: number): number => x * x * x;
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

/** The beats, in ms at 1x: the ember lands, the face shows, it is gone and THE STATS GO UP (`hit`), everything is over. */
export const GRIN = { call: 150, face: 110, hit: 520, tail: 430 } as const;
/** A buff that comes while the face is still up joins it: how soon after it its ring may land, and how far behind the last one. */
const JOIN_MS = 210;
const APART_MS = 110;

/**
 * THE ONE ANSWER to "this Imp was buffed `since` ms after its grin started: what happens?" A face still up takes the new
 * buff in (one more ring, no second face); once it has sunk, a new grin starts. Both the picture and the numbers ask this,
 * so a fast chain (Impossible Todd) can never show one without the other. `last` is when the grin's latest buff lands;
 * both it and the answer are counted from the grin's start.
 */
export function grinStep(since: number | null, last: number = GRIN.hit): { fresh: boolean; land: number } {
  if (since === null || since >= GRIN.hit) return { fresh: true, land: GRIN.hit };
  return { fresh: false, land: Math.max(last + APART_MS, since + JOIN_MS) };
}

export const GRIN_CARD_W = 190;
/** The card's rim. */
const RX = 90;
const RY = 108;

export interface Pt { x: number; y: number }
/** One Imp with a grin on it: where, how big (1 = at rest), where its ember came from (null: no giver on the board), when
 *  its buffs land, and whether the face shows alone (no Imp there: the buff waits for the next ones). */
export interface Grinner extends Pt { k: number; from: Pt | null; lands: number[]; alone?: boolean }

/** The spine every strip is built in: reused, so a frame allocates nothing. */
const spine: StripPoint[] = Array.from({ length: 24 }, () => [0, 0, 0, 0, 0, 0, 0] as StripPoint);
function put(i: number, x: number, y: number, w: number, h: number, a: number, er: number, u: number): void {
  const p = spine[i]!;
  p[0] = x; p[1] = y; p[2] = w; p[3] = h; p[4] = a; p[5] = er; p[6] = u;
}

/** The Imp card's own motion: how far it rocks (radians) and its size. It snickers with the face, then takes the hit. */
export function grinPose(t: number): { rot: number; s: number } {
  const b = t - GRIN.hit;
  if (b >= 0) return { rot: 0, s: 1 - 0.12 * Math.exp(-b * 0.012) * Math.cos(b * 0.021) };
  const j = snicker(t), w = Math.sin((t - 270) * 0.037);
  return { rot: w * 0.05 * j, s: 1 + 0.045 * j * Math.abs(w) };
}
const snicker = (t: number): number => sst(270, 300, t) * (1 - sst(430, 470, t));

/** One lick of flame leaving x,y along angle `a`. */
function lick(e: FireBuf, x: number, y: number, a: number, len: number, heat: number, al: number, sd: number, er: number, ph: number): void {
  e.q(K.TONGUE, x + Math.cos(a) * len * 0.42, y + Math.sin(a) * len * 0.42, len * 0.45, len, a + Math.PI / 2, heat, al, 0.1, sd, er, 1, ph);
}
/** Sparks thrown out from a point, flat on the table: no gravity. */
function sparks(e: FireBuf, t: number, x: number, y: number, n: number, sd: number, sp: number, life: number, size = 1): void {
  if (t < 0 || t > life * 1.2) return;
  const dr = Math.exp(-t * 0.006), f = (1 - dr) / 6;
  for (let k = 0; k < n; k++) {
    const p = t / (life * (0.45 + 0.75 * R(k, sd)));
    if (p >= 1) continue;
    const a = (R(k, sd + 1) * 2 - 1) * Math.PI, s = sp * (0.25 + 0.95 * R(k, sd + 2)), z = size * (2.2 + 3.2 * R(k, sd + 3)) * (1 - p * 0.6);
    e.q(K.SPARK, x + Math.cos(a) * s * f, y + Math.sin(a) * s * f, z * 1.6 + s * dr * 0.022, z, a, 1 - p * 0.55, sst(1, 0.6, p), 0.75, k);
  }
}

/** The giver flares, once per giver. */
export function drawFlare(o: FireBuf, u: FireBuf, t: number, S: Pt): void {
  if (t > GRIN.call + 180) return;
  const f = sst(-20, 50, t) * (1 - sst(90, 260, t));
  u.q(K.GLOW, S.x, S.y, 190, 220, 0, 0.45, 0.75 * f, 0.8);
  sparks(o, t, S.x, S.y, 14, 90, 420, 320);
}

/** The ember, skimming straight across the table to one Imp. */
function ember(o: FireBuf, t: number, S: Pt, T: Pt, i: number): void {
  if (t <= 10 || t >= GRIN.call + 70) return;
  const hd = eIO(seg(t, 10, GRIN.call)), gone = sst(GRIN.call, GRIN.call + 70, t), tail = Math.max(0, hd - 0.42 * (1 - gone));
  if (hd - tail > 0.02) {
    for (let k = 0; k <= 12; k++) {
      const q = lerp(tail, hd, k / 12);
      put(k, lerp(S.x, T.x, q), lerp(S.y, T.y, q), (1 + (11 * k) / 12) * (1 + 0.5 * Math.sin(Math.PI * q)), 0.5 + (0.5 * k) / 12, sst(0, 0.4, k / 12) * (1 - gone), 0.1, k / 12);
    }
    o.strip(spine, 13, 0.3 + i * 0.13, 1.2, t * 0.004, 0.5);
  }
  if (hd >= 1) return;
  const x = lerp(S.x, T.x, hd), y = lerp(S.y, T.y, hd), z = 1 + 0.5 * Math.sin(Math.PI * hd);
  o.q(K.GLOW, x, y, 34 * z, 34 * z, 0, 0.6, 0.9, 0.8);
  o.q(K.GLOW, x, y, 13 * z, 13 * z, 0, 1, 1, 0.6);
}

const eye: ReadonlyArray<readonly [number, number, number]> = [[22, 0.55, 0.3], [12, 1.25, 0.1]];
const mouth: ReadonlyArray<readonly [number, number, number]> = [[26, 0.5, 0.3], [16, 1.2, 0.1]];
const MOUTH_N = 20;

/** The face: eyes, the grin tearing left to right, and the fire leaving both outward. */
function face(o: FireBuf, t: number, T: Pt, k: number, i: number, alone: boolean): void {
  if (t <= GRIN.face || t >= GRIN.hit + 10) return;
  const j = snicker(t), w = Math.sin((t - 270) * 0.037), sk = eIn(seg(t, 440, GRIN.hit)), ro = w * 0.05 * j;
  const s = k * lerp(1.06, 0.5, sk) * (1 + 0.07 * j * Math.abs(w)), co = Math.cos(ro), si = Math.sin(ro), al = 1 - sst(0.8, 1, sk);
  const px = (x: number, y: number): number => T.x + (x * co - (y - 8) * si) * s;
  const py = (x: number, y: number): number => T.y + (x * si + (y - 8) * co) * s;
  const open = sst(115, 165, t), tear = eIO(seg(t, 160, 275));
  // the card's picture goes dark behind it, so the fire is the only thing lit
  const dk = sst(90, 180, t) * (1 - sst(480, GRIN.hit, t));
  o.q(K.DARK, T.x, T.y, 150 * k, 172 * k, 0, 0, (alone ? 0.95 : 0.62) * dk, 0);
  if (alone) o.q(K.DARK, T.x, T.y, 120 * k, 120 * k, 0, 0, 0.8 * dk, 0);
  o.q(K.GLOW, T.x, T.y, 150 * s, 130 * s, 0, 0.4, 0.55 * open * al, 0.8);
  for (const sd of [-1, 1]) {
    for (const [wd, h, ad] of eye) {
      for (let q = 0; q <= 10; q++) {
        const u = q / 10, x = sd * lerp(14, 64, u), y = lerp(-12, -44, u) + Math.sin(u * Math.PI) * 9;
        put(q, px(x, y), py(x, y), wd * s * open * Math.sin(Math.PI * u ** 0.75) + 0.5, h, al, 0, u * 0.3);
      }
      o.strip(spine, 11, 0.3 + sd * 0.2, 1, t * 0.003, ad);
    }
  }
  for (const [wd, h, ad] of mouth) {
    let n = 0;
    for (let q = 0; q <= MOUTH_N; q++) {
      const u = q / MOUTH_N;
      if (u > tear) break;
      const v = u * 2 - 1, x = v * 74, y = 52 - 38 * v * v + (q % 3 === 1 ? 4 : q % 3 === 2 ? -3 : 0); // the teeth
      put(q, px(x, y), py(x, y), wd * s * (1 - v * v) ** 0.7 * (tear < 1 ? sst(tear + 0.001, tear - 0.14, u) : 1) + 0.4, h, al, 0, u * 0.8);
      n = q + 1;
    }
    o.strip(spine, n, 0.55, 1.2, t * 0.003, ad);
  }
  for (let z = 0; z < 22; z++) {
    const ofEye = z < 10, u = R(z, 3), gx = ofEye ? (z % 2 ? 1 : -1) * lerp(22, 62, u) : (u * 2 - 1) * 70;
    if (ofEye ? open < 0.9 : (gx / 74 + 1) / 2 > tear) continue;
    const gy = ofEye ? lerp(-18, -46, u) : 58 - 38 * (gx / 74) ** 2, life = 170 + 90 * R(z, 2), p = ((t + R(z, 1) * life) % life) / life, a = Math.atan2(gy, gx);
    lick(o, px(gx, gy) + Math.cos(a) * 8 * p, py(gx, gy) + Math.sin(a) * 8 * p, a, (22 + 22 * R(z, 4)) * s * sst(0, 0.25, p), 1 - 0.4 * p, al, z + i, 0.05 + 0.8 * p, t * 0.002 + z);
  }
  if (tear > 0 && tear < 1) {
    const v = tear * 2 - 1, x = px(v * 74, 52 - 38 * v * v), y = py(v * 74, 52 - 38 * v * v);
    o.q(K.GLOW, x, y, 34 * s, 34 * s, 0, 1, 1, 0.7);
    sparks(o, t % 60, x, y, 6, Math.floor(t / 60), 260, 160, 0.8);
  }
}

/** A ring in the card's own shape, under the cards, pushed out from its rim. */
function pulse(u: FireBuf, b: number, T: Pt, k: number, far: number, al: number, w: number, sd: number): void {
  if (b < 0 || b > 330) return;
  const q = eOut(b / 330), r = lerp(0.95, far, q) * k * 1.22;
  u.q(K.RING, T.x, T.y, RX * r, RY * r, 0, 0.66, al * (1 - sst(0.35, 1, q * 0.6 + (b / 330) * 0.4)), 0.5, sd, w, 0.3, b * 0.0005);
}

/** One buff landing: the stats go up. A flash on the card, rings under it, sparks off its whole rim. `first` is the face's
 *  own landing; a later one joined it and is only a ring and the badge rings. */
function land(o: FireBuf, u: FireBuf, b: number, T: Grinner, i: number, first: boolean): void {
  if (b < 0 || b > GRIN.tail) return;
  const k = T.k;
  pulse(u, b, T, k, 1.65, 0.95, 0.13, 5 + i);
  if (first) pulse(u, b - 85, T, k, 1.42, 0.6, 0.09, 8 + i);
  if (T.alone) return;
  o.q(K.GLOW, T.x, T.y, 180 * k, 205 * k, 0, 0.5, (first ? 0.5 : 0.3) * Math.exp(-b * 0.009), 0.85);
  if (first) o.q(K.GLOW, T.x, T.y, 128 * k, 150 * k, 0, 1, 0.62 * Math.exp(-b * 0.024), 0.5);
  const q = b / 230;
  if (q < 1) for (const sx of [-66, 66]) o.q(K.RING, T.x + sx * k, T.y + 82 * k, (30 + 26 * eOut(q)) * k, (30 + 26 * eOut(q)) * k, 0, 1, 1 - q, 0.4, i + sx, 0.14, 0.2, 0);
  if (!first) return;
  for (let z = 0; z < 20; z++) {
    const p = b / (240 + 180 * R(z, 41));
    if (p >= 1) continue;
    const a = (z / 20) * TAU + R(z, 40 + i) * 0.3, r = (1 + 0.75 * eOut(p) * (0.6 + 0.6 * R(z, 42))) * k;
    o.q(K.SPARK, T.x + Math.cos(a) * RX * r, T.y + Math.sin(a) * RY * r, (26 * (1 - p) + 5) * k, 3.2 * k * (1 - p * 0.5), a, 1 - p * 0.4, sst(1, 0.5, p), 0.7, z);
  }
  for (let z = 0; z < 8; z++) {
    const p = (b - 30 - R(z, 61 + i) * 90) / (340 * (0.5 + 0.5 * R(z, 60 + i)));
    if (p <= 0 || p >= 1) continue;
    const a = R(z, 62 + i) * TAU, r = 70 * k * eOut(p) * (0.4 + 0.8 * R(z, 64 + i)), m = (2 + 2.4 * R(z, 65 + i)) * (1 - p * 0.5);
    const x = T.x + Math.cos(a) * (RX * k * 0.8 + r), y = T.y + Math.sin(a) * (RY * k * 0.8 + r);
    o.q(K.GLOW, x, y, m * 3.4, m * 3.4, 0, 0.55, 0.5 * (1 - p), 1, z);
    o.q(K.GLOW, x, y, m * 1.5, m * 1.5, 0, 0.97 - p * 0.3, sst(1, 0.5, p), 0.5, z);
  }
}

/** Everything on one Imp at `t`. */
export function drawGrin(o: FireBuf, u: FireBuf, t: number, T: Grinner, i: number): void {
  face(o, t, T, T.k, i, T.alone === true);
  if (T.from) ember(o, t, T.from, T, i);
  for (let n = 0; n < T.lands.length; n++) land(o, u, t - T.lands[n]!, T, i, n === 0);
}
/** When the last picture on this Imp is gone. */
export const grinEnd = (T: Grinner): number => T.lands[T.lands.length - 1]! + GRIN.tail;
