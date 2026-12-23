// EXECUTE, the standing look: Mike's idea, "less ghostly" (owner 2026-12-22: "use mike's idea for execute - build it"). THE AUTHORED SOURCE of
// `execute.avif`. It is Rise's two souls (riseLook.mjs) in blood red, with the ghost taken out: the vapor is shorter, thinner and
// hugs the frame, each soul has a sharp white head, the glow over the painting is under half as strong, and a still red line holds it all to the frame.
// `rise-bake.mjs` paints it. Getting it, and the kill that spends it, are packages/ui/src/executeFx/.
import { RISE_VAPOR, risePainter } from './riseLook.mjs';

/** Five steps, dark to hot. The same colours as `EXECUTE_RAMPS` in packages/ui/src/executeFx/executeDraw.ts (kwfx.test.ts compares them). */
export const EXECUTE_RAMP = ['#260305', '#94070d', '#f01812', '#ff7256', '#fff1ea'];
export const EXECUTE_LINE = ['#0c0002', '#4a0106', '#b80b16', '#ff4a3a', '#fff4ec'];
const LOOK = {
  vapor: RISE_VAPOR.map((v) => ({ ...v, far: v.far * 0.42, life: v.life * 0.62, size: v.size * 0.74, al: v.al * 0.8 })),
  path: 0.95 - 0.03, rim: 0.34, lift: 0.45, ghost: 0.3, ghostSize: [96.8, 116.6], sharp: true, line: [EXECUTE_LINE, 0.8],
};
export const executePainter = (ramp, w, h, px, cardMask) => risePainter(ramp, w, h, px, cardMask, LOOK);
