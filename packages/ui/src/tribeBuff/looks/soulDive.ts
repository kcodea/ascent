/** UNDEAD, "Soul Dive": Mike's locked concept (2026-12-22: "lets do soul dive E"), ported line for line. Change nothing here without
 *  him. Two pale souls leave the giver for each Undead, swell as they drift down the row (rising off the table toward you, never up the
 *  screen), then dive in: part of the way round its rim and in under it. It glows, one soft ring rolls out, a few motes. All of it lies
 *  under the cards. */
import { hot, punch, SET, swellOnce, type TribeArt } from '../tribeArt';
import { type Curve, edge, eIO, enter, head, halo, lane, lerp, motes, type Node, perRow, PI, pulse, seg, sst } from '../tribeKit';
import type { Pen } from '../tribeMesh';

/** Souls for each Undead; the second leaves `ST` ms after the first and dives `LAG` ms later. */
const N = 2, ST = 50, LAG = 40;
/** How far a soul weaves side to side, how far round the rim it circles (radians), its tail's width and length (ms), its head. */
const WOB = 15, TURN = 2.4, W = 22, LN = 180, HD = 9.5, HEAT = 0.84;
/** How much bigger a soul is mid-flight (+130%). */
const GROW = 1.3;
/** The landing: its aura's strength, the ring (on), the motes. */
const LAND = 1.4, RING = true, MOTES = 4;
/** Points along a tail. */
const TAIL = 26;

/** Each Undead's two lanes, on either side of the row. */
const lanes = perRow((X) => X.T.map((c, i) => Array.from({ length: N }, (_, z): { P: Curve; sd: number } => {
  const sd = (i + z) & 1 ? -X.ln : X.ln;
  return { P: lane(X.S, c, sd, 18 + 10 * (z % 2)), sd };
})));
const at: [number, number, number] = [0, 0, 1];

/** The landing on one card, `b` ms after it: it glows, one soft ring rolls out, and a few motes leave it. */
function land(e: Pen, b: number, c: Node, lite: boolean, i = 0): void {
  if (b < 0 || b > 700) return;
  e.on(c);
  halo(e, c, 1.42, 0.45, 0.6 * LAND * Math.exp(-b * 0.007));
  if (RING) pulse(e, b, c, 1.26, 260, 0.42 * LAND, { w: 0.026, trail: 0.12, from: 0.88 });
  if (!lite) motes(e, b, c, MOTES, 80 + i, 42, 440, 0.8, 0.8 * LAND);
}

export const soulDive: TribeArt = {
  set: SET.undead,
  draw(e, t, X) {
    const L = lanes(X);
    X.T.forEach((c, i) => {
      const H = c.hit;
      e.along(X);
      for (let z = 0; z < N; z++) {
        const { P, sd } = L[i]![z]!, t0 = z * ST, H2 = H - 60 + z * LAG, dir = -sd * c.d, en = enter(c, sd);
        /** Where the soul is at `T`, and how big: down its lane, then (from `H2 - 120`) blended into the dive round the rim. */
        const where = (T: number): typeof at => {
          const u = eIO(seg(T, t0, H2 + 40)), p = P.at(u), a = P.ang(u), ow = WOB * Math.sin(u * 6 + z * 2 + i) * Math.sin(PI * u);
          const g = seg(T, H2 - 50, H2 + 270), mm = sst(H2 - 120, H2 + 10, T), q = edge(c, en + dir * (1 - (1 - g) ** 1.7) * TURN, 1.12 - 0.1 * g);
          at[0] = lerp(p[0] - Math.sin(a) * ow, q[0], mm); at[1] = lerp(p[1] + Math.cos(a) * ow, q[1], mm); at[2] = 1 + GROW * Math.sin(PI * u) * (1 - mm);
          return at;
        };
        const f = sst(t0, t0 + 50, t) * (1 - sst(H2 + 170, H2 + 300, t));
        if (f <= 0) continue;
        e.start();
        for (let q = 0; q <= TAIL; q++) {
          const v = q / TAIL, T = t - LN * (1 - v);
          if (T < t0) continue;
          const p = where(T), ww = 6 * Math.sin(v * 9 - t * 0.013) * (1 - v);
          e.pt(p[0] + ww * 0.4, p[1] + ww, W * p[2] * v ** 1.15 * (v > 0.93 ? (1 - v) / 0.07 : 1) + 0.3, v);
        }
        const A = f * (z % 2 ? 0.75 : 1);
        e.thread(HEAT, A, i * 0.2 + z * 0.3);
        const p = where(t - 6);
        head(e, p[0], p[1], HD * p[2], A);
      }
      land(e, t - H, c, X.lite, i);
    });
  },
  land,
  ally(l, b) { hot(l, b, 0.36); },
  pose: { from: 0, to: 420, at: (b) => ({ s: punch(b, 0.07), y: 0 }) },
  src: { to: 260, at: swellOnce },
};
