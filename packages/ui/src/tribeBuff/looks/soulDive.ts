/** UNDEAD, "Soul Dive": Mike's locked concept (2026-12-22: "lets do soul dive E", then "Can we have the wisp trail actually head into
 *  the center of the card itself and then have a plume of aura that erupts outward from there instead of the edge of the card?"),
 *  ported line for line. Change nothing here without him. Two pale souls leave the giver for each Undead and swell as they drift down
 *  the row (rising off the table toward you, never up the screen), barely circle its rim and dive into its middle. A plume of soul light
 *  erupts from there: a brief glow on the art, wisps bursting out past the rim all round, a halo, one soft ring, a few motes. */
import { R } from '../../felFire/fireMesh';
import { hot, punch, SET, swellOnce, type TribeArt } from '../tribeArt';
import { clamp, type Curve, edge, eIn, eIO, enter, eOut, glow, halo, head, lane, lerp, motes, type Node, perRow, PI, pulse, type Row, seg, spread, sst, TAU } from '../tribeKit';
import { K, type Pen } from '../tribeMesh';

/** Souls for each Undead; the second leaves `ST` ms after the first and dives `LAG` ms later. */
const N = 2, ST = 50, LAG = 40;
/** How far a soul weaves side to side, how far round the rim it goes before it dives (radians), its tail's width and length (ms), its head. */
const WOB = 15, TURN = 0.5, W = 22, LN = 180, HD = 9.5, HEAT = 0.84;
/** How much bigger a soul is mid-flight (+130%). */
const GROW = 1.3;
/** The plume's strength, and its wisps. */
const LAND = 1.2, WISPS = 11;
/** Points along a tail. */
const TAIL = 26;

/** Each Undead's two lanes, on either side of the row. */
const lanes = perRow((X) => X.T.map((c, i) => Array.from({ length: N }, (_, z): { P: Curve; sd: number } => {
  const sd = (i + z) & 1 ? -X.ln : X.ln;
  return { P: lane(X.S, c, sd, 18 + 10 * (z % 2)), sd };
})));
const at: [number, number, number] = [0, 0, 1];

/** The souls: down their lanes, a little way round the rim, then into the card's middle, where they are gone. Drawn over the cards. */
function souls(e: Pen, t: number, X: Row): void {
  const L = lanes(X);
  X.T.forEach((c, i) => {
    e.along(X);
    for (let z = 0; z < N; z++) {
      const { P, sd } = L[i]![z]!, t0 = z * ST, H2 = c.hit - 60 + z * LAG, dir = -sd * c.d, en = enter(c, sd);
      const where = (T: number): typeof at => {
        const u = eIO(seg(T, t0, H2 + 40)), p = P.at(u), a = P.ang(u), ow = WOB * Math.sin(u * 6 + z * 2 + i) * Math.sin(PI * u);
        const g = seg(T, H2 - 50, H2 + 270), mm = sst(H2 - 120, H2 + 10, T), qe = edge(c, en + dir * (1 - (1 - g) ** 1.7) * TURN, 1.12 - 0.1 * g);
        const ce = eIn(seg(T, H2 - 110, H2 + 55)), qx = lerp(qe[0], c.x, ce), qy = lerp(qe[1], c.y, ce);
        at[0] = lerp(p[0] - Math.sin(a) * ow, qx, mm); at[1] = lerp(p[1] + Math.cos(a) * ow, qy, mm); at[2] = 1 + GROW * Math.sin(PI * u) * (1 - mm);
        return at;
      };
      const f = sst(t0, t0 + 50, t) * (1 - sst(H2 + 35, H2 + 95, t));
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
  });
}

/** The plume, `b` ms after the souls reach the middle, under the card: wisps burst out past the rim all round, a halo widens, a ring
 *  rolls out from inside and motes leave it. Rings and wisps are pressed in like every look's (`spread`), so neighbours do not pile up. */
function plume(e: Pen, b: number, c: Node, i: number, lite: boolean): void {
  if (b < 0 || b > 820) return;
  e.on(c);
  halo(e, c, lerp(1.1, 1.6, eOut(clamp(b / 500))), 0.5, 0.7 * LAND * Math.exp(-b * 0.0055));
  const u = eOut(clamp(b / 430)), fa = 1 - sst(200, 560, b);
  if (fa > 0) for (let z = 0; z < WISPS; z++) {
    const an = (z / WISPS) * TAU + 0.4 * R(z, i + 7), cu = (z & 1 ? 1 : -1) * 0.35, L = lerp(0.05, 0.5, u) * (0.75 + 0.4 * R(z, i + 3));
    e.start();
    for (let j = 0; j <= 12; j++) {
      const w = j / 12, q = edge(c, an + cu * w * w, spread(0.35 + (0.65 + L) * w));
      e.pt(q[0], q[1], 34 * Math.sin(PI * (0.1 + 0.8 * w)) * (1 - 0.3 * w) * c.k, w);
    }
    e.rib(K.WISP, 0.56, 0.7 * LAND * fa, 0.2, z * 0.37 + i, 2.2, b * 0.0016);
  }
  pulse(e, b - 40, c, 1.55, 320, 0.4 * LAND, { w: 0.03, trail: 0.14, from: 0.6 });
  if (!lite) motes(e, b, c, 6, 80 + i, 58, 520, 0.85, 0.85 * LAND);
}

export const soulDive: TribeArt = {
  set: SET.undead,
  draw(e, t, X) { X.T.forEach((c, i) => plume(e, t - c.hit, c, i, X.lite)); },
  over(e, t, X) {
    souls(e, t, X);
    for (const c of X.T) { // a brief soft glow on the art, out of its middle
      const b = t - c.hit, v = clamp(b / 200);
      if (b < -20 || b >= 200) continue;
      e.on(c);
      glow(e, c.x, c.y, lerp(26, 78, eOut(v)) * c.k, 0.78, 0.5 * LAND * (1 - v) * sst(-20, 20, b), 0.6);
    }
  },
  ally(l, b) { hot(l, b, 0.36); },
  pose: { from: 0, to: 420, at: (b) => ({ s: punch(b, 0.07), y: 0 }) },
  src: { to: 260, at: swellOnce },
};
