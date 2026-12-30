/** DRAGON, "Uncoil": Mike's locked concept (2026-12-21), ported line for line. Change nothing here without him. It must never open into
 *  points, stars or swirls. Dragons are white like pearl: soft pink, green, blue and red live only in the edges, and nothing is dark. */
import { hot, punch, SET, type TribeArt } from '../tribeArt';
import {
  bump, clamp, type Curve, curve, edge, eIn, eIO, enter, eOut, glow, halo, lane, laneSide, lerp, motes, type Node, perRow, PI, RX, RY, seg, SPREAD, spread, sst, TAU,
} from '../tribeKit';
import { K, type Pen, type Ripple, RIPPLE_WIDTH } from '../tribeMesh';

/** Where the thread stops and splits: 0..1 of its lane. */
const SPLIT = 0.9;
/** One Dragon's lane, and the three tendrils that curl in from its end to the card's middle. */
interface Way { C: Curve; tendrils: Curve[]; en: number; z: number }
const ways = perRow((X): Way[] => X.T.map((c, i) => {
  const sd = laneSide(X, i), C = lane(X.S, c, sd, 22), en = enter(c, sd), z = i & 1 ? -1 : 1, from = C.at(SPLIT), mid: [number, number] = [c.x, c.y];
  return { C, en, z, tendrils: [-1, 0, 1].map((k) => {
    const a = en + k * 1.25;
    return curve(k ? [from, edge(c, a, spread(1.3)), edge(c, a + 0.75 * k, 0.72), mid] : [from, edge(c, en + z * 0.55, 1.04), edge(c, en + z * 1.15, 0.62), mid], 40);
  }) };
}));
/** Part of a path, `a` to `b`: a clear body and its white line. `q`: how strong it is at `v` (0 its tail, 1 its head). */
function body(e: Pen, C: Curve, a: number, b: number, n: number, w: (v: number) => number, q: (v: number) => number, h: number, al: number, thin: number, heat: number, sd: number, line = 0.9): void {
  e.start();
  for (let i = 0; i <= n; i++) { const v = i / n, p = C.at(lerp(a, b, v)), f = q(v); e.pt(p[0], p[1], w(v), v, f, f); }
  e.rib(K.PEARL, h, al, 0, sd, 1, 0);
  e.even();
  e.thread(heat, line, sd, thin);
}
/** The blow rolling out through the card and past its rim: three rings, 62 ms apart, `b` ms after the hit. */
const rings: Ripple = { front: [0, 0, 0], high: [0, 0, 0], light: [0, 0, 0], drift: 0 };
export function ripples(b: number): Ripple | null {
  let on = false;
  for (let k = 0; k < 3; k++) {
    const v = (b - k * 62) / (330 + 40 * k);
    rings.high[k] = rings.light[k] = 0;
    if (v <= 0 || v >= 1) continue;
    on = true;
    const r = lerp(0.06, 1.62, eOut(v) * 0.55 + v * 0.45), out = sst(0.85, 1.15, r);
    const f = sst(0, 0.08, v) * (1 - sst(0.55, 1, v)) * [1, 0.62, 0.36][k]! * (k ? 1 - sst(0.8, 1.05, r) : 1);
    rings.front[k] = spread(r) * 0.91; rings.high[k] = [1.45, 0.95, 0.6][k]! * f * (1 - 0.62 * out); rings.light[k] = [0.7, 0.34, 0.17][k]! * f * (1 - 0.3 * out);
  }
  rings.drift = b * 0.003;
  return on ? rings : null;
}
/** An aura that warbles: one wide, soft closed band whose edge sways as it spreads. Nothing on it ever comes to a point. */
export function warble(e: Pen, b: number, c: Node, i: number, lite: boolean): void {
  if (b < 0 || b > 520) return;
  const v = b / 520, g = lerp(1.02, spread(1.5), eOut(v)), am = 0.03 * sst(0, 0.3, v), f = sst(0, 0.2, v) * (1 - sst(0.26, 0.95, v)), w = lerp(20, 44, v) * SPREAD, sd = 0.2 + i * 0.1;
  const ring = (dg: number, wide: number): void => {
    e.start();
    for (let q = 0; q <= 58; q++) {
      const a = (q / 52) * TAU + PI / 2, m = Math.min(1, q / 6, (58 - q) / 6);
      const p = edge(c, a, (g + dg) * (1 + am * (Math.sin(3 * a + b * 0.011 + i * 1.7) + 0.65 * Math.sin(5 * a - b * 0.015 + i) + 0.35 * Math.sin(2 * a + b * 0.007))));
      e.pt(p[0], p[1], wide * (1 + 0.16 * Math.sin(4 * a - b * 0.01 + i)), q / 52, m, m);
    }
  };
  glow(e, c.x, c.y, RX * g * 1.25, 0.55, 0.22 * f, 0.5);
  if (!lite) { ring(-0.07, w * 1.7); e.rib(K.HAZE, 0.62, 0.2 * f, 0.3, sd, 0, 0); }
  ring(0, w);
  e.rib(K.PEARL, 0.46 * f, 0.8 * f, 0, sd, 1, 0);
}
/** The landing on one card, `b` ms after it: a ripple, a few motes, coils round the rim, and what is left of them. */
function land(e: Pen, b: number, c: Node, lite: boolean, i = 0, en = PI / 2, z = 1): void {
  if (b < 0 || b > 690) return;
  e.on(c);
  const r = ripples(b);
  if (r) for (let k = 0; k < 3; k++) e.q(K.PEARL_RING, c.x, c.y, RX * 2.2 * c.k, RY * 2.2 * c.k, 0, r.high[k]!, r.light[k]!, 0, 0.13 + i * 0.21, r.front[k], RIPPLE_WIDTH[k], r.drift);
  halo(e, c, 1.5, 0.7, 0.4 * Math.exp(-b * 0.0085));
  if (!lite) motes(e, b - 60, c, 12, 90 + i * 5, 70, 600, 1);
  const q = b - 40; // the coils wind once round the rim, close to the card, and are gone before they can open up into points
  if (q > 0 && q < 270) {
    const gg = eOut(seg(q, 0, 270)), f = sst(0, 40, q) * (1 - sst(85, 255, q)), ln = lerp(0.7, 2.3, eOut(seg(q, 0, 150)));
    for (let k = 0; k < 4; k++) {
      const a0 = en + (k / 4) * TAU + z * gg * 1.9;
      e.start();
      for (let m = 0; m <= 20; m++) {
        const v = m / 20, p = edge(c, a0 - z * ln * (1 - v), lerp(1.03, 1.07 + 0.1 * gg, v)), w = Math.sin(PI * v) ** 0.7;
        e.pt(p[0], p[1], lerp(13, 23, v) * (0.3 + 0.7 * w), v, w, w);
      }
      e.rib(K.PEARL, 0.5 * f, 1.05 * f, 0, k * 0.17, 1, 0);
      if (lite) continue;
      e.even();
      e.thread(0.8, 0.6 * f, k * 0.17, 0.7);
    }
  }
  warble(e, b - 95, c, i, lite); // what is left of them
}
export const uncoil: TribeArt = {
  set: SET.dragon,
  bends: true,
  draw(e, t, X) {
    const W = ways(X);
    e.along(X);
    X.T.forEach((c, i) => { // the thread, solid white with clear light round it
      const { C } = W[i]!, u = eIO(seg(t, 0, c.hit - 105)) * SPLIT, tl = eIO(seg(t, 110, c.hit + 20)) * SPLIT;
      if (u - tl <= 0.02) return;
      body(e, C, tl, u, 30, (v) => 13 * Math.sin(PI * (0.05 + 0.9 * v)) + 0.5, (v) => sst(0, 0.25, v) * (1 - sst(0.86, 1, v)), 0.42, 1.5, 0.95, 0.85, i * 0.2);
      const p = C.at(u);
      glow(e, p[0], p[1], 30, 0.8, 0.7, 0.6);
    });
    X.T.forEach((c, i) => land(e, t - c.hit, c, X.lite, i, W[i]!.en, W[i]!.z));
  },
  land,
  over(e, t, X) { // three tendrils curl in over the card and strike its middle
    const W = ways(X);
    X.T.forEach((c, i) => {
      const b = t - c.hit, g = seg(b, -125, 0), tl = seg(b, -40, 70), hd = eIn(g) * 0.55 + g * 0.45, f = 1 - sst(0, 56, b);
      if (g <= 0 || b > 240) return;
      e.on(c);
      if (hd - tl > 0.02 && f > 0) W[i]!.tendrils.forEach((C, j) => body(e, C, tl, hd, 26, (v) => (j === 1 ? 17 : 13) * Math.sin(PI * (0.06 + 0.86 * v)), (v) => sst(0, 0.4, v) * (1 - sst(0.82, 1, v)) * f, 0.4, 1.7, 0.62, 0.95, j * 0.2 + i * 0.3, 0.9 * f));
      if (b >= 0) glow(e, c.x, c.y, lerp(30, 80, eOut(clamp(b / 120))), 0.95, Math.exp(-b * 0.018), 0.4); // over their ends: where they meet is one soft light, never a star
    });
  },
  ally(l, b) {
    hot(l, b, 0.34);
    if (b < 0) return;
    l.ripple = ripples(b);
  },
  pose: { from: 0, to: 420, at: (b) => ({ s: punch(b, 0.11), y: 0, lean: 0.06 * Math.sin(PI * clamp(b / 320)) }) },
  src: { to: 240, at: (t) => 1 + 0.05 * bump(t, 0, 240) },
};
