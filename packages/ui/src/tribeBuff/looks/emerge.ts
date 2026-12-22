/** A HELPFUL REFRESH's cards (`refreshWarble.ts`), no minion's buff. Mike 2026-12-22: "reference the effects from the shop buff edge
 *  effect and the dragon tribe refraction bubble". This is the Dragons' bubble alone, out of "Uncoil": the clear rings that roll out
 *  through the card and bend its picture, and the soft pearl band that warbles off its rim. No thread, tendrils or coils. */
import { hot, punch, SET, type TribeArt } from '../tribeArt';
import { halo, RX, RY } from '../tribeKit';
import { K, RIPPLE_WIDTH } from '../tribeMesh';
import { ripples, warble } from './uncoil';

export const emerge: TribeArt = {
  set: SET.dragon,
  bends: true,
  draw(e, t, X) {
    X.T.forEach((c, i) => {
      const b = t - c.hit;
      if (b < 0 || b > 620) return;
      e.on(c);
      const r = ripples(b);
      if (r) for (let k = 0; k < 3; k++) e.q(K.PEARL_RING, c.x, c.y, RX * 2.2 * c.k, RY * 2.2 * c.k, 0, r.high[k]!, r.light[k]!, 0, 0.13 + i * 0.21, r.front[k], RIPPLE_WIDTH[k], r.drift);
      halo(e, c, 1.5, 0.7, 0.4 * Math.exp(-b * 0.0085));
      warble(e, b - 40, c, i, X.lite);
    });
  },
  ally(l, b) {
    hot(l, b, 0.1); // the bubble shows the card, a flash would hide it
    if (b >= 0) l.ripple = ripples(b);
  },
  pose: { from: 0, to: 360, at: (b) => ({ s: punch(b, 0.06), y: 0 }) },
  src: { to: 0, at: () => 1 },
};
