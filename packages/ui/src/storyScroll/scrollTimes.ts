/** When things happen on one scroll, in ms. OPEN: it arrives rolled shut, rests, its seal breaks, it opens from the middle and the words come up. */
export const DROP = { land: 260, rest: 420, seal: 400, open: 520, ink: 800, opened: 1060, end: 1240 } as const;
/** Each scroll starts this long after the one on its left. */
export const STEP = 120;
/** PICK: the others roll up and go. Yours lights up, burns away from the bottom (`burn` to `burnt`), and its light streams into Fable: the
 *  `first` of it reaches him, the bulk is in by `land`. */
export const PICK = { rolled: 280, burn: 110, burnt: 560, first: 620, land: 1060, end: 1640 } as const;

const clamp = (v: number): number => Math.max(0, Math.min(1, v));
/** How far open (0 to 1): it breaks away quickly, slows, and settles without a bounce. */
export function openAt(t: number): number {
  const u = clamp((t - DROP.open) / (DROP.opened - DROP.open));
  return 1 - (1 - u) ** 3.2;
}
/** Where a rolled scroll is as it arrives: it comes down onto the table from the viewer, in place, and settles. */
export function arriveAt(t: number): { s: number; y: number; al: number } {
  const u = clamp(t / DROP.land), b = t - DROP.land, down = 1 - u ** 1.7;
  return { al: clamp(t / 150), y: -34 * down, s: b < 0 ? 1 + 0.12 * down : 1 - 0.035 * Math.sin(clamp(b / (DROP.rest - DROP.land)) * Math.PI) };
}
