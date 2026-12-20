/**
 * BRAKKA'S SWING, in the attack engine's own terms (R-BRAKKA-CUT-01): the same context a lunge gets, the same timeline back, so the
 * replay parks it, resumes it and kills it as it does any other. Only what is seen and heard differs.
 */
import type gsap from 'gsap';
import { type AttackCueCtx, defenderCounter, windupPauseMs } from '../choreo/engine';
import type { Moment } from '../choreo/compile';
import { deflectImmuneShield, dropImmuneShield, raiseImmuneShield } from '../choreo/channels/immuneShield';
import { pixiFx } from '../pixiFx';
import { sfx } from '../sfx';
import { playCleanCut } from './cutFx';
import type { CutHit } from './cutPlan';

export function runCleanCutCues(
  moment: Moment, attacker: Element, defender: Element | null, hits: readonly CutHit[], findEl: (uid: string) => Element | null, ctx: AttackCueCtx,
): ReturnType<typeof gsap.timeline> | null {
  if (moment.primary.type !== 'attack') return null;
  const crit = moment.primary.crit === true, immune = ctx.immune === true, parked = ctx.holdAfterWindup === true;
  let tl: ReturnType<typeof gsap.timeline> | null = null;
  tl = playCleanCut({
    attacker, defender, speed: ctx.combatSpeed, pauseMs: windupPauseMs(ctx),
    targets: hits.flatMap((h) => { const el = findEl(h.uid); return el ? [{ el, ward: h.ward, dies: h.dies }] : []; }),
    onRallyPulse: ctx.onRallyPulse, onWindupBuffs: ctx.onWindupBuffs,
    onSpreadLaunch: ctx.onSpreadLaunch, spreadAtMs: ctx.spreadAtMs, spreadGateMs: ctx.spreadGateMs,
    onHeld: parked ? () => ctx.onWindupHeld?.() : undefined,
    onStart: immune ? () => raiseImmuneShield(attacker, ctx.combatSpeed, () => tl) : undefined,
    onKick: ctx.flurry ? () => sfx.flurryLunge() : undefined,
    onSettle: immune ? () => dropImmuneShield(attacker) : undefined,
    // Everything a hit brings lands here together: the Wards, a critical strike, an Execute, and then the numbers.
    onOpen: () => {
      if (immune && defenderCounter(defender) > 0) deflectImmuneShield(attacker);
      ctx.onImpactAuras?.();
      if (crit) { sfx.critHit(); ctx.onCritImpact?.(); }
      if (ctx.flurry) sfx.flurryHit();
      const r = ctx.execute ? defender?.getBoundingClientRect() : undefined, a = r && attacker.getBoundingClientRect();
      if (r && a) pixiFx.executeStrike(r.left + r.width / 2, r.top + r.height / 2, r.left + r.width / 2 - a.left - a.width / 2, r.top + r.height / 2 - a.top - a.height / 2);
      if (parked) ctx.onParkedContact?.(); else ctx.advance();
    },
  });
  return tl;
}
