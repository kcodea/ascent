/** When things happen on one scroll, in ms. OPEN: it falls in rolled up, lands, its seal flares, it unrolls and the ink comes up. */
export const DROP = { land: 340, seal: 400, open: 520, opened: 1160, end: 1480 } as const;
/** Each scroll starts this long after the one on its left. */
export const STEP = 130;
/** PICK: the others roll up and go. Yours lights up, burns away from the bottom (`burn` to `burnt`), and its light streams into Fable: the
 *  `first` of it reaches him, the bulk is in by `land`. */
export const PICK = { rolled: 280, burn: 110, burnt: 560, first: 620, land: 1060, end: 1640 } as const;

const clamp = (v: number): number => Math.max(0, Math.min(1, v));
/** How far unrolled (0 to 1): it runs down quickly, stops, and springs back a touch. */
export function openAt(t: number): number {
  const u = clamp((t - DROP.open) / (DROP.opened - DROP.open));
  const run = clamp(u / 0.74), rest = clamp((u - 0.74) / 0.26);
  return 1 - (1 - run) ** 2.4 - 0.022 * Math.sin(rest * Math.PI) * (1 - rest * 0.4);
}
/** How far down it still has to fall, in its own rolled heights, and its lean. */
export function fallAt(t: number): { y: number; rot: number } {
  if (t < DROP.land) { const u = clamp(t / DROP.land); return { y: -5.5 * (1 - u ** 1.9), rot: (1 - u) * 7 }; }
  const b = t - DROP.land, d = Math.exp(-b * 0.013);
  return { y: -0.24 * Math.abs(Math.sin(b * 0.021)) * d, rot: -1.6 * Math.sin(b * 0.03) * d };
}
