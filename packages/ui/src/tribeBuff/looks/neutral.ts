/** NEUTRAL, "From Below": Mike's locked concept (2026-12-20), ported line for line. Change nothing here without him. */
import { hot, punch, SET, swellOnce, type TribeArt } from '../tribeArt';
import { bump, clamp, eOut, halo, lerp, motes, type Node, PI, rim, sst } from '../tribeKit';
import { K, type Pen } from '../tribeMesh';

/** Light wells up from under a card and spills out round it. */
function well(e: Pen, t: number, c: Node, H: number, i: number, s: number): void {
  const b = t - H + 170, f = sst(0, 150, b) * (1 - sst(230, 520, b)) * s, g = eOut(clamp(b / 420));
  if (f <= 0) return;
  e.q(K.WELL, c.x, c.y, lerp(150, 235, g), lerp(170, 255, g), i, 0.55, 0.62 * f, 0.25, i * 0.23, 0, 1, t * 0.03);
  halo(e, c, 1.5, 0.45, 0.5 * f);
  rim(e, c, -PI, PI, 15, 0.95, 0.9 * f, 0.2, 1.05, true);
}
export const neutral: TribeArt = {
  set: SET.neutral,
  draw(e, t, X) {
    e.on(X.S);
    well(e, t, X.S, 150, 9, 0.7);
    for (const c of X.T) { e.on(c); well(e, t, c, c.hit, c.i, 1); motes(e, t - c.hit, c, 5, 80 + c.i, 54, 460, 0.9); }
  },
  ally(l, b) { hot(l, b, 0.36); },
  pose: { from: -150, to: 420, at: (b) => ({ s: punch(b, 0.07) * (1 + 0.045 * bump(b, -150, 240)), y: 0 }) },
  src: { to: 260, at: swellOnce },
};
