/**
 * RAD RACHEL'S LIGHTNING HORNS (R-RACHEL-HORNS-01, owner 2026-12-20, "Softer Rings"): what one trigger looks like. Two horns of
 * lightning curl up from behind her card, their tips whip over and strike both her neighbours, and the lightning jumps on from
 * minion to minion to both ends of the row, forked, white hot in the middle and purple at the edge, on the table round the cards.
 * Each minion it reaches flashes for a moment and two soft rings burst from it: a white hot centre fading into a faint purple haze.
 *
 * This file is the picture alone, as a pure function of `t` (ms at 1x, 0 = the moment her effect triggers; a play starts at
 * `-STORM.lead`): nothing here knows about the game, the screen or the clock. Units: a card's frame is 190 wide. Every path is
 * built once when the storm is made (`buildStorm`); a frame only samples it.
 */
import { type FireBuf, K, R } from '../felFire/fireMesh';
import { STORM } from './hornsTiming';

/** A card's frame width in this file's units. */
export const STORM_CARD_W = 190;
const RX = 90, RY = 108, TAU = Math.PI * 2, H0 = STORM.strike;

const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const sst = (a: number, b: number, x: number): number => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const bump = (t: number, a: number, b: number): number => Math.sin(Math.PI * seg(t, a, b));

export interface Pt { x: number; y: number }

// ───────────────────────────────────────────── paths ─────────────────────────────────────────────

/** A smooth line through points (Catmull-Rom), sampled by length. */
export interface Path { len: number; at: (u: number) => Pt; ang: (u: number) => number }
export function curve(P: readonly (readonly [number, number])[], n = 48): Path {
  const q: [number, number][] = [], m = P.length - 1;
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * m, k = Math.min(m - 1, Math.floor(u)), f = u - k;
    const a = P[Math.max(0, k - 1)]!, b = P[k]!, c = P[k + 1]!, d = P[Math.min(m, k + 2)]!;
    const pt = [0, 1].map((j) => 0.5 * (2 * b[j]! + (c[j]! - a[j]!) * f + (2 * a[j]! - 5 * b[j]! + 4 * c[j]! - d[j]!) * f * f + (3 * b[j]! - a[j]! - 3 * c[j]! + d[j]!) * f * f * f));
    q.push([pt[0]!, pt[1]!]);
  }
  const L = [0];
  for (let i = 1; i <= n; i++) L.push(L[i - 1]! + Math.hypot(q[i]![0] - q[i - 1]![0], q[i]![1] - q[i - 1]![1]));
  const len = L[n]!;
  const at = (u: number): Pt => {
    const s = clamp(u) * len;
    let i = 1;
    while (i < n && L[i]! < s) i++;
    const f = (s - L[i - 1]!) / (L[i]! - L[i - 1]! || 1);
    return { x: lerp(q[i - 1]![0], q[i]![0], f), y: lerp(q[i - 1]![1], q[i]![1], f) };
  };
  return { len, at, ang: (u) => { const a = at(u - 0.02), b = at(u + 0.02); return Math.atan2(b.y - a.y, b.x - a.x); } };
}

/** One jump of lightning along a path, sampled once: `n + 1` points and the direction at each. */
interface Bolt { P: Path; n: number; xs: Float32Array; ys: Float32Array; as: Float32Array; from: number; sd: number; w: number; amp: number; fork: boolean; grow: number }
function bolt(P: Path, from: number, sd: number, o: { w?: number; amp?: number; fork?: boolean; grow?: number } = {}): Bolt {
  const n = Math.min(39, Math.max(5, Math.round(P.len / 19))), xs = new Float32Array(n + 1), ys = new Float32Array(n + 1), as = new Float32Array(n + 1);
  for (let m = 0; m <= n; m++) { const p = P.at(m / n); xs[m] = p.x; ys[m] = p.y; as[m] = P.ang(m / n); }
  return { P, n, xs, ys, as, from, sd, w: o.w ?? 5.2, amp: o.amp ?? 13, fork: o.fork ?? true, grow: o.grow ?? 0 };
}

// ───────────────────────────────────────────── a storm ─────────────────────────────────────────────

