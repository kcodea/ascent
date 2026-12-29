import gsap from 'gsap';
import type { Moment } from './compile';
import { getScore } from './score';
import { RALLY_PROC_STRIDE_MS } from './channels/rallyFired';
import { playLunge, setTransition } from './channels/lunge';
import { getCleaveFxConfig } from '../cleaveFxConfig';
import { playContactImpact } from './channels/impact';
import { getLungeConfig, strikeBandFor, strikeEaseFor } from '../lungeConfig';
import { contactGeometry } from './contactGeometry';
import { recordLunge } from '../lungeProbe';
import { toScreen, toStage, xToStage, yToStage } from '../stage';
import { hitPowerFor } from '../hitClatter/hitClatterConfig';
import { deflectImmuneShield, dropImmuneShield, raiseImmuneShield } from './channels/immuneShield';
import { playChargeFlare, playDecoyOutline } from '../chargeDecoy/chargeDecoyFx';
import { DECOY, decoyTurnDeg } from '../chargeDecoy/chargeDecoyPlan';

export interface AttackCueCtx {
  combatSpeed: number;
  /** Advance the beat clock to the next moment — called from the SAME GSAP position as the impact channel
   *  (the `contact` anchor), retiring the former `clock.ts` smack-lead weld (two independently-computed
   *  formulas that merely agreed in value; now there is exactly one timeline event both key off). */
  advance: () => void;
  /** Set when a RALLY fires as this unit attacks → the lunge holds a beat at the top of the wind-up and calls
   *  this (flash the attacker's yellow Rally trigger pulse) before the strike. Absent = a normal swing.
   *  Fires ONCE, for the first proc; `rallyProcs` below is what makes room for the rest. It is told how long (real ms)
   *  the wound-up pose is held from here, so an effect can be fitted to the beat that follows (Gasket's roar). */
  onRallyPulse?: (holdMs: number) => void;
  /** How many times this attacker's Rally procced in this exchange (1 for the ordinary case, 2 for a gilded
   *  Echohorn). Each proc past the first needs its own pulse → sparkle pair, and they do not fit in the
   *  single-proc hold — so the wind-up stretches by one `RALLY_PROC_STRIDE_MS` per extra proc, keeping the
   *  whole Rally inside the swing that caused it (owner call 2026-08-05). Absent/0/1 = the hold as it was. */
  rallyProcs?: number;
  /** Extra ms of stillness at the top of the wind-up AFTER the Rally's cues have had their window — for a forced
   *  Echo that resolved entirely INSIDE this moment (`strikeFollowsWindup`: a Mammoth's summons, a tribe buff).
   *  Such a swing is not parked (there is no later beat to span), so this is where the owner's "slight delay
   *  after the final resolution before the Echohorn commits its attack" (2026-09-01) lives for it — the same
   *  `PARKED_COMMIT_LEAD_MS` a parked swing gets from the beat clock. Absent/0 = the hold as it was. */
  windupSettleMs?: number;
  /** Set when this attack's moment absorbed buff-other casts (on-attack / Rally buffers) → the lunge holds at the
   *  top of the wind-up and calls this (launch the buff tendrils) after `onRallyPulse`, before the strike, so the
   *  beat reads pulse → tendril → lunge. Absent = no absorbed buffs. */
  onWindupBuffs?: () => void;
  /** SUNMANE'S SOLAR WAVE (R-FX-SUNMANE-WAVE-01): the spreading Rally goes off AFTER the attack starts (owner 2026-12-18).
   *  See `LungeCtx.onSpreadLaunch`; these three pass straight through. Absent = no wave on this swing. */
  onSpreadLaunch?: () => void;
  spreadAtMs?: number;
  spreadGateMs?: number;
  /** Set when this exchange consumed a Ward (a `shield` event on attacker/defender) → shatter it at the lunge's
   *  real contact position instead of a fixed start-relative delay, so the gold break reads AT the hit. */
  onImpactAuras?: () => void;
  /** Set when this swing is a CRITICAL STRIKE → fired at the lunge's real contact (alongside the crit burst)
   *  so the board SHAKE lands ON the hit, not at the wind-up. Absent = a normal swing. */
  onCritImpact?: () => void;
  /** True when the attacker has Flurry (W) — the engine fires the wind-slash sparkle at contact on the EXTRA
   *  swing (swing ≥ 1), so the bonus hit reads as a gust. The swing gate lives here (the event knows it). */
  flurry?: boolean;
  /** True when an EXECUTE proc (`poison` event) landed inside this exchange — the strike replaces the standard
   *  hit FX at contact. Set from the event, not the attacker's keyword: `V` is spent after one kill, so a
   *  keyword check would keep slashing on later swings that execute nothing. */
  execute?: boolean;
  /** This swing will execute: called just before it lands, with how long that is (ms at 1x). */
  onStrikeLead?: ((leadMs: number) => void) | undefined;
  /** The swing's timeline as it starts, and when on it (seconds) he connects: an effect that lands with the hit follows it (R-GALLOWS-AXE-01). */
  onSwing?: ((tl: ReturnType<typeof gsap.timeline>, contactS: number) => void) | undefined;
  /** True when the attacker has Cleave (C) — the lunge holds a hit-stop at contact and the impact plays the
   *  claw rake instead of the standard burst. Read from the unit's LIVE keywords, so a mid-combat grant
   *  counts. Outranked by `execute` (see the precedence note in `playContactImpact`). */
  cleave?: boolean;
  /** HELD WINDUP: this swing fires a Fel-Spikes-style forced Echo spray (Echohorn), so PARK the lunge at the top
   *  of the wind-up and advance the beat off `onWindupHeld` instead of off contact — the spray plays while the
   *  attacker holds its pose; the caller resumes the returned timeline when the attacker's own strike lands. */
  holdAfterWindup?: boolean;
  /** Fired at the held-windup pause — the caller advances the beat here (see `holdAfterWindup`). */
  onWindupHeld?: () => void;
  /** A PARKED swing's contact (`holdAfterWindup`): fired when the RESUMED strike connects. The caller binds
   *  what it means at resume time — advancing the clock into the attacker's own damage beat — so the numbers
   *  land ON the hit, the way an ordinary swing's `advance` does, instead of on a timer guessed at the park
   *  (owner 2026-09-01: the parked strike "resolved extremely fast" — its damage committed before it landed). */
  onParkedContact?: () => void;
  /** IMMUNE WHILE ATTACKING (the engine's `attack.immune` flag, owner 2026-10-18): the blue-and-gold shield forms at
   *  the wind-up start, deflects the counterblow at contact (when the defender has Attack to hit back with), and
   *  dissipates as the attacker settles. Absent / false = an ordinary swing (a spent charge never sets it). */
  immune?: boolean;
  /** What this swing lands on its defender (R-HIT-CLATTER-01); 0 / absent = a Ward or an immunity took it. Sizes the
   *  hit effects. */
  hitDamage?: number;
  /** CHARGE (the engine's `attack.charge`, R-CHARGE-01): the gold cone flares on the attacker's leading edge at the
   *  release and the hit back meets it at contact (`chargeDecoy/`). Absent / false = an ordinary swing. */
  charge?: boolean;
  /** DECOY (the engine's `attack.decoyFrom`, R-DECOY-01): the minion this swing was FIRST aimed at, before the Decoy (the
   *  defender) stepped in. The wind-up leans back from it and turns onto the Decoy, whose outline warms once. */
  decoyFrom?: Element | null;
}

