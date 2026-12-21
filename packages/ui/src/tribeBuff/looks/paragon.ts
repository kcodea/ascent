/** PARAGON, "Aurora Braid": Mike's locked concept (2026-12-20), ported line for line. Change nothing here without him. */
import { hot, punch, SET, swellOnce, type TribeArt } from '../tribeArt';
import {
  bump, clamp, eIO, eOut, halo, lerp, motes, type Node, PI, rimSparks, RX, RY, SPREAD, seg, sideOf, spread, sst, swell, TAU,
} from '../tribeKit';
import { K, type Pen } from '../tribeMesh';

const FILL = [SET.celestial, SET.spirit, SET.mech];
/** The wave's colour is the ally's own tribe's: only the thin line on it is near white (Mike 2026-12-21: "its hard to see the colors
 *  coming through"). `v`: how far through it is. */
const waveHeat = (v: number): number => lerp(0.58, 0.4, v);
/** How far the wave from an ally's middle has rolled (card radii), `b` ms after it is struck. */
const waveAt = (b: number): number => { const v = b / 430; return spread(lerp(0.06, 1.52, eOut(clamp(v)) * 0.55 + v * 0.45)); };
export const paragon: TribeArt = {
  set: SET.neutral,
  draw(e, t, X) {
    const S = X.S;
    e.set = SET.dragon;
    e.on(S);
    halo(e, S, 1.5, 0.4, 0.4 * bump(t, 0, 360));
    e.along(X);
    for (const d of [-1, 1]) {
      const L = sideOf(X, d);
      if (!L.length) continue;
      const last = L[L.length - 1]!, far = last.gap + 30, y = S.y + X.ln * (RY + 14), sheets = [...L.map((c) => c.set), ...FILL.filter((p) => !L.some((c) => c.set === p))].slice(0, Math.max(4, L.length));
      sheets.forEach((set, k) => {
        const own = L[k], end = own ? own.gap - 10 : far, HH = own ? own.hit : last.hit - 40, hd = Math.min(40 + (t - 10) / 0.34, end), tl = lerp(30, end, eIO(seg(t, HH - 190, HH + 190))), f = (1 - sst(HH + 20, HH + 190, t)) * sst(0, 60, t);
        if (hd - tl < 14 || f <= 0) return;
        const up = own ? sst(own.hit - 110, own.hit + 60, t) : 0;
        e.start();
        for (let q = 0; q <= 32; q++) {
          const v = q / 32, x = lerp(tl, hd, v), r = 17 * sst(40, 150, x), ph = x * 0.019 + (k / sheets.length) * TAU;
          e.pt(S.x + d * x, lerp(S.y + X.ln * 50, y, sst(30, 130, x)) + r * Math.sin(ph) - X.ln * up * v ** 3 * 60, (24 + 6 * Math.cos(ph)) * Math.sin(PI * (0.03 + 0.9 * v)) ** 0.6, v);
        }
        e.set = set;
        e.rib(K.HAZE, 0.42, 0.26 * f, 0.3, k * 0.21, (hd - tl) / 70, t * 0.0006, 1.9, 0.2);
        e.rib(K.SILK, 0.46, f * (own ? 0.8 : 0.55), 0.25, k * 0.13, 4, t * 0.016);
      });
    }
    for (const c of X.T) { e.set = c.set; e.on(c); curtain(e, t, c); struck(e, t - c.hit, c, X.lite); }
  },
  ally(l, b) {
    hot(l, b, 0.3);
    if (b < 0 || b > 560) return;
    const v = b / 430; // the hit: a flash at the middle of the card, then one wave that rolls out over it and carries on past its edge
    l.near = lerp(20, 78, eOut(clamp(b / 130))); l.nearA = 0.95 * Math.exp(-b * 0.021);
    l.wide = lerp(40, 120, eOut(clamp(b / 160))); l.wideA = 0.5 * Math.exp(-b * 0.013);
    if (v >= 1) return;
    l.wave = waveAt(b); l.waveW = lerp(10, 24, v); l.waveHeat = waveHeat(v); l.waveA = 0.7 * sst(0, 0.08, v) * (1 - sst(0.5, 1, v)); l.line = lerp(5, 2.5, v);
  },
  pose: { from: 0, to: 420, at: (b) => ({ s: punch(b, 0.12), y: 0 }) },
  src: { to: 260, at: swellOnce },
};
/** A curtain of northern light that opens behind one ally, out of its own card, in its own colour. */
function curtain(e: Pen, t: number, c: Node): void {
  const b = t - c.hit + 40;
  if (b < 0 || b > 620) return;
  const g = eOut(seg(b, 0, 260)), f = sst(0, 130, b) * (1 - sst(273, 620, b)) * 0.6;
  for (let z = 0; z < 3; z++) {
    const y = c.y + (z - 1) * lerp(40, 86, g) * c.k, w = 290 * c.k * lerp(0.45, 1, g) * (z === 1 ? 1 : 0.74), am = (w / 300) ** 2;
    e.start();
    for (let q = 0; q <= 22; q++) {
      const v = z & 1 ? 1 - q / 22 : q / 22;
      e.pt(c.x + (v - 0.5) * w, y + 17 * am * Math.sin(v * 5 + t * 0.006 + z * 2 + c.i) + 5 * am * Math.sin(v * 9 - t * 0.008), lerp(26, 56, Math.sin(PI * v)) * lerp(0.7, 1, g), q / 22, sst(0, 0.2, v) * sst(1, 0.8, v));
    }
    e.rib(K.SILK, 0.55, 1.15 * f, 0.25, z * 0.3 + c.i * 0.17, 4, t * 0.018);
  }
  halo(e, c, 1.6, 0.5, 0.75 * f);
}
/** The wave past the card's edge (over the card it is `CardLight`'s), and the sparks that leave with it. */
function struck(e: Pen, b: number, c: Node, lite: boolean): void {
  if (b < 0 || b > 640) return;
  const v = b / 430;
  if (v < 1) {
    const r = waveAt(b), f = sst(0, 0.08, v) * (1 - sst(0.5, 1, v));
    if (r > 0.8) {
      e.start();
      for (let q = 0; q <= 40; q++) { const a = (q / 40) * TAU + PI / 2; e.pt(c.x + Math.cos(a) * RX * r * c.k, c.y + Math.sin(a) * RY * r * c.k, lerp(10, 24, v), q / 40); }
      e.rib(K.HAZE, waveHeat(v), 0.7 * f, 0.45, 0.3 + c.i * 0.1, 0, 0);
      e.thread(0.66, 0.5 * f, 0, lerp(5, 2.5, v) / lerp(10, 24, v));
    }
    swell(e, c, 1.75 * f * (1 - 0.5 * sst(0.85, 1.15, r)), r > 1 ? 1 + (r - 1) / SPREAD : r, 0.18, 0);
  }
  if (!lite) { rimSparks(e, b, c, 28, 240 + c.i * 7, 0.6, 230, 0.55, 0.78, 0.95); motes(e, b, c, 10, 80 + c.i, 62, 560, 1); }
}
