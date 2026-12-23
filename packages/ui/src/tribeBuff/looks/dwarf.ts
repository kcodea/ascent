/** DWARF, "Polish": Mike's locked concept (2026-12-20), ported line for line. Change nothing here without him. */
import { hot, punch, SET, type TribeArt } from '../tribeArt';
import {
  aura, bump, clamp, eIO, eOut, glow, halo, lerp, motes, type Node, PI, rim, rimSparks, RX, RY, seg, spread, sst, swell, TAU,
} from '../tribeKit';
import { K, type Pen } from '../tribeMesh';

/** The gleam running round one frame, both ways from the side that faces the giver. `H`: when it is half way. */
function gleam(e: Pen, t: number, c: Node, H: number, i: number, d: number): void {
  const b = t - H + 110;
  if (b < 0 || b > 520) return;
  const g = eIO(seg(b, 0, 330)), a0 = d > 0 ? PI : 0;
  for (const z of [-1, 1]) {
    const a = a0 + z * PI * g, k = c.k * 1.08;
    rim(e, c, a - z * 0.75 * Math.sin(PI * clamp(g * 1.05)), a, 13, 1, Math.sin(PI * clamp(g * 1.02)), i * 0.2, 1.075);
    glow(e, c.x + Math.cos(a) * RX * k, c.y + Math.sin(a) * RY * k, 20, 0.65, 0.7 * Math.sin(PI * g), 0.7);
  }
  halo(e, c, 1.4, 0.4, 0.5 * bump(b, 60, 480));
}
export const dwarf: TribeArt = {
  set: SET.gold,
  draw(e, t, X) {
    e.on(X.S);
    gleam(e, t, X.S, 60, 9, 1);
    for (const c of X.T) {
      e.on(c);
      const b = t - c.hit - 140;
      aura(e, b, c, 0.2, 500, 0.58, 0.6);
      for (let z = 0; z < 2; z++) { // two soft gold bands roll out past the aura, one behind the other
        const b2 = b - z * 110, v = b2 / 470;
        if (v <= 0 || v >= 1) continue;
        const f = sst(0, 0.16, v) * (1 - sst(0.38, 1, v)) * (z ? 0.55 : 1), g = lerp(1, 1.46, eOut(v));
        e.start();
        for (let q = 0; q <= 40; q++) { const a = (q / 40) * TAU + PI / 2, r = (spread(g) + 0.01 * Math.sin(a * 4 + c.i + b2 * 0.006)) * c.k; e.pt(c.x + Math.cos(a) * RX * r, c.y + Math.sin(a) * RY * r, lerp(20, 32, v), q / 40); }
        e.rib(K.HAZE, 0.62, 0.46 * f, 0.4, 0.2 + z * 0.3 + c.i * 0.1, 0, 0);
        swell(e, c, 0.42 * f, g, 0.13, b2 * 0.003);
      }
      if (!X.lite) { rimSparks(e, b, c, 30, 140 + c.i * 7, 0.62, 240, 0.52, 0.84, 0.95); motes(e, b, c, 16, 180 + c.i * 5, 72, 620, 1.05); }
      gleam(e, t, c, c.hit, c.i, c.d);
      motes(e, t - c.hit, c, 3, 80 + c.i, 36, 360, 0.8);
    }
  },
  ally(l, b) { hot(l, b, 0.22); if (b > -110 && b < 220) l.glint = lerp(-0.35, 1.4, seg(b, -110, 220)); },
  giver(l, t) { if (t < 260) l.glint = lerp(-0.35, 1.4, seg(t, 0, 260)); },
  pose: { from: 0, to: 420, at: (b) => ({ s: punch(b, 0.05), y: 0 }) },
  src: { to: 0, at: () => 1 },
};