/** The Attack the defender's badge SHOWS at contact — its counterblow, which the immune shield deflects. 0 = no
 *  counter (nothing to spark off the shield). Read once, at the one-shot impact, never per frame. */
export function defenderCounter(defender: Element | null): number {
  const t = defender?.querySelector?.('.badge.atk')?.textContent ?? '';
  const n = parseInt(t.replace(/[^0-9-]/g, ''), 10);
  return Number.isFinite(n) ? n : 0;
}

/** How long before contact `onStrikeLead` is called, where the swing is long enough (s at 1x): the kill's blade starts 265 ms ahead. */
const STRIKE_LEAD_S = 0.27;

/** ms the lunge holds at the top of the wind-up when a Rally fires, so its bright yellow pulse has time to
 *  flare + release before the strike (a longer beat than a normal swing — the Rally is worth reading). */
export const RALLY_PAUSE_MS = 440;

/** How long a swing that carries a Rally or a wind-up buff waits at the top of its wind-up, in ms at 1x. */
export function windupPauseMs(ctx: AttackCueCtx): number {
  const cfg = getLungeConfig();
  // One extra stride per extra proc. Without it a gilded Echohorn's second pulse+sparkle would spill past
  // contact and read as detached from the swing that caused it.
  // …plus the BUFF LEAD when this swing actually carries a buff (owner ask 2026-08-31). The existing pause
  // is long enough to LAUNCH the tendrils; this is what makes the attacker hold its pose until the number
  // has finished rolling, so the stats are visibly on the card before the strike leaves. Costs nothing on a
  // swing with no buffs, and `buffLeadMs: 0` restores the old timing exactly.
  return RALLY_PAUSE_MS + Math.max(0, (ctx.rallyProcs ?? 1) - 1) * RALLY_PROC_STRIDE_MS
    + (ctx.onWindupBuffs ? cfg.buffLeadMs + cfg.windupSettleMs : 0)
    + Math.max(0, ctx.windupSettleMs ?? 0);
}

