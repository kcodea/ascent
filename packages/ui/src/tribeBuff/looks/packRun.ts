/** BEAST, "Pack Run": Mike's locked concept (2026-12-21: "lock in pack run with the "before" sound effect"), ported line for line. Change
 *  nothing here without him: no paws, no sharp ring. */
import { R } from '../../felFire/fireMesh';
import { hot, punch, SET, swellOnce, type TribeArt } from '../tribeArt';
import { aura, eIO, enter, eOut, lane, laneSide, lerp, motes, perRow, PI, pulse, rim, rimSparks, seg, soften, sst } from '../tribeKit';

const lanes = perRow((X) => X.T.map((c, i) => lane(X.S, c, laneSide(X, i), 20)));
export const packRun: TribeArt = {
  set: SET.beast,
  draw(e, t, X) {
    const C = lanes(X);
    e.on(X.S);
    pulse(e, t, X.S, 1.3, 260, 0.5, { w: 0.035 });
    e.along(X);
    X.T.forEach((c, i) => { // thin streaks out beside the row, weaving past each other
      const P = C[i]!, f = 1 - sst(c.hit - 20, c.hit + 80, t);
      for (let k = 0; k < 4 && f > 0; k++) {
        const u = eIO(seg(t, 18 * k + 10 * R(k, i), c.hit - 34 + 16 * k)), a = Math.max(0, u - lerp(0.2, 0.55, Math.sin(PI * u)));
        if (u - a <= 0.01) continue;
        e.start();
        for (let q = 0; q <= 20; q++) {
          const v = q / 20, w = lerp(a, u, v), p = P.at(w), g = P.ang(w), o = ((k - 1.5) * 7 + 9 * Math.sin(w * P.len * 0.024 + k * 1.9)) * Math.sin(PI * w);
          e.pt(p[0] - Math.sin(g) * o, p[1] + Math.cos(g) * o, (k === 1 ? 15 : 11) * v ** 0.7 * (v > 0.94 ? (1 - v) / 0.06 : 1) + 0.3, v);
        }
        e.thread(0.78, 0.95 * f, k * 0.23 + i * 0.1);
      }
    });
    X.T.forEach((c, i) => { // they race half way round it and sink in
      const b = t - c.hit, n = b + 30, en = enter(c, laneSide(X, i)), g = eOut(seg(n, 0, 230)), tl = eIO(seg(n, 90, 330));
      e.on(c);
      if (n > 0) for (const z of [-1, 1]) rim(e, c, en + z * PI * tl * 0.95, en + z * PI * g * 0.98, 9, 0.8, 1 - sst(240, 360, n), i * 0.2, 1.09);
      soften(e, b, c, 0);
      aura(e, b, c, 0.24, 450, 1, 0.5);
      if (X.lite) return;
      rimSparks(e, b, c, 20, 140 + i * 7, 0.52, 200, 0.42, 0.72, 0.85);
      motes(e, b, c, 14, 180 + i * 5, 62, 560, 1.05);
    });
  },
  ally(l, b) { hot(l, b, 0.36); },
  pose: { from: 0, to: 420, at: (b) => ({ s: punch(b, 0.07), y: 0 }) },
  src: { to: 260, at: swellOnce },
};
