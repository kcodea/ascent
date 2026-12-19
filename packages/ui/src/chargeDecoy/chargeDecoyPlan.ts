/**
 * CHARGE + DECOY, the timing (R-CHARGE-01 / R-DECOY-01; the concepts the owner picked 2026-12-19: Charge "Flare" (U),
 * Decoy "Warm Outline" (Y4)). Pure numbers and curves, ms at 1x, so the picture (`chargeDecoyFx.ts`), the sounds and the
 * tests read one table. The concept's own clock is kept: a 540 ms wind-up, the strike, contact `tc`.
 *
 * Charge is pinned to the lunge's own marks, not to fixed times: `rel` is where the strike drive starts (the end of the
 * wind-up and any hold the swing adds), `tc` is contact. Decoy is pinned to the wind-up's start.
 */

export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
export const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
export const sst = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const bump = (t: number, a: number, b: number): number => Math.sin(Math.PI * seg(t, a, b));
export const eOut = (x: number): number => 1 - (1 - x) ** 3;
export const eIn = (x: number): number => x * x * x;

/** CHARGE "Flare": the concept's numbers (`unitsCD7.js`, fx U), with the wind-up end W read as the release `rel`. */
export const CHARGE = {
  /** The cone lights from here before the release (concept 380 of a 540 wind-up). */
  coneLead: 160,
  /** The card squashes from here before the release (concept 360), and springs back over `squashBack` after it. */
  squashLead: 180,
  squashBack: 90,
  /** The squash's depth (concept 0.1). */
  squash: 0.1,
  /** The release flare's length, and the deflect's start after contact and its length. */
  flareMs: 380,
  deflectAt: 30,
  deflectMs: 360,
  /** The cone fades between these, after contact. */
  fadeFrom: 260,
  fadeTo: 460,
  /** The cone: half its span (rad), its width and its glow (concept px). */
  span: 0.85,
  width: 32,
  glow: 150,
} as const;

/** How lit the cone is at `t` (0 to 1): it lights in the last moment of the wind-up and fades after contact. */
export const chargeCone = (t: number, rel: number, tc: number): number =>
  eOut(seg(t, rel - CHARGE.coneLead, rel)) * (1 - sst(tc + CHARGE.fadeFrom, tc + CHARGE.fadeTo, t));
/** The extra flare (0 to 2): at the release, and again at contact. */
export const chargeFlare = (t: number, rel: number, tc: number): number =>
  bump(t, rel - 40, rel + 120) + bump(t, tc, tc + 160);
/** The card's squash at `t` (0 to `CHARGE.squash`), sprung back just after the release. */
export const chargeSquash = (t: number, rel: number): number =>
  CHARGE.squash * eIn(seg(t, rel - CHARGE.squashLead, rel)) * (1 - eOut(seg(t, rel, rel + CHARGE.squashBack)));
/** When the Charge flare is over, ms on the lunge's clock. */
export const chargeEnd = (tc: number): number => tc + Math.max(CHARGE.fadeTo, CHARGE.deflectAt + CHARGE.deflectMs);

/** The Charge sounds (the concept's "Flare" mix, minus the attack's own wind-up and smack, which the swing already
 *  plays): a build as the cone lights, the flare and a metal swish at the release, a clang as the hit back meets it. */
export type ChargeClip = 'build' | 'flare' | 'swish' | 'deflect';
export interface Cue<C> { at: number; clip: C }
export function chargeCues(rel: number, tc: number, hitBack: boolean): Cue<ChargeClip>[] {
  const out: Cue<ChargeClip>[] = [
    { at: rel - CHARGE.coneLead, clip: 'build' },
    { at: rel, clip: 'flare' },
    { at: rel + 10, clip: 'swish' },
  ];
  if (hitBack) out.push({ at: tc + CHARGE.deflectAt, clip: 'deflect' });
  return out;
}

/** DECOY "Warm Outline": the outline warms and fades once, starting as the wind-up turns onto the Decoy (concept: the
 *  turn at 320 to 500 of the wind-up, the outline 320 to 920, `0.55 x bump`), then the turned pose holds 160 ms. */
export const DECOY = {
  turnAt: 320,
  outlineMs: 600,
  outlineAlpha: 0.55,
  /** The concept's outline line (width 7 at 1.03 x the card's oval). */
  outlineWidth: 7,
  outlineScale: 1.03,
  holdMs: 160,
  /** The turn: the concept's face angle onto the Decoy x 1.25 (on an ease-back). */
  turnGain: 1.25,
} as const;
/** The outline's level at `t` ms after it starts (0 to `DECOY.outlineAlpha`). */
export const decoyOutline = (t: number): number => DECOY.outlineAlpha * bump(t, 0, DECOY.outlineMs);
/** The turn (deg) a wind-up makes onto a Decoy at layout vector (dx, dy) from the attacker: the angle that faces it. */
export function decoyTurnDeg(dx: number, dy: number): number {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return 0;
  const face = (dy > 0 ? -1 : 1) * Math.atan2(dx, Math.abs(dy));
  return (face * DECOY.turnGain * 180) / Math.PI;
}