/** One minion the lightning reaches: where it lies, and when it is struck (ms after the trigger). */
export interface Struck extends Pt { hit: number; i: number; self: boolean }
/** One Rachel whose horns rise. `f`: which way is "past her top edge" on screen (-1 on your side, 1 on the enemy's: turned over). */
export interface Horn extends Pt { f: number; horns: Path[]; strikes: Bolt[] }
export interface Storm {
  /** Her horns (none: a repeat, when the horns are still up from the trigger before). */ horns: Horn[];
  /** Every minion it reaches, in row order. */ row: Struck[];
  bolts: Bolt[]; /** The Rachels that fired. */ src: Pt[];
  /** A quieter repeat: one strand per jump, smaller rings. */ lite: boolean; end: number;
}

/**
 * Lay out a storm. `row`: the minions it reaches in their order along the row, each `far` places from the nearest Rachel that
 * fired (0 = a Rachel). `rachels`: where in `row` each Rachel that fired lies, and whether her horns rise. `f`: -1 on your side
 * (the horns curl up past her top edge), 1 on the enemy's.
 */
/**
 * How far past her top edge the horns reach, against the sketch. The game's two rows sit closer together than the sketch's, so
 * at the sketch's height the horn tips (their brightest moment) went under the other row's cards. Heights past 74 (inside her
 * card) are pressed to 72%: the tips stop just short of the row above, the curl keeps its shape.
 */
export const HORN_RISE = 0.72;
const up = (v: number): number => 74 + (v - 74) * HORN_RISE;

export function buildStorm(row: readonly (Pt & { far: number })[], rachels: readonly { i: number; horns: boolean }[], f: number, lite: boolean): Storm {
  const step = STORM.step, hitOf = (far: number): number => H0 + far * step;
  const struck: Struck[] = row.map((c, i) => ({ x: c.x, y: c.y, i, hit: hitOf(c.far), self: c.far === 0 }));
  const horns: Horn[] = [], bolts: Bolt[] = [];
  const horned = new Set(rachels.filter((r) => r.horns).map((r) => r.i));
  for (const r of rachels) {
    const S = struck[r.i];
    if (!S || !r.horns) continue;
    const h: Horn = { x: S.x, y: S.y, f, horns: [], strikes: [] };
    for (const s of [-1, 1]) {
      h.horns.push(curve([[S.x + s * 30, S.y + f * 74], [S.x + s * 84, S.y + f * up(112)], [S.x + s * 112, S.y + f * up(152)], [S.x + s * 92, S.y + f * up(196)]], 32));
      const c = struck[r.i + s];
      if (c) h.strikes.push(bolt(curve([[S.x + s * 92, S.y + f * up(196)], [lerp(S.x, c.x, 0.72), S.y + f * up(176)], [c.x - s * 16, c.y + f * up(96)]], 32), H0 - 8, s + 50, { w: 6, grow: 34 }));
    }
    horns.push(h);
  }
  // From minion to minion: each jumps from the neighbour nearer a Rachel, as that one is struck. One jump over the top edges (the
  // horns make it for their own neighbours), a smaller one along the bottom, and one straight across the gap between the rims.
  struck.forEach((c, i) => {
    if (c.self) return;
    const near = [struck[i - 1], struck[i + 1]].filter((p): p is Struck => p !== undefined && p.hit < c.hit).sort((a, b) => a.hit - b.hit)[0];
    if (!near) return;
    const p = near, s = Math.sign(c.x - p.x) || 1, h = p.hit;
    if (!lite && !(p.self && horned.has(p.i))) bolts.push(bolt(curve([[p.x + s * 34, p.y + f * up(88)], [(p.x + c.x) / 2, p.y + f * up(142)], [c.x - s * 34, c.y + f * up(88)]], 32), h, i * 3));
    if (!lite) bolts.push(bolt(curve([[p.x + s * 58, p.y - f * 72], [(p.x + c.x) / 2, p.y - f * 96], [c.x - s * 58, c.y - f * 72]], 32), h + 16, i * 3 + 9, { w: 3.6, amp: 9 }));
    bolts.push(bolt(curve([[p.x + s * 76, p.y], [c.x - s * 76, c.y]], 16), h + 8, i * 3 + 5, { w: lite ? 3.4 : 4, fork: false }));
  });
  const last = Math.max(H0, ...struck.map((c) => c.hit));
  return { horns, row: struck, bolts, src: rachels.map((r) => struck[r.i]!).filter(Boolean), lite, end: last + STORM.ring + 120 };
}

