/** DEMON, "Smoke Pact": Mike's locked concept (2026-12-20), ported line for line. Change nothing here without him. */
import { R } from '../../felFire/fireMesh';
import { hot, punch, SET, swellOnce, type TribeArt } from '../tribeArt';
import {
  aura, bump, eIn, eIO, eOut, glow, halo, head, lerp, motes, type Node, PI, pulse, RX, RY, seg, soften, spread, sst, swell, TAU, wisps,
} from '../tribeKit';
import { K, type Pen } from '../tribeMesh';

const LINE = 90, ys = new Float32Array(LINE + 1), hugged = new Float32Array(LINE + 1);
export const demon: TribeArt = {
  set: SET.demon,
  draw(e, t, X) {
    const L = [X.S, ...X.T], S = X.S, g = eIn(seg(t, 250, 400)), u = eIO(seg(t, 0, 270)), f = 1 - sst(430, 640, t);
    if (f > 0) {
      e.along(X);
      const x0 = Math.min(...L.map((c) => c.x)) - RX * 1.42, x1 = Math.max(...L.map((c) => c.x)) + RX * 1.42;
      const hug = (x: number): number => { let m = 0; for (const c of L) { const q = (x - c.x) / (RX * 1.1); if (Math.abs(q) < 1) m = Math.max(m, RY * 1.1 * Math.sqrt(1 - q * q)); } return m; };
      const wide = (x: number): number => { const q = Math.min(1, (x - x0) / 70, (x1 - x) / 70); return RY * 1.28 * Math.sqrt(Math.max(0, 1 - (1 - q) * (1 - q))); };
      for (const s of [-1, 1]) for (const d of [-1, 1]) {
        const end = d > 0 ? x1 : x0, xAt = (k: number): number => lerp(S.x, lerp(S.x, end, u), k / LINE);
        for (let k = 0; k <= LINE; k++) {
          const x = xAt(k), h = hug(x), w = wide(x);
          ys[k] = S.y + s * (lerp(w, Math.max(h, w * 0.1 * (1 - g)), g) + 2 * Math.sin(x * 0.02 + t * 0.006) * (1 - g));
          hugged[k] = h > 30 ? 1 : 1 - sst(0.35, 0.9, g);
        }
        e.start();
        for (let k = 0; k <= LINE; k += 3) {
          const W = Math.min(5, LINE - k, k);
          let y = 0, a = 0;
          for (let j = -W; j <= W; j++) { y += ys[k + j]!; a += hugged[k + j]!; }
          e.pt(xAt(k), y / (2 * W + 1), 1, k / LINE, a / (2 * W + 1));
        }
        const haze = (w: number, al: number, h: number, sd: number): void => e.rib(K.HAZE, h, al * f, 0.35, sd + s * 0.13 + d * 0.07 + 1, (Math.abs(end - S.x) * u) / 60, t * 0.0007, w * (1 - 0.35 * g));
        haze(60, 0.4 * sst(20, 200, t) * (1 - 0.75 * g), 0.36, 0.31);
        haze(24, 0.52 * (1 - 0.45 * g), 0.55, 0.57);
        e.start();
        for (let k = 0; k <= LINE; k += 2) e.pt(xAt(k), ys[k]!, 17.5 * (k === LINE ? 0.3 : 1), k / LINE, hugged[k]!);
        e.thread(0.74, 0.66 * f, 0.3 + s * 0.1);
        if (u < 1) { glow(e, xAt(LINE), ys[LINE]!, 46, 0.5, 0.6, 0.5); head(e, xAt(LINE), ys[LINE]!, 9, 0.75); }
      }
    }
    for (const c of L) { e.on(c); halo(e, c, 1.5, 0.36, 0.26 * bump(t, 300, 760)); aura(e, t - 415, c, 0.24, 520, 0.36, 0.42); }
    for (const c of X.T) { e.on(c); soften(e, t - 400, c, X.lite ? 0 : 4); plume(e, t - 400, c, X.lite); }
    e.on(S);
    if (t > 400) halo(e, S, 1.3, 0.4, 0.4 * Math.exp(-(t - 400) * 0.008));
  },
  ally(l, b) { hot(l, b, 0.3); },
  pose: { from: -90, to: 420, at: (b) => ({ s: punch(b, 0.12) * (1 - 0.05 * bump(b, -90, 10)), y: 0 }) },
  src: { to: 260, at: swellOnce },
};
/** The strike: smoke leaves the whole rim at once, in overlapping curls, and rolls out as a ring. A thinner ring follows. */
function plume(e: Pen, b: number, c: Node, lite: boolean): void {
  if (b < 0 || b > 720) return;
  const i = c.i;
  halo(e, c, 1.42, 0.55, 0.55 * Math.exp(-b * 0.014));
  pulse(e, b, c, 1.3, 210, 0.8, { w: 0.026, heat: 0.95, trail: 0.06, from: 0.98 });
  const steps = lite ? 9 : 14;
  for (let z = 0; z < (lite ? 1 : 2); z++) {
    const q = b - z * 110, v = q / (z ? 500 : 540);
    if (v <= 0 || v >= 1) continue;
    const n = z ? 7 : 9, f = sst(0, 0.07, v) * (1 - sst(0.3, 1, v)) * (z ? 0.6 : 1), o = eOut(v);
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * TAU + 0.4 * R(k, i + z * 9), big = 0.8 + 0.5 * R(k, i + 4 + z), ln = (TAU / n) * 1.15;
      e.start();
      for (let m = 0; m <= steps; m++) {
        const u = m / steps, a = a0 + 0.42 * o + ln * (u - 0.5), g = (spread(lerp(1, z ? 1.4 : 1.52, o)) + (0.16 * u * u - 0.07) * o * big + 0.03 * Math.sin(u * 7 + k * 2 + q * 0.008) * o) * c.k;
        e.pt(c.x + Math.cos(a) * RX * g, c.y + Math.sin(a) * RY * g, lerp(13, z ? 32 : 46, o) * big * Math.sin(PI * (0.04 + 0.92 * u)) ** 0.6, u);
      }
      e.rib(K.WISP, lerp(0.8, 0.52, v), f, 0.16, R(k, i + z * 5 + 1), 2.6, q * 0.0011, 1, 1);
      if (!z && !lite) e.thread(lerp(0.95, 0.6, v), 0.55 * f * (1 - v), k * 0.2, 0.28);
    }
    swell(e, c, (z ? 0.35 : 0.8) * f, lerp(0.95, z ? 1.34 : 1.46, o), 0.15, q * 0.003);
  }
  wisps(e, b - 10, c, lite ? 5 : 9, 60 + i * 5, 0.66, 500, 13, 0.55);
  if (!lite) motes(e, b - 40, c, 6, 95 + i * 5, 78, 520, 0.9);
}