/** The milestone tier the attacker's Attack badge SHOWS at contact (0..6, its `data-milestone`; see
 *  `choreo/statMilestones.ts`). Read from the DOM at impact time on purpose: the hit escalates with the badge
 *  the player is looking at, including an on-attack buff that just rolled it into a new frame (owner 2026-09-24). */
function attackBadgeTier(attacker: Element): number {
  return Number(attacker.querySelector('.badge.atk')?.getAttribute('data-milestone')) || 0;
}

/**
 * The choreo playback engine (phase 3b) — runs an `attackExchange` moment's cues: score-driven (reads
 * `getScore()['attackExchange']`), it composes the lunge motion + the contact-anchored impact channel + the
 * caller's `advance` into ONE GSAP timeline. Returns the built timeline (null for a non-attack moment, or
 * when the score has dropped the `lunge` cue), so a caller/test can seek it synchronously.
 */
export function runAttackExchangeCues(
  moment: Moment,
  attacker: Element,
  defender: Element | null,
  dx: number,
  dy: number,
  ctx: AttackCueCtx,
): ReturnType<typeof gsap.timeline> | null {
  if (moment.primary.type !== 'attack') return null;
  const cues = getScore()[moment.kind];
  if (!cues.some((c) => c.ch === 'lunge' && c.enabled !== false)) return null;
  const impact = cues.find((c) => c.ch === 'impact' && c.at === 'contact' && c.enabled !== false);
  const hitDamage = ctx.hitDamage ?? 0;
  const power = hitPowerFor(hitDamage);
  const crit = moment.primary.crit === true; // Critical Strike this swing → the impact plays the crit sound
  const hasFlurry = ctx.flurry === true;   // attacker has Flurry (W) → the wind sounds + slash on EVERY swing (both hits)
  const hasCleave = ctx.cleave === true;   // Cleave (C) -> hit-stop at contact, then the red gash
  const flurrySlash = hasFlurry;           // owner note 2026-07-17: the wind-slash visual rides both strikes, not just the extra
  // The advance always fires AT contact (the beat clock stays welded to connection); the smack fires at
  // contact + the impact cue's offset — negative fires it BEFORE contact (the smack-lead), positive after.
  // playLunge places it on its own timeline, so it stays killed/seekable with the lunge and scales with speed.
  const cfg = getLungeConfig();
  const atkRect = attacker.getBoundingClientRect();
  const defRect = defender?.getBoundingClientRect();
  // LAYOUT-FRAME COMPENSATION (owner report 2026-07-21: "some attacks land dead centre, others go off
  // early"): the caller's dx/dy come from live rects, which include any IN-FLIGHT transform — a defender
  // still recovering from the previous exchange's knockback, or an attacker still mid-elastic-settle
  // (Windfury's second swing; attacking right after being hit). GSAP's x/y drive relative to LAYOUT rest,
  // and the defender recovers to rest during the ~700ms wind-up, so a strike solved against displaced rects
  // lands where the card USED to be. Subtract both cards' current GSAP offsets so the strike is solved in
  // the layout frame — the defender's TRUE rest centre — regardless of what's still moving when we measure.
  // (The tightened attackGap makes overlapping motion the common case, which is why this surfaced now.)
  const curOf = (el: Element | null | undefined): { x: number; y: number } => ({
    x: el ? Number(gsap.getProperty(el, 'x')) || 0 : 0,
    y: el ? Number(gsap.getProperty(el, 'y')) || 0 : 0,
  });
  const atkCur = curOf(attacker);
  const defCur = curOf(defender);
  // STAGE SPACE (stage.ts): the caller's dx/dy are screen deltas, GSAP x/y are layout px — the whole strike is
  // solved in layout px (it drives GSAP), and only the Pixi impact points below go back to screen.
  const ldx = toStage(dx) - defCur.x + atkCur.x;
  const ldy = toStage(dy) - defCur.y + atkCur.y;
  // The measured rect also inflates under a mid-wind-up scale — divide the attacker's dims back to rest size.
  const atkScale = Number(gsap.getProperty(attacker, 'scaleX')) || 1;
  const atkSize = { width: toStage(atkRect.width) / atkScale, height: toStage(atkRect.height) / atkScale };
  const geo = contactGeometry(ldx, ldy, atkSize, defRect ? { width: toStage(defRect.width), height: toStage(defRect.height) } : { width: 0, height: 0 }, cfg);
  // The geometry places the attacker so its FIXED leading corner (top corner for a player swing, mirrored
  // bottom corner for an enemy swing, right/left picked by dx) lands on the DEFENDER'S CENTRE — `geo.strike`
  // is the card-centre offset that achieves it, `geo.contact` is that centre, where the impact FX originate.
  // (The former `strikePoint` surface↔centre blend is retired: centre impact is the spec, not a dial.)
  // Screen space (the impact point goes to Pixi): the layout-px GSAP offset + contact go back through toScreen.
  const atkLayoutC = { x: atkRect.left + atkRect.width / 2 - toScreen(atkCur.x), y: atkRect.top + atkRect.height / 2 - toScreen(atkCur.y) };
  const strikeOffset = geo.strike;
  const impactAt = { x: atkLayoutC.x + toScreen(geo.contact.x), y: atkLayoutC.y + toScreen(geo.contact.y) };
  const spinDeg = -Math.sign(geo.leadTilt || 1) * cfg.defenderSpin;
  // LATE RESOLUTION (owner report 2026-07-21: impact rings firing "wayyyy before" the defender): everything
  // above measures at SWING START, but the strike lands ~0.9s later (700ms wind-up + strike, +440ms more
  // under a rally pause) — and the board keeps moving through that window. A neighbour's death collapse is a
  // LAYOUT slide (`dyingcollapse` shrinks its width over 320ms, re-centring the whole row), invisible to the
  // GSAP-offset compensation above. So the build-time numbers keep only what must be committed early (the
  // duration the beat clock is welded to, the tilt already animating in the wind-up, the ease band), and the
  // POSITIONS re-solve late, the same way the ward shatter already does:
  //   - the strike target re-measures both cards when the strike TWEEN starts (see `resolveStrike`);
  //   - the impact FX point re-measures the defender when the impact FIRES (its visual centre — the ring
  //     lands on the card wherever it actually is).
  const posedCorner = { x: geo.contact.x - geo.strike.x, y: geo.contact.y - geo.strike.y };
  const layoutC = (el: Element): { x: number; y: number } => {
    const r = el.getBoundingClientRect();
    return { // layout px: it solves a GSAP strike offset (screen -> stage, stage.ts)
      x: xToStage(r.left + r.width / 2) - (Number(gsap.getProperty(el, 'x')) || 0),
      y: yToStage(r.top + r.height / 2) - (Number(gsap.getProperty(el, 'y')) || 0),
    };
  };
  const resolveStrike = defender
    ? (): { x: number; y: number } => {
        const a = layoutC(attacker);
        const d = layoutC(defender);
        if (!Number.isFinite(a.x) || !Number.isFinite(d.x)) return strikeOffset;
        // Fresh layout vector, build-time pose: the corner offset was committed when the wind-up tilted the
        // card, so only the TRANSLATION re-solves — the posed corner still lands exactly on the centre.
        return { x: d.x - a.x - posedCorner.x, y: d.y - a.y - posedCorner.y };
      }
    : undefined;
  const liveImpactAt = (): { x: number; y: number } => {
    const r = defender?.getBoundingClientRect();
    return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : impactAt;
  };
  // DEV probe (no-op unless the Lunge tuner is open): record what the distance→duration / distance→ease /
  // angle→tilt functions produced for THIS vector. There is no stable per-pairing key to inspect instead —
  // the rows re-centre as units die — so the tuner reads the functions' real outputs.
  recordLunge({
    dist: geo.dist, travel: geo.travel, strikeDur: geo.strikeDur, clamped: geo.clamped,
    approachDeg: geo.approachDeg, leadTilt: geo.leadTilt,
    band: strikeBandFor(geo.travel), ease: strikeEaseFor(geo.travel),
  });
  const immune = ctx.immune === true;
  // DECOY: the vector to the FIRST target, in the same layout frame as the strike's, and the tilt it would have led with.
  let aimFrom: { dx: number; dy: number; tilt: number } | undefined;
  let aimTurnDeg = 0;
  const fromEl = ctx.decoyFrom ?? null;
  const fromRect = fromEl?.getBoundingClientRect();
  if (fromEl && fromRect && fromRect.width > 0) {
    const fromCur = curOf(fromEl);
    const fdx = toStage(fromRect.left + fromRect.width / 2 - (atkRect.left + atkRect.width / 2)) - fromCur.x + atkCur.x;
    const fdy = toStage(fromRect.top + fromRect.height / 2 - (atkRect.top + atkRect.height / 2)) - fromCur.y + atkCur.y;
    const fromGeo = contactGeometry(fdx, fdy, atkSize, { width: toStage(fromRect.width), height: toStage(fromRect.height) }, cfg);
    aimFrom = { dx: fdx, dy: fdy, tilt: fromGeo.leadTilt };
    aimTurnDeg = decoyTurnDeg(ldx, ldy);
  }
  let lungeTl: ReturnType<typeof gsap.timeline> | null = null;
  const built = playLunge({
    // The layout-frame vector everywhere: the wind-up leans back along it, the blow direction rides it, and
    // the strike target was solved from it — one frame, no mixed-measurement drift.
    attacker, dx: ldx, dy: ldy, speed: ctx.combatSpeed, flurry: hasFlurry,
    strike: strikeOffset, resolveStrike, strikeDur: geo.strikeDur, travel: geo.travel, leadTilt: geo.leadTilt, attackerRebound: cfg.attackerRebound,
    // HELD WINDUP: the beat advances off the wind-up pause (`onWindupHeld`); the resumed strike's contact then
    // fires `onParkedContact`, which the caller binds at RESUME time to the advance into its own damage beat —
    // so the hit commits at contact, like an ordinary swing. A normal swing advances off contact as before.
    holdAfterWindup: ctx.holdAfterWindup === true,
    onWindupHeld: ctx.onWindupHeld,
    onContact: ctx.holdAfterWindup === true ? () => ctx.onParkedContact?.() : () => ctx.advance(),
    onWindupStart: immune ? () => raiseImmuneShield(attacker, ctx.combatSpeed, () => lungeTl) : undefined,
    onSettle: immune ? () => dropImmuneShield(attacker) : undefined,
    onImpact: impact ? () => { if (immune && defenderCounter(defender) > 0) deflectImmuneShield(attacker, ctx.combatSpeed); playContactImpact(defender, ldx, ldy, power, ctx.combatSpeed, liveImpactAt(), spinDeg, crit, hasFlurry, flurrySlash, ctx.execute === true, hasCleave, false, attackBadgeTier(attacker), attacker.getAttribute('data-card'), hitDamage); if (crit) ctx.onCritImpact?.(); } : undefined,
    impactOffsetMs: impact?.offset ?? 0,
    hitStopMs: hasCleave ? getCleaveFxConfig().hitStopMs : 0,
    returnDelayMs: hasCleave ? getCleaveFxConfig().returnDelayMs : 0,
    onRallyPulse: ctx.onRallyPulse,
    onWindupBuffs: ctx.onWindupBuffs,
    onSpreadLaunch: ctx.onSpreadLaunch, spreadAtMs: ctx.spreadAtMs, spreadGateMs: ctx.spreadGateMs,
    onImpactAuras: ctx.onImpactAuras,
    // DECOY: lean back from the first target, turn onto the Decoy as its outline warms, hold, strike the Decoy.
    aimFrom, aimTurnDeg, aimHoldMs: aimFrom ? DECOY.holdMs : 0,
    onAimTurn: aimFrom ? () => { playDecoyOutline(defender, ctx.combatSpeed); } : undefined,
    // CHARGE: the flare rides the lunge's own marks (release, contact) and adds the card's squash to its timeline.
    // EXECUTE: told how long until the hit, so its two lights and its sound can lead it. Never before the release: a parked swing waits there.
    onTimeline: ctx.charge === true || ctx.onStrikeLead || ctx.onSwing
      ? (tl, m) => {
        const lead = ctx.onStrikeLead, from = Math.max(m.releaseS, m.contactS - STRIKE_LEAD_S);
        if (lead) tl.call(() => lead(Math.max(0, m.contactS - from) * 1000), undefined, Math.max(0, from));
        ctx.onSwing?.(tl, m.contactS);
        if (ctx.charge === true) playChargeFlare({ attacker, tl, releaseS: m.releaseS, contactS: m.contactS, dx: ldx, dy: ldy, hitBack: defenderCounter(defender) > 0, speed: ctx.combatSpeed });
      }
      : undefined,
    rallyPauseMs: windupPauseMs(ctx),
  });
  lungeTl = built;
  return built;
}