// ───────────────────────────────────────────── drawing ─────────────────────────────────────────────

const line = new Float32Array(4 * 40), wide = new Float32Array(4 * 40), fork = new Float32Array(16);
const put = (i: number, x: number, y: number, w: number, u: number): void => { const o = i * 4; line[o] = x; line[o + 1] = y; line[o + 2] = w; line[o + 3] = u; };
const glow = (e: FireBuf, x: number, y: number, r: number, heat: number, al: number, add = 0.6): void => e.q(K.GLOW, x, y, r, r, 0, heat, al, add);
const halo = (e: FireBuf, T: Pt, r: number, heat: number, al: number): void => e.q(K.GLOW, T.x, T.y, RX * r * 1.25, RY * r * 1.25, 0, heat, al, 0.6);
const edge = (T: Pt, a: number, r: number): Pt => ({ x: T.x + Math.cos(a) * RX * r, y: T.y + Math.sin(a) * RY * r });

/** One jump of lightning, `t` ms after the trigger. It re-forks every 34 ms, and side sparks leave it. */
function drawBolt(e: FireBuf, t: number, b: Bolt, lite: boolean): void {
  const q = t - b.from, ms = STORM.bolt;
  if (q < 0 || q > ms) return;
  const f1 = 1 - sst(0.45, 1, q / ms), n = b.n, g = b.grow ? eOut(clamp(q / b.grow)) : 1, strands = lite ? 1 : 3;
  for (let k = 0; k < strands; k++) {
    const fl = Math.floor(t / 34) * 3 + k * 7 + b.sd, a = k ? b.amp * 1.6 : b.amp;
    for (let m = 0; m <= n; m++) {
      let x: number, y: number, z: number;
      if (g < 1) { const p = b.P.at((m / n) * g); x = p.x; y = p.y; z = b.P.ang((m / n) * g); } else { x = b.xs[m]!; y = b.ys[m]!; z = b.as[m]!; }
      const r = m && m < n ? (R(m, fl) - 0.5) * 2 * a : 0;
      put(m, x - Math.sin(z) * r, y + Math.cos(z) * r, (k ? b.w * 0.5 : b.w) * (0.5 + 0.9 * R(m, fl)), m / n);
    }
    if (!k && !lite) {
      // the soft glow round the main strand, drawn first so the white core sits on it
      wide.set(line.subarray(0, (n + 1) * 4));
      for (let m = 0; m <= n; m++) wide[m * 4 + 2] = b.w * 3.8;
      e.ribbon(K.THREAD, wide, n + 1, 0.35, 0.5 * f1, 0.9, 0.3, 0.35, 0);
    }
    e.ribbon(K.THREAD, line, n + 1, k ? 0.8 : 1.15, (k ? 0.7 : 1) * f1, 0.3, k * 0.3, 0.01, 0);
    if (k || !b.fork || lite) continue;
    for (let m = 2; m < n - 1; m += 3) {
      const o = m * 4, x0 = line[o]!, y0 = line[o + 1]!, z = b.as[m]! + (R(m, fl) - 0.5) * 2.4, l = 20 + 28 * R(m, fl + 1);
      const x1 = x0 + Math.cos(z) * l, y1 = y0 + Math.sin(z) * l, dx = x1 - x0, dy = y1 - y0, ln = Math.hypot(dx, dy) || 1;
      for (let v = 0; v <= 3; v++) {
        const u = v / 3, j = v && v < 3 ? (R(v, fl + m) - 0.5) * 14 : 0;
        fork[v * 4] = x0 + dx * u - (dy / ln) * j; fork[v * 4 + 1] = y0 + dy * u + (dx / ln) * j; fork[v * 4 + 2] = 2.4 * (1 - v / 3.4); fork[v * 4 + 3] = u;
      }
      e.ribbon(K.THREAD, fork, 4, 0.9, 0.75 * f1, 0.3, 0, 0.01, 0);
    }
  }
}

