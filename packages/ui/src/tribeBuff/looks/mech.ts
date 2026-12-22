/** MECH, "Signal Out": Mike's locked concept (2026-12-20), ported line for line. Change nothing here without him. */
import { hot, punch, SET, type TribeArt } from '../tribeArt';
import {
  aura, bump, eIn, eOut, farOf, glow, halo, lerp, motes, type Node, PI, rim, rimSparks, RX, RY, seg, sideOf, soften, sst, TAU,
} from '../tribeKit';
import { type Pen } from '../tribeMesh';

export const mech: TribeArt = {
  set: SET.mech,
  draw(e, t, X) {
    const S = X.S, g0 = sst(0, 90, t) * (1 - sst(470, 650, t));
    e.on(S);
    halo(e, S, 1.5, 0.5, 0.62 * g0);
    aura(e, t, S, 0.4, 640, 0.95, 0.6);
    for (let z = 0; z < 2; z++) { // the giver's soft blurred pulse, twice
      const v = (t - z * 150) / 560;
      if (v <= 0 || v >= 1) continue;
      const f = sst(0, 0.12, v) * (1 - sst(0.25, 1, v)) * (z ? 0.6 : 1);
      halo(e, S, lerp(1.15, 2.15, eOut(v)), 0.55, 0.55 * f, 0.5); halo(e, S, lerp(1.05, 1.6, eOut(v)), 0.7, 0.35 * f, 0.4);
    }
    e.along(X);
    for (const d of [-1, 1]) {
      const L = sideOf(X, d), far = farOf(L) + 150;
      if (!L.length) continue;
      for (let k = 0; k < 2; k++) {
        const x = 60 + (t - k * 70) / 0.36;
        if (t < k * 70 || x > far) continue;
        const f = sst(60, 130, x) * (1 - sst(far * 0.7, far, x)) * (k ? 0.5 : 1);
        e.start();
        for (let q = 0; q <= 24; q++) { const v = (q / 24) * 2 - 1; e.pt(S.x + d * (x - 46 * v * v), S.y + v * RY * 1.25, (k ? 20 : 30) * (1 - v * v) ** 0.45 + 0.2, q / 24); }
        e.thread(0.65, 0.75 * f, 0.2 + k * 0.3);
        e.thread(0.95, 0.7 * f, 0.5, 0.22);
      }
    }
    e.on(S);
    if (!X.lite) motes(e, t, S, 12, 41, 60, 560, 1);
    for (const c of X.T) { e.on(c); snapOn(e, t, c, X.lite); }
  },
  ally(l, b) { hot(l, b, 0.36); },
  pose: { from: 0, to: 420, at: (b) => ({ s: punch(b, 0.07), y: 0 }) },
  src: { to: 300, at: (t) => 1 + 0.06 * bump(t, 0, 300) },
};
/** Four plates close in on a card, snap on, and throw out sparks and a blurred aura. */
function snapOn(e: Pen, t: number, c: Node, lite: boolean): void {
  const b = t - c.hit + 260;
  if (b < 0 || b > 980) return;
  const g = eIn(seg(b, 30, 260)), f = sst(0, 110, b) * (1 - sst(320, 560, b)), z = b - 260;
  const r = lerp(1.38, 1.07, g) + (z > 0 ? 0.05 * Math.exp(-z * 0.02) * Math.sin(z * 0.06) : 0);
  if (f > 0) for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + PI / 4 + (1 - g) * 0.35 * (c.i & 1 ? 1 : -1);
    for (const [dr, w, ht] of [[0, 17, 0.75], [0.07, 8, 1]] as const) {
      e.start();
      for (let m = 0; m <= 10; m++) { const v = m / 10, q = a + (v - 0.5) * 1.12, s = (r + dr) * c.k; e.pt(c.x + Math.cos(q) * RX * s, c.y + Math.sin(q) * RY * s, w * (m === 0 || m === 10 ? 0.35 : 1), v); }
      e.thread(ht, f, k * 0.2);
    }
    for (const s of [-1, 1]) {
      const q = a + s * 0.56, r0 = (r - 0.01) * c.k, r1 = (r + 0.085) * c.k;
      e.start(); e.pt(c.x + Math.cos(q) * RX * r0, c.y + Math.sin(q) * RY * r0, 8, 0.1); e.pt(c.x + Math.cos(q) * RX * r1, c.y + Math.sin(q) * RY * r1, 8, 0.9);
      e.thread(0.9, f, 0.3);
    }
  }
  if (z <= 0) return;
  rim(e, c, -PI, PI, 13, 1, Math.exp(-z * 0.014), 0.2, 1.05, true);
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU; glow(e, c.x + Math.cos(a) * RX * 1.1 * c.k, c.y + Math.sin(a) * RY * 1.1 * c.k, 26, 0.8, 0.9 * Math.exp(-z * 0.016), 0.8); }
  aura(e, z, c, 0.26, 520, 0.85, 0.55);
  if (!lite) { rimSparks(e, z, c, 26, 160 + c.i * 7, 0.62, 240, 0.52, 0.86, 0.95); motes(e, z, c, 16, 200 + c.i * 5, 72, 620, 1.05); }
  soften(e, z, c, 0);
}
