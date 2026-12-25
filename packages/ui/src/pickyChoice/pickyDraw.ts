/**
 * PICKY DRAGON, "SAME AGAIN" (R-PICKY-SAME-AGAIN-01), one frame of it: one soft gold edge round the minion he picks from, its type
 * lifting off as a card, and the small burst as that card becomes the new minion. Worked out from the clock alone, on a card `UNIT` wide.
 */
import { type FireBuf, type Fuel, K } from '../felFire/fireMesh';
import { burst, edge, type Soul } from '../lanternCast/lanternDraw';
import { back, clamp, eIO, lerp, seg, sst } from '../spellEdge/spellEdgeDraw';
import { PICK } from './pickyPlan';

/** Old gold: near black, amber, gold, cream. */
export const GOLD_FUEL: Fuel = { ramp: ['#2b1204', '#a8590f', '#f5aa2c', '#ffe08c', '#fffdf0'], dark: 'vec3(.05, .03, .01)' };
/** The type card, standing. */
export const TYPE_H = 190, TYPE_W = (190 * 190) / 310;
/** How far it stands from the middle of the minion, toward the middle of the table. */
export const RISE = 150, APART = TYPE_W + 12;

export interface TypePose { x: number; y: number; s: number; flat: number; rot: number; al: number; hot: number; shine: number }
/** The type card at `t`: lifting off (x0, y0), standing at (x1, y1), turning edge-on. False when there is none. */
export function typePose(t: number, x0: number, y0: number, x1: number, y1: number, out: TypePose): boolean {
  if (t <= PICK.lift || t >= PICK.open) return false;
  const u = eIO(seg(t, PICK.lift, PICK.up)), arc = Math.sin(u * Math.PI);
  out.x = lerp(x0, x1, u); out.y = lerp(y0, y1, u) - 10 * arc;
  out.s = lerp(70 / TYPE_H, 1, back(seg(t, PICK.lift, PICK.up), 1.2));
  out.flat = t > PICK.turn ? Math.max(0.02, Math.cos((seg(t, PICK.turn, PICK.open) * Math.PI) / 2)) : Math.max(0.06, Math.abs(Math.cos(u * Math.PI)));
  out.rot = 0;
  out.al = seg(t, PICK.lift, PICK.lift + 70);
  out.hot = clamp(0.55 * (1 - seg(t, PICK.lift, PICK.lift + 170)) + 0.8 * sst(PICK.turn + 10, PICK.open, t));
  out.shine = seg(t, 580, 800);
  return true;
}

/** The light on the minion's edge. */
export function drawEdge(under: FireBuf, t: number, c: Soul): void {
  const a = sst(PICK.edge, PICK.lit, t) * (1 - sst(PICK.dim, PICK.dark, t));
  if (a <= 0.01) return;
  under.q(K.GLOW, c.x, c.y, 122 * c.s, 134 * c.s, 0, 0.5, 0.85 * a, 0.45);
  edge(under, c, 1, 13, a, 4, t);
}
/** …behind the type card, and as it opens. */
export function drawPick(over: FireBuf, under: FireBuf, t: number, p: TypePose | null, x: number, y: number, k: number): void {
  if (p) under.q(K.GLOW, p.x, p.y, TYPE_H * p.s * 0.6, TYPE_H * p.s * 0.68, 0, 0.6, 0.7 * p.al, 0.5);
  burst(over, t - (PICK.open - 5), x, y, 14, 6 + k * 3, 0.7);
}