/** A ring in the card's own shape, pushed out from under it (a fine line with streaked light behind). */
function pulse(e: FireBuf, b: number, T: Pt, far: number, ms: number, al: number, w: number, heat: number, add: number, trail: number): void {
  if (b < 0 || b > ms) return;
  const u = eOut(b / ms), r = lerp(0.9, far, u) * 1.11;
  e.q(K.SHOCK, T.x, T.y, RX * r, RY * r, 0, heat, al * (1 - sst(0.35, 1, b / ms)), add, 0.1, lerp(w * 1.5, w * 0.6, u), trail, b * 0.0002);
}
/** A SOFT ring (the approved "Softer Rings"): the same ring, lower and a little blurred. A faint wide purple haze, and inside it a
 *  white hot line, each drawn a touch wider and dimmer than the sharp version, as the concept's blur spreads them. */
function softRing(e: FireBuf, b: number, T: Pt, far: number, ms: number, al: number, w = 0.034): void {
  if (b < 0 || b > ms) return;
  const f = al * (1 - sst(0.18, 0.85, b / ms));
  pulse(e, b, T, far, ms, f * 0.42, w * 2.6, 0.52, 0.7, 0.22);
  pulse(e, b, T, far * 0.995, ms, f * 0.82, w * 1.35, 1.3, 0.45, 0.05);
}
/** Purple splinters off a card's rim, outward along the table. */
function rimSparks(e: FireBuf, b: number, T: Pt, n0: number, seed: number, far: number): void {
  if (b < 0) return;
  const n = Math.round(n0 * 0.75), life = 230;
  for (let z = 0; z < n; z++) {
    const p = (b - 40 * R(z, seed + 4)) / (life * 0.6 + life * 1.3 * R(z, seed + 1));
    if (p <= 0 || p >= 1) continue;
    const a = (((z + R(z, seed) * 1.6) / n) * 2 - 1) * Math.PI, g = 0.35 + 0.9 * R(z, seed + 2), P = edge(T, a, 1 + far * eOut(p) * g);
    e.q(K.SPARK, P.x, P.y, 52 * g * (1 - p) + 5, (1.6 + 2.4 * R(z, seed + 5)) * (1 - p * 0.5), Math.atan2(Math.sin(a) * RY, Math.cos(a) * RX), 1 - p * 0.45, sst(1, 0.5, p) * sst(0, 0.12, p), 0.25, z);
  }
}
/** A few specks that drift off the rim and go out. */
function motes(e: FireBuf, b: number, T: Pt, n: number, seed: number): void {
  if (b < 0) return;
  for (let z = 0; z < n; z++) {
    const p = (b - R(z, seed + 1) * 120) / (620 * (0.5 + 0.5 * R(z, seed)));
    if (p <= 0 || p >= 1) continue;
    const a = R(z, seed + 2) * TAU, P = edge(T, a, 0.95 + 0.1 * R(z, seed + 3)), r = 70 * eOut(p) * (0.4 + 0.8 * R(z, seed + 4)), s = (2 + 2.4 * R(z, seed + 5)) * (1 - p * 0.5);
    const x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r;
    e.q(K.GLOW, x, y, s * 3.4, s * 3.4, 0, 0.55, 0.5 * (1 - p), 1, z);
    e.q(K.GLOW, x, y, s * 1.5, s * 1.5, 0, 0.97 - p * 0.3, sst(1, 0.5, p), 0.5, z);
  }
}

/** The two horns of one Rachel, `t` ms after the trigger: they curl up from behind her card (-75 to 62), their tips whip over and
 *  strike her neighbours (82), and they are gone by 320. */
