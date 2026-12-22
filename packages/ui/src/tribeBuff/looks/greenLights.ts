/** ARMADIYO, "Green Lights": Mike's pick (2026-12-21: "The armadillo effect looks great"), ported line for line. Change nothing here
 *  without him. Any Beast can play it (`tribeTiming.ts`): a living giver flares and stays, a fallen one's light leaves its last place. */
import { R } from '../../felFire/fireMesh';
import { hot, punch, SET, swellOnce, type TribeArt } from '../tribeArt';
import { arc, clamp, type Curve, eIn, eOut, glow, halo, lerp, motes, perRow, PI, pulse, rimSparks, seg, sst } from '../tribeKit';
import { K, type Pen } from '../tribeMesh';

const arcs = perRow((X) => X.T.map((c, i) => arc(X.S, c, (i & 1 ? -1 : 1) * (34 + 10 * Math.max(1, Math.round(c.gap / 175))))));
const N = 20, broad = new Float32Array((N + 1) * 4), WISPS = 8, WIDE = 17;
/** Wisps of energy tearing off a light at `u` along its path: each starts at its front, slides round its side and waves away behind it,
 *  wider and fainter the further back it is. */
function billow(e: Pen, C: Curve, u: number, t: number, i: number, long: number, al: number, count: number): void {
  const L = C.len, front = u * L;
  if (al <= 0.01 || front < 4) return;
  for (let j = 0; j < count; j++) {
    const s = j & 1 ? 1 : -1, ln = Math.min(long * (0.5 + 0.55 * R(j, i + 2)), front + WIDE), am = (9 + 17 * R(j, i + 5)) * Math.min(1, ln / 120), ph = j * 1.9 + i * 2.3, wd = (6 + 7 * R(j, i + 8)) * 1.45, out = 0.35 + 0.75 * R(j, i + 3);
    if (ln < 12) continue;
    e.start();
    for (let k = 0; k <= N; k++) {
      const v = k / N, q = 1 - v, x = front + WIDE * 0.95 - q * ln, U = clamp(x / L), p = C.at(U), g = C.ang(U), past = Math.max(0, x - L);
      const lat = s * WIDE * out * sst(0, 0.16, q) * (1 + 0.5 * q) + am * q ** 1.15 * Math.sin(q * 5.4 - t * 0.017 + ph), z = Math.sin(PI * clamp(0.02 + 0.97 * v) ** 1.5) ** 0.9, o = k * 4;
      broad[o] = p[0] - Math.sin(g) * lat + Math.cos(g) * past; broad[o + 1] = p[1] + Math.cos(g) * lat + Math.sin(g) * past; broad[o + 2] = wd * z; broad[o + 3] = sst(0, 0.45, v);
      e.pt(broad[o]!, broad[o + 1]!, wd * 2 * z * (1 + 0.7 * q) + 0.2, v, broad[o + 3]);
    }
    e.thread(0.6, 0.62 * al, R(j, i));
    e.start();
    for (let k = 0; k <= N; k++) { const o = k * 4; e.pt(broad[o]!, broad[o + 1]!, broad[o + 2]! * 0.62 + 0.2, k / N, broad[o + 3]); }
    e.rib(K.THREAD, 0.92, 0.72 * al, 0.5, R(j, i + 1), 0.35, 0);
  }
}
export const greenLights: TribeArt = {
  set: SET.beast,
  draw(e, t, X) {
    e.on(X.S); // the giver's flash, and the one ring of light it leaves
    halo(e, X.S, 1.7, 0.4, 0.7 * Math.exp(-t * 0.008));
    pulse(e, t, X.S, 1.7, 320, 0.9);
    rimSparks(e, t, X.S, 18, 7, 1, 230, 1, 1, 1);
    X.T.forEach((c, i) => {
      const b = t - c.hit;
      if (b < 0) return;
      e.on(c);
      halo(e, c, 1.55, 0.45, 0.75 * Math.exp(-b * 0.008) * (1 - sst(480, 600, b)));
      pulse(e, b, c, 1.3, 260, 0.7, { w: 0.03, trail: 0.1, heat: 0.85, from: 0.98 });
      if (X.lite) return;
      rimSparks(e, b, c, 12, 210 + i, 0.5, 220, 0.55, 1, 1);
      motes(e, b, c, 8, 200 + i, 58, 460, 1);
    });
  },
  over(e, t, X) {
    const C = arcs(X);
    X.T.forEach((c, i) => {
      const b = t - c.hit;
      if (b >= 0 && b < 240) { e.on(c); glow(e, c.x, c.y, lerp(30, 86, eOut(clamp(b / 130))), 0.9, 0.85 * Math.exp(-b * 0.02), 0.5); }
      const H = c.hit, P = C[i]!, s = seg(t, 10, H), u = s * 0.55 + eIn(s) * 0.45, f = 1 - sst(-10, 120, t - H);
      if (u <= 0.02 || f <= 0) return;
      e.between(X.S, c);
      billow(e, P, u, t * 1.5, i, Math.min(330, 120 + P.len * 0.5), f, X.lite ? 3 : WISPS);
      const p = P.at(u);
      glow(e, p[0], p[1], 58, 0.45, 0.7 * f, 0.7); glow(e, p[0], p[1], 25, 0.72, 0.95 * f, 0.6); glow(e, p[0], p[1], 12, 1, f, 0.2);
      for (let k = 0; k < 14 && !X.lite; k++) { // sparks thrown sideways off its front
        const uq = (k + 0.5) / 15, q = (t - 10 - (H - 10) * (uq * 0.55 + uq ** (1 / 2.2) * 0.45)) / (150 + 110 * R(k, i + 3));
        if (q <= 0 || q >= 1 || uq > u) continue;
        const m = P.at(uq), a = P.ang(uq) + PI + (k & 1 ? 1 : -1) * (0.5 + 0.7 * R(k, i + 4)), r = (14 + 52 * R(k, i + 5)) * eOut(q);
        e.q(K.SPARK, m[0] + Math.cos(a) * r, m[1] + Math.sin(a) * r, (20 + 16 * R(k, i + 6)) * (1 - q) + 3, 2.6 * (1 - q * 0.5), a, 0.95 - 0.4 * q, sst(1, 0.5, q), 0.3, k);
      }
    });
  },
  ally(l, b) { hot(l, b, 0.36); },
  pose: { from: 0, to: 420, at: (b) => ({ s: punch(b, 0.07), y: 0 }) },
  src: { to: 260, at: swellOnce },
};
