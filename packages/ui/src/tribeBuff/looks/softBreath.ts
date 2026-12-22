/** DRAGON, "Soft Breath": Mike's spare (2026-12-21: "can we also wire in soft breath as another option to use"), ported line for line.
 *  Nothing plays it yet: `tribeTiming.ts` says how to give it to one Dragon or to all of them. */
import { hot, punch, SET, type TribeArt } from '../tribeArt';
import { bump, eIO, eOut, farOf, lerp, pearl, seg, sideOf, sst } from '../tribeKit';
import { K } from '../tribeMesh';

export const softBreath: TribeArt = {
  set: SET.dragon,
  draw(e, t, X) {
    const S = X.S;
    e.along(X);
    for (const d of [-1, 1]) { // a thin clear haze rolls low along the row, soft rainbow moving in it
      const L = sideOf(X, d), len = farOf(L) + 170, T = 170 + len * 0.24, u = eOut(seg(t, 0, T)), tl = eIO(seg(t, 190, T + 280)), f = (1 - sst(T + 10, T + 300, t)) * sst(0.04, 0.28, u - tl);
      if (!L.length || u - tl < 0.02 || f <= 0) continue;
      e.start();
      for (let q = 0; q <= 36; q++) {
        const v = q / 36, w = lerp(tl, u, v), x = 30 + len * w, m = sst(0, 0.24, v) * (1 - sst(0.62, 1, v));
        e.pt(S.x + d * x, S.y + 6 * Math.sin(x * 0.012 + t * 0.004), lerp(112, 150, w), v, m, m);
      }
      e.rib(K.BREATH, 1.7 * f, 1.9 * f, 0, 0.3 + d * 0.2, (len * (u - tl)) / 90, t * 0.0016);
    }
    for (const c of X.T) { e.on(c); pearl(e, t - c.hit, c, 1.4, 0.5); }
  },
  ally(l, b) { hot(l, b, 0.36); },
  pose: { from: 0, to: 420, at: (b) => ({ s: punch(b, 0.07), y: 0 }) },
  src: { to: 300, at: (t) => 1 + 0.06 * bump(t, 0, 300) },
};