function drawHorns(e: FireBuf, t: number, h: Horn): void {
  const on = eOut(seg(t, -STORM.lead, 62));
  if (on <= 0 || t >= STORM.horns) return;
  const al = 1 - sst(120, 320, t), f = h.f;
  h.horns.forEach((P, k) => {
    const s = k ? 1 : -1, W = (v: number): number => 25 * Math.pow(1 - v * 0.97, 0.62);
    glow(e, h.x + s * 88, h.y + f * up(140), 78 * on, 0.4, 0.45 * al, 0.7);
    for (let i = 0; i <= 30; i++) { const v = i / 30, p = P.at(on * v); put(i, p.x, p.y, W(v) * 1.15, v); }
    e.ribbon(K.SILK, line, 31, 0.42, 0.95 * al, 0.35, s > 0 ? 0.2 : 0.5, 4, -t * 0.012);
    for (const z of [-1, 1]) {
      for (let m = 0; m <= 26; m++) {
        const v = m / 26, p = P.at(on * v), a = P.ang(on * v), w = W(v) * z + (R(m, Math.floor(t / 34) * 3 + z + s) - 0.5) * 5;
        put(m, p.x - Math.sin(a) * w, p.y + Math.cos(a) * w, 4.6 * (1 - v * 0.6), v);
      }
      e.ribbon(K.THREAD, line, 27, 1.1, al, 0.3, 0, 0.01, 0);
    }
    const p = P.at(on);
    glow(e, p.x, p.y, 15 + 9 * bump(t, 40, 130), 0.9, 0.8 * al, 0.5);
  });
  for (const b of h.strikes) drawBolt(e, t, b, false);
}

/** A struck minion, `b` ms after its hit: a soft light under it, two soft rings, sparks off the rim, a few specks. */
function landSoft(e: FireBuf, b: number, T: Struck, lite: boolean): void {
  if (b < 0 || b > 900) return;
  halo(e, T, 1.5, 0.6, (lite ? 0.35 : 0.55) * Math.exp(-b * 0.012));
  softRing(e, b, T, 1.32, STORM.ring, lite ? 0.42 : 0.62);
  if (!lite) softRing(e, b - 70, T, 1.15, 300, 0.3, 0.028);
  rimSparks(e, b, T, lite ? 6 : 12, 40 + T.i, 0.95);
  if (!lite) motes(e, b - 30, T, 3, 80 + T.i);
}

/** One storm, `t` ms after the trigger. Everything lies on the table: drawn under the cards. */
export function drawStorm(under: FireBuf, t: number, s: Storm): void {
  if (t < -STORM.lead || t >= s.end) return;
  for (const h of s.horns) drawHorns(under, t, h);
  // Rachel herself as the horns strike: a light under her, and one wide soft ring.
  const b = t - H0;
  if (b > 0) for (const S of s.src) { halo(under, S, 1.9, 0.5, (s.lite ? 0.45 : 0.75) * Math.exp(-b * 0.012)); softRing(under, b, S, 1.7, 240, 0.26, 0.03); }
  for (const bo of s.bolts) drawBolt(under, t, bo, s.lite);
  for (const c of s.row) landSoft(under, t - c.hit, c, s.lite);
}

// ───────────────────────────────────────────── the cards ─────────────────────────────────────────────

/** A card's pose: `s` its size, `flash` how lit (0 to 1), `tint` how white (4) or purple (1) that light is. */
export interface CardPose { s: number; flash: number; tint: number }
const punch = (b: number, a: number): number => (b < 0 ? 1 : 1 - a * Math.exp(-b * 0.0115) * Math.cos(b * 0.021));
const hot = (b: number, a: number): { flash: number; tint: number } => b < 0 ? { flash: 0, tint: 4 } : { flash: a * (b < 50 ? 0.95 : 0.95 * Math.exp(-(b - 50) * 0.017)), tint: lerp(4, 1.3, sst(35, 120, b)) };
/** A struck minion `b` ms after its hit: punched in, white hot for a moment, cooling through purple. */
export function struckPose(b: number): CardPose { const h = hot(b, 0.75); return { s: punch(b, 0.14), ...h }; }
/** Rachel herself, `t` ms after the trigger: her card swells very slightly as the horns grow, then takes her own hit. */
export function rachelPose(t: number): CardPose {
  const b = t - H0, h = hot(b, 0.75);
  return { s: (1 + 0.07 * bump(t, -80, 160)) * punch(b, 0.1), ...(b >= 0 ? h : { flash: 0.25 * bump(t, -80, 120), tint: 2.4 }) };
}
/** How long a struck card moves for, and Rachel's own card from the start of a play. */
export const STRUCK_MS = 400;
export const RACHEL_MS = STORM.lead + H0 + STRUCK_MS;