/**
 * The Rise pull-back (choreographer phase 3c) — a Rise ATTACKER that died to retaliation mid-lunge is pulled
 * straight back to its slot (a short hold so the contact reads, then a quick pull), so its spirit burst lands
 * in its own slot, not mid-flight. `onLanded` fires at the tween's end — the `landed` anchor that replaces the
 * former `data-rising` DOM-flag weld (the replay's syncShields used to poll that flag; now the engine's
 * timeline fires the burst directly). Returns the timeline (seekable in tests).
 */
export function runRiseReturn(el: Element, combatSpeed: number, onLanded: () => void): ReturnType<typeof gsap.timeline> {
  gsap.killTweensOf(el);
  // Suspend the `.unit` transform-transition for the pull-home (see the lunge.ts note) — killing the lunge
  // above also skipped its restore, so set-and-restore here keeps the element clean either way.
  setTransition(el, 'none');
  const tl = gsap.timeline();
  tl.to(el, {
    x: 0, y: 0, rotation: 0, scale: 1,
    delay: 0.1 / combatSpeed, duration: 0.24 / combatSpeed, ease: 'power2.out',
    onComplete: () => {
      setTransition(el, '');
      gsap.set(el, { clearProps: 'transform,zIndex' });
    },
  });
  tl.add(onLanded); // landed → fire the spirit burst in the unit's own slot
  return tl;
}
