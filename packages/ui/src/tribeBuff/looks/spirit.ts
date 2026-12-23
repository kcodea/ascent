/** SPIRIT, "Ribbon on Still Water": Mike's locked concept (2026-12-20), ported line for line. Change nothing here without him. */
import { R } from '../../felFire/fireMesh';
import { hot, punch, SET, swellOnce, type TribeArt } from '../tribeArt';
import {
  aura, bump, type Curve, curve, eIn, eOut, farOf, glow, halo, head, lerp, motes, type Node, PI, pulse, type Row, RY, seg, shock, sideOf,
  sst, swell,
} from '../tribeKit';
import { K } from '../tribeMesh';

interface Water { d: number; L: Node[]; C: Curve }
/** The one ribbon down each side: over one card and under the next. Built once, and again only when the row changes. */
function stillWater(X: Row): Water[] {
  return [-1, 1].flatMap((d) => {
    const L = sideOf(X, d);
    if (!L.length) return [];
    let z = X.ln * d;
    const S = X.S, P: [number, number][] = [[S.x + d * 30, S.y - z * 60]];
    for (const c of L) { P.push([c.x - d * 118, S.y], [c.x, S.y + z * (RY + 26)]); z = -z; }
    const q = L[L.length - 1]!;
    P.push([q.x + d * 125, S.y - z * 40], [q.x + d * 150, S.y + z * 40]);
    return [{ d, L, C: curve(P, 120) }];
  });
}
const waters = new WeakMap<Row, { key: number; W: Water[] }>();
export const spirit: TribeArt = {
  set: SET.spirit,
  draw(e, t, X) {
    const S = X.S;
    let kept = waters.get(X);
    if (!kept || kept.key !== X.key) { kept = { key: X.key, W: stillWater(X) }; waters.set(X, kept); }
    const W = kept.W;
    const bend = (c: Node, b: number, ms: number, amt: number, g1: number): void => { const v = b / ms; if (v > 0 && v < 1) swell(e, c, amt * sst(0, 0.12, v) * (1 - sst(0.4, 1, v)), lerp(0.98, g1, eOut(v)), 0.13, b * 0.003); };
    e.along(X);
    for (const { d, L } of W) { // the wide water, at the ribbon's own pace
      const far = farOf(L) + 130;
      for (let k = 0; k < 3; k++) {
        const r = 64 + (t - k * 95) / 0.42;
        if (t < k * 95 || r > far) continue;
        const f = sst(64, 120, r) * (1 - sst(far * 0.6, far, r)) * [0.8, 0.6, 0.4][k]!, sp = Math.min(1.4, Math.asin(Math.min(1, 158 / r)));
        e.start();
        for (let q = 0; q <= 26; q++) { const v = q / 26, a = (d > 0 ? 0 : PI) - sp + 2 * sp * v; e.pt(S.x + Math.cos(a) * r, S.y + Math.sin(a) * r, lerp(24, 40, seg(r, 64, far)), v, sst(0, 0.3, v) * sst(1, 0.7, v)); }
        e.rib(K.HAZE, 0.55, 0.5 * f, 0.4, 0.2 + k * 0.2, 0, 0);
      }
    }
    e.on(S);
    pulse(e, t, S, 1.35, 420, 0.5, { w: 0.024, trail: 0.05 });
    bend(S, t, 480, 0.4, 1.5);
    e.along(X);
    for (const { L, C } of W) {
      const T = 90 + (farOf(L) + 150) * 0.42, u = seg(t, 20, T), tl = eIn(seg(t, 170, T + 210)), f = 1 - sst(0.75, 1, tl);
      L.forEach((c, q) => { const x = ((q ? L[q - 1]!.x : S.x) + c.x) / 2; shock(e, t - (90 + Math.abs(x - S.x) * 0.42) - 10, x, S.y, 10, 74, 460, 0.7, 0.09, 0.1, 0.72, 1.2); });
      if (u - tl < 0.02) continue;
      const cut = (a: number, b: number, w: (v: number) => number): void => { e.start(); for (let i = 0; i <= 56; i++) { const v = i / 56, p = C.at(lerp(a, b, v)); e.pt(p[0], p[1], w(v), v); } };
      cut(tl, u, (v) => 44 * Math.sin(PI * (0.05 + 0.88 * v)));
      e.thread(0.42, 0.55 * f, 0.7);
      for (let q = 0; q < 26; q += X.lite ? 2 : 1) { // the small warm lights it leaves behind
        const uq = (q + 0.5 + 0.6 * R(q, 7)) / 27, b = t - 20 - uq * (T - 20), p = b / (380 + 260 * R(q, 8));
        if (p <= 0 || p >= 1) continue;
        const a = C.ang(uq) + (PI / 2) * (q & 1 ? 1 : -1), m = C.at(uq), r = (8 + 30 * R(q, 9)) * eOut(p), s = (2.2 + 2.2 * R(q, 10)) * (1 - p * 0.4), g = sst(0, 0.12, p) * sst(1, 0.45, p);
        const x = m[0] + Math.cos(a) * r, y = m[1] + Math.sin(a) * r + 5 * Math.sin(t * 0.008 + q);
        glow(e, x, y, s * 4, 0.5, 0.6 * g, 0.8); glow(e, x, y, s * 1.4, 0.97, g, 0.4);
      }
      cut(tl, u, (v) => 27 * Math.sin(PI * (0.08 + 0.86 * v)) * (1 + 0.22 * Math.sin(v * 12 - t * 0.01)));
      e.rib(K.SILK, 0.8, 0.95 * f, 0.4, 0.3, 6, t * 0.02);
      cut(lerp(tl, u, 0.25), u, (v) => 12 * v ** 0.6 * (v > 0.97 ? (1 - v) / 0.03 : 1));
      e.thread(0.97, f, 0.5);
      if (u < 1) { const p = C.at(u); head(e, p[0], p[1], 8, 0.8); }
    }
    for (const c of X.T) { // each ally answers with ripples of its own
      const b = t - c.hit;
      if (b < 0) continue;
      e.on(c);
      halo(e, c, 1.5, 0.46, 0.55 * Math.exp(-b * 0.006));
      aura(e, b, c, 0.3, 620, 0.42, 0.4);
      for (let k = 0; k < 3; k++) {
        pulse(e, b - k * 105, c, 1.44, 540, [0.5, 0.36, 0.24][k]!, { w: 0.04, trail: 0.1, heat: 0.56, ad: 0.2, from: 0.98, soft: true });
        pulse(e, b - k * 105, c, 1.44, 540, [0.46, 0.32, 0.2][k]!, { w: 0.016, trail: 0.04, heat: 0.72, ad: 0.25, from: 0.98 });
      }
      bend(c, b, 560, 0.62, 1.55);
      motes(e, b, c, X.lite ? 4 : 9, 80 + c.i, 66, 620, 1, 0.9);
    }
  },
  ally(l, b) { hot(l, b, 0.36); },
  pose: { from: -20, to: 420, at: (b) => ({ s: punch(b, 0.08), y: -4 * bump(b, -20, 360) }) },
  src: { to: 260, at: swellOnce },
};
