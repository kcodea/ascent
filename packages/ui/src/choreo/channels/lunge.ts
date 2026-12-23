import gsap from 'gsap';
import { getLungeConfig, strikeEaseFor } from '../../lungeConfig';
import { getTrailConfig } from '../../trailConfig';
import { pixiFx } from '../../pixiFx';
import { sfx } from '../../sfx';
import { toScreen } from '../../stage';

export interface LungeCtx {
  attacker: Element;
  /** Full attacker→defender vector (not normalized). */
  dx: number;
  dy: number;
  /** Strike target offset from contactGeometry — places the attacker so its leading corner lands on the
   *  defender's dead centre. Used directly, OR as the fallback when `resolveStrike` is provided. */
  strike: { x: number; y: number };
  /** LATE-SOLVED strike target: called once when the STRIKE tween starts (after the ~700ms wind-up and any
   *  rally pause), re-measuring the world as it is THEN. The board shifts during the wind-up — a neighbour's
   *  death collapse re-centres the row (layout, 320ms), a knockback recovers — and a target solved at swing
   *  START lands where the defender USED to be (owner report 2026-07-21: rings firing "wayyyy before" the
   *  defender). GSAP function-based values make the re-solve free: the tween asks for x/y at its own start. */
  resolveStrike?: () => { x: number; y: number };
  /** Distance-scaled strike duration (s) from contactGeometry — replaces the fixed config value. */
  strikeDur: number;
  /** Surface-to-surface travel (px) from contactGeometry — selects the strike's EASE BAND, so a short jab
   *  and a long cross-board drive can carry different curves. Defaults to 0 (the short band). */
  travel?: number;
  /** Signed lead-tilt (deg) — the attacker rotates this to lead with a corner. */
  leadTilt: number;
  /** Attacker rotational rebound (deg) at contact, before the settle. */
  attackerRebound: number;
  speed: number;
  /** Fired at the CONTACT GSAP position (smack-lead before the strike completes) — the beat-clock advance
   *  is wired here (see `engine.ts`). Always at the contact point, regardless of the impact offset. */
  onContact: () => void;
  /** The impact FX/sfx/recoil, fired at `contact + impactOffsetMs`. Separate from `onContact` so the smack
   *  can be retimed (incl. NEGATIVE — fire before contact — the smack-lead) without moving the advance. */
  onImpact?: () => void;
  /** ms the lunge FREEZES at the contact pose before recoiling — the CLEAVE hit-stop. The impact (FX +
   *  defender recoil) is pushed to the END of the freeze, so the beat reads connect -> freeze -> gash.
   *  Rides the speed-scaled timeline like everything else here. 0 (default) = no hit-stop. */
  hitStopMs?: number;
  /** ms the attacker holds at the contact pose AFTER the impact fires, before settling home — so a
   *  Cleave's slash gets to play into a held frame instead of chasing a departing card. Rides the
   *  speed-scaled timeline. 0 (default) = settle immediately, the normal swing. */
  returnDelayMs?: number;
  /** ms the impact fires relative to contact; negative = earlier (before connection), positive = later.
   *  Rides the lunge timeline, so it scales with `speed` like the rest of the lunge. Default 0 (on contact). */
  impactOffsetMs?: number;
  /** A RALLY fired as this unit attacks → hold this many ms at the top of the wind-up (a brief pause before
   *  the strike) and fire `onRallyPulse` at its start, so the yellow trigger pulse reads before the swing. */
  rallyPauseMs?: number;
  /** Fired at the wind-up pause (see `rallyPauseMs`) — the caller flashes the attacker's yellow Rally pulse. It is told how
   *  long the pause is in real ms, so an effect can be fitted to the beat that follows it (Gasket's roar). */
  onRallyPulse?: (holdMs: number) => void;
  /** Fired at the wind-up pause AFTER `onRallyPulse` — the caller launches this attack's absorbed buff-other
   *  tendrils (on-attack / Rally buffers), so the sequence reads pulse → tendril → lunge. Its presence (like a
   *  rally) triggers the wind-up hold, so the tendril has time to land before the strike. */
  onWindupBuffs?: () => void;
  /**
   * SUNMANE'S SOLAR WAVE (R-FX-SUNMANE-WAVE-01, owner 2026-12-18: *"Have the attack start then the rally animation go
   * off, not the animation before the attack"*). Fired `spreadAtMs` into the wind-up, WHILE the attacker pulls back: the
   * caller starts the wave there (its sun forms first, so it fires a little before the Rally itself). Nothing waits on
   * it: the swing only holds at the top of the wind-up when the strike would otherwise connect before `spreadGateMs`
   * after this call (the first Beast lit + 150 ms, the concept's contact rule). Only the spreading Rally sets these.
   */
  onSpreadLaunch?: () => void;
  spreadAtMs?: number;
  spreadGateMs?: number;
  /** Fired at the CONTACT GSAP position — the caller shatters any Ward this exchange consumed (attacker/defender)
   *  so the gold break reads AT the clash, not on a fixed start-relative delay that drifts off the hit (which
   *  left the bubble lingering disjointed from the unit mid-recoil). Rides the (speed-scaled) lunge timeline. */
  onImpactAuras?: () => void;
  /** True when the attacker has Flurry (W) → play the `flurryLunge` gust just after the wind-up ends (as the
   *  strike drive launches), on EVERY swing so both hits whoosh with wind. The hit-sound layer fires from
   *  `impact.ts`; the wind-slash VISUAL is separate (extra swing only). */
  flurry?: boolean;
  /** HELD WINDUP (Echohorn firing a Fel-Spikes-style spray on its swing): PAUSE the timeline at the top of the
   *  wind-up — after the rally pulse(s) — instead of driving straight into the strike, and fire `onWindupHeld`
   *  there. The caller advances the beat off THAT (not off contact), so the beat clock runs through the whole
   *  forced-Echo spray while the attacker stays frozen in its pulled-back pose. The caller resumes the timeline
   *  (`.play()`) when the attacker's own attack finally lands — or kills it if the spray killed the attacker
   *  first. With this set, `onContact` must NOT advance the clock (the resumed strike is decorative). */
  holdAfterWindup?: boolean;
  /** Fired when a `holdAfterWindup` lunge reaches the pause at the top of the wind-up — the caller advances the
   *  beat here so the spray plays while the attacker holds its pose. */
  onWindupHeld?: () => void;
  /** Fired at the very START of the wind-up (timeline position 0) — the immune shield forms here (owner 2026-10-18:
   *  "gain a blue/gold shield when they wind up to attack"). Absent = nothing at the wind-up start. */
  onWindupStart?: () => void;
  /** Fired as the attacker SETTLES home — partway into the elastic settle, once the card is visibly back in its
   *  slot (the immune shield dissipates here: "that dissipates when they settle"). Absent = nothing at settle. */
  onSettle?: () => void;
  /**
   * DECOY (R-DECOY-01, the "Warm Outline" concept the owner picked 2026-12-19): this swing was aimed at another minion and
   * a Decoy stepped in. The wind-up leans back away from that FIRST target (`aimFrom`, the layout vector to it and the
   * tilt it would have led with) and, between `DECOY_TURN_MS` into the wind-up, the card turns onto the Decoy
   * (`aimTurnDeg`, the concept's face angle x 1.25 on an ease-back); it then holds `aimHoldMs` at the top before the
   * strike drives at the Decoy (`dx`/`dy`, `strike`). `onAimTurn` fires as the turn starts (the Decoy's outline warms).
   */
  aimFrom?: { dx: number; dy: number; tilt: number };
  aimTurnDeg?: number;
  aimHoldMs?: number;
  onAimTurn?: () => void;
  /** Called once the timeline is built, with where its RELEASE (the strike drive starts) and CONTACT sit on it, in
   *  timeline seconds. The Charge flare (`chargeDecoy/`) rides these marks and adds its card squash to the timeline. */
  onTimeline?: (tl: ReturnType<typeof gsap.timeline>, marks: { releaseS: number; contactS: number }) => void;
}

/** DECOY: where the wind-up turns onto the Decoy, ms into a 540 ms wind-up (the concept's `ra`); scaled to the live one. */
export const DECOY_TURN_MS: readonly [number, number] = [320, 500];
/** DECOY: the concept's `eBack`: 0 at 0, a small overshoot, 1 at 1. */
const easeBack = (x: number): number => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;

/** How far into the elastic settle `onSettle` fires (fraction of `settleDur`): the elastic curve has the card home
 *  well before its last wobble, so the shield lets go as it lands rather than after the tail has died out. */
export const SETTLE_CUE_FRACTION = 0.35;

/**
 * The attack lunge motion (choreographer phase 3b) — wind up (lean back + tilt to lead a corner), strike to
 * the defender's surface contact point with that corner leading (curve from `strikeEaseFor(travel)` — the strike's
 * ease is a function of how far it travels), contact, then a rotational
 * rebound off the clack before an elastic settle. The strike offset + duration + lead-tilt come in from
 * `contactGeometry` (the attacker stops at the surface rather than overshooting center). GSAP owns the
 * attacker's transform for the whole lunge — React renders no transform on combat units, so they never fight.
 * The contact FX/sfx/recoil live in `channels/impact.ts`, invoked via `onContact` at the exact GSAP position.
 * Returns the built timeline (seekable via `.progress()` in tests, without needing real time to pass).
 */
/** Wrap a cue callback so it can only ever fire ONCE. Load-bearing for `onContact`: the beat-clock advance
 *  rides it, and a dying ATTACKER's pull-home (`runRiseReturn` → `gsap.killTweensOf(attacker)`) guts this
 *  timeline's tweens mid-playhead — GSAP's re-render of the mutilated timeline then RE-FIRES callbacks at the
 *  endpoint, double-advancing the clock ~8ms after contact and skipping the death beat entirely (cards blinked
 *  out with no fade). Advance/impact cues are semantically once-only, so enforce it here at the source. */
function once(fn: () => void): () => void;
function once(fn?: (() => void) | undefined): (() => void) | undefined;
function once(fn?: () => void): (() => void) | undefined {
  if (!fn) return undefined;
  let fired = false;
  return () => { if (!fired) { fired = true; fn(); } };
}

/** Set an element's inline CSS `transition` (no-op for test stubs without a `.style`). '' restores the CSS. */
export function setTransition(el: Element, value: string): void {
  const st = (el as HTMLElement).style;
  if (st) st.transition = value;
}

/* EVERY LUNGE TIMELINE STILL ALIVE (R-PERF-LUNGE-LEAK-01, 2026-10-27). A lunge can be left PAUSED, a held-windup
   park whose release never came (the fight ended, the screen unmounted, or a release path dropped its reference
   without killing it). A paused timeline stays in gsap's global timeline forever, and its callbacks hold the screen it
   was made on: a 5-game soak kept every game's whole shop screen alive (~1,100 DOM nodes and ~420 listeners a game).
   Each lunge registers here until it completes or is killed, and `killLiveLunges` (the combat replay's unmount)
   kills whatever is left, however it was stranded. */
const liveLunges = new Set<ReturnType<typeof gsap.timeline>>();
/** Kill every lunge timeline still alive (finished or killed ones have already left the set). */
export function killLiveLunges(): void {
  for (const tl of [...liveLunges]) tl.kill();
  liveLunges.clear();
}
/** How many lunge timelines are alive (tests). */
export const liveLungeCount = (): number => liveLunges.size;

export function playLunge(ctx: LungeCtx): ReturnType<typeof gsap.timeline> {
  const { attacker, dx, dy, speed, strike, strikeDur, travel = 0, leadTilt, attackerRebound, impactOffsetMs = 0, rallyPauseMs = 0, hitStopMs = 0, returnDelayMs = 0, flurry = false, holdAfterWindup = false } = ctx;
  const onContact = once(ctx.onContact);
  const onImpact = once(ctx.onImpact);
  const onImpactAuras = once(ctx.onImpactAuras);
  const rallyPulse = ctx.onRallyPulse;
  const onRallyPulse = once(rallyPulse ? () => rallyPulse(rallyPauseMs / (speed > 0 ? speed : 1)) : undefined);
  const onWindupBuffs = once(ctx.onWindupBuffs);
  const onWindupHeld = once(ctx.onWindupHeld);
  const onWindupStart = once(ctx.onWindupStart);
  const onSettle = once(ctx.onSettle);
  const c = getLungeConfig();
  // The trail's origin is the attacker's LAYOUT centre: the measured rect includes any residual transform
  // (a killed settle / knockback-recover still in flight), and `onUpdate` adds the live GSAP x/y on top —
  // without subtracting the residual here it would be counted twice and the trail would ride offset.
  const rest = attacker.getBoundingClientRect();
  // Screen space (the trail is Pixi): GSAP x/y are layout px, so they go through toScreen (stage.ts).
  const cx0 = rest.left + rest.width / 2 - toScreen(Number(gsap.getProperty(attacker, 'x')) || 0);
  const cy0 = rest.top + rest.height / 2 - toScreen(Number(gsap.getProperty(attacker, 'y')) || 0);
  // NB: in combat `findEl` resolves the `.unit` WRAPPER (its data-uid matches first), so the marker classes
  // live on the `.card` DESCENDANT — the querySelector is the live path, not a dead fallback.
  const variant = attacker.classList.contains('dscard') || attacker.querySelector('.dscard')
    ? 'gold'
    : attacker.classList.contains('reborncard') || attacker.querySelector('.reborncard')
      ? 'blue'
      : 'wind';
  // A Rally OR absorbed wind-up buffs (on-attack/Rally buff-others) hold the wound-up pose briefly, so the
  // yellow pulse + the buff tendril read before the strike (sequence: pulse → tendril → lunge).
  const windupPauseS = (onRallyPulse || onWindupBuffs) ? rallyPauseMs / 1000 : 0;
  // The Solar Wave's launch (see `onSpreadLaunch`), inside the wind-up, and the hold its contact rule needs, if any.
  const onSpreadLaunch = once(ctx.onSpreadLaunch);
  const spreadAtS = onSpreadLaunch ? Math.min(c.windupDur, Math.max(0, ctx.spreadAtMs ?? 0) / 1000) : 0;
  const spreadHoldS = onSpreadLaunch
    ? Math.max(0, spreadAtS + Math.max(0, ctx.spreadGateMs ?? 0) / 1000 - (c.windupDur + windupPauseS + strikeDur - c.smackLead))
    : 0;
  let trailLast = { x: cx0, y: cy0 };
  // DECOY: the extra hold at the top of a re-aimed wind-up (0 for every other swing).
  const aimFrom = ctx.aimFrom;
  const aimHoldS = aimFrom ? Math.max(0, ctx.aimHoldMs ?? 0) / 1000 : 0;
  const trailCutoff = c.windupDur + windupPauseS + spreadHoldS + aimHoldS + strikeDur;
  gsap.killTweensOf(attacker); // a re-attacker (Windfury / Gnasher swinging again) restarts clean
  gsap.set(attacker, { zIndex: 12 }); // ride above its neighbours for the duration
  // SUSPEND the `.unit` CSS `transition: transform 0.16s` while GSAP owns this element (probe finding
  // 2026-07-21): the transition re-interpolates EVERY per-frame GSAP write over 160ms, so the rendered card
  // perpetually trails the tween — at contact the card had covered only ~20-40% of the strike path on every
  // logged swing (the "attacks don't reach the centre" report; invisible on the slow wind-up, fatal on a
  // 130-190ms strike). The transition is load-bearing for reposition slides, so it's restored on completion
  // rather than removed from the CSS.
  setTransition(attacker, 'none');
  const tl = gsap.timeline({
    onComplete: () => {
      liveLunges.delete(tl);
      setTransition(attacker, '');
      gsap.set(attacker, { clearProps: 'transform,zIndex' });
    },
    onInterrupt: () => { liveLunges.delete(tl); }, // killed before it finished (a reset, a death in the wind-up)
    onUpdate: () => {
      if (tl.time() > trailCutoff) return; // no trail on the elastic settle
      const cx = cx0 + toScreen(Number(gsap.getProperty(attacker, 'x')));
      const cy = cy0 + toScreen(Number(gsap.getProperty(attacker, 'y')));
      const tdx = cx - trailLast.x;
      const tdy = cy - trailLast.y;
      if (Math.hypot(tdx, tdy) >= getTrailConfig().emitSpacing) {
        pixiFx.trail(cx, cy, tdx, tdy, variant);
        trailLast = { x: cx, y: cy };
      }
    },
  });
  liveLunges.add(tl);
  if (onWindupStart) tl.call(onWindupStart, undefined, 0); // the wind-up's first frame (the immune shield forms)
  if (aimFrom) {
    // DECOY: lean back away from the FIRST target, then turn onto the Decoy (the same power1.out wind-up, sampled).
    const W = c.windupDur;
    const t0 = (W * DECOY_TURN_MS[0]) / 540, t1 = (W * DECOY_TURN_MS[1]) / 540;
    const turn = ctx.aimTurnDeg ?? 0;
    const proxy = { u: 0 };
    tl.to(proxy, { u: 1, duration: W, ease: 'none', onUpdate: () => {
      const tt = proxy.u * W;
      const g = 1 - (1 - proxy.u) * (1 - proxy.u);
      const k = easeBack(Math.min(1, Math.max(0, (tt - t0) / (t1 - t0))));
      gsap.set(attacker, { x: -aimFrom.dx * c.windupDepth * g, y: -aimFrom.dy * c.windupDepth * g, rotation: aimFrom.tilt * g + turn * k, scale: 1 + (c.windupScale - 1) * g });
    } });
    const onAimTurn = once(ctx.onAimTurn);
    if (onAimTurn) tl.call(onAimTurn, undefined, t0);
  } else {
    tl.to(attacker, { x: -dx * c.windupDepth, y: -dy * c.windupDepth, rotation: leadTilt, scale: c.windupScale, duration: c.windupDur, ease: 'power1.out' }); // wind up, tilt to lead a corner
  }
  if (windupPauseS > 0) {
    if (onRallyPulse) tl.call(onRallyPulse);   // fire the yellow Rally pulse at the top of the wind-up (rally only)…
    if (onWindupBuffs) tl.call(onWindupBuffs);  // …then launch the buff tendrils (pulse → tendril order)…
    tl.to({}, { duration: windupPauseS });      // …then hold the wound-up pose so they read before the strike
  }
  // The Solar Wave goes off as the attacker pulls back (an absolute spot inside the wind-up), and the pose holds only
  // as long as its first Beast needs to light before the strike connects.
  if (onSpreadLaunch) tl.call(onSpreadLaunch, undefined, spreadAtS);
  if (spreadHoldS > 0) tl.to({}, { duration: spreadHoldS });
  if (aimHoldS > 0) tl.to({}, { duration: aimHoldS }); // DECOY: the turned pose holds before the strike
  // HELD WINDUP (Echohorn's forced Fel Spikes spray): PARK at the top of the wind-up. The pause callback advances
  // the beat, so the whole spray (rally pulses + spike volleys + deaths) plays while the attacker holds this
  // pulled-back pose; the caller resumes this timeline when the attacker's own strike finally lands (or kills it
  // if the spray killed the attacker first). Placed AFTER the rally pulse/pause so both pulses read during the hold.
  if (holdAfterWindup) tl.addPause(undefined, onWindupHeld);
  // Flurry (W) extra swing: the wind-up has ended and the strike is about to drive → whoosh the gust here.
  if (flurry) tl.call(() => sfx.flurryLunge());
  // The strike target: late-solved at TWEEN START when the caller provides `resolveStrike` (one measure,
  // cached — GSAP invokes the x and y functions separately), else the build-time offset.
  let solved: { x: number; y: number } | null = null;
  const strikeAt = (): { x: number; y: number } => (solved ??= ctx.resolveStrike?.() ?? strike);
  tl.to(attacker, { x: () => strikeAt().x, y: () => strikeAt().y, rotation: leadTilt, scale: 1, duration: strikeDur, ease: strikeEaseFor(travel) })                 // strike, corner leading, target solved at strike start
    .add(onContact, `-=${c.smackLead}`);                                                                                                                      // contact — the beat advance, smackLead before the strike completes
  // CLEAVE hit-stop: hold the attacker frozen at the contact pose before it recoils, so the blow lands
  // with weight and the gash erupts out of a held frame. An empty tween is the same mechanism the
  // wind-up's rally pause uses — it stays inside this timeline, so it is killed/seekable/speed-scaled
  // with the rest of the swing.
  const hitStopS = Math.max(0, hitStopMs) / 1000;
  if (hitStopS > 0) tl.to({}, { duration: hitStopS });
  // …and then hold again AFTER the impact fires, so a Cleave's slash rakes across a still board before the
  // attacker pulls home. Same empty-tween mechanism; 0 for an ordinary swing, which settles immediately.
  const returnS = Math.max(0, returnDelayMs) / 1000;
  if (returnS > 0) tl.to({}, { duration: returnS });
  tl.to(attacker, { rotation: -Math.sign(leadTilt) * attackerRebound, duration: 0.06, ease: 'power2.out' })                                                 // rotational rebound off the clack (leadTilt 0 → no lead, no rebound)
    .to(attacker, { x: 0, y: 0, rotation: 0, duration: c.settleDur, ease: 'elastic.out(1, 0.45)' });                                                        // settle
  if (onSettle) tl.add(onSettle, `-=${c.settleDur * (1 - SETTLE_CUE_FRACTION)}`); // home in its slot → the shield lets go
  // The impact (smack/FX/recoil) fires at contact + its offset — an ABSOLUTE timeline position so a negative
  // offset lands EARLIER than contact (the smack-lead), clamped to ≥ 0 (can't precede the timeline). It rides
  // this (speed-timeScaled) timeline, so the smack stays killed/seekable with the lunge and scales with speed.
  const contactAt = c.windupDur + windupPauseS + spreadHoldS + aimHoldS + strikeDur - c.smackLead;
  if (onImpact) {
    tl.add(onImpact, Math.max(0, contactAt + hitStopS + impactOffsetMs / 1000)); // waits out the hit-stop
  }
  // The Ward shatter for this exchange fires AT contact (offset 0) so the gold break lands with the smack — the
  // bubble tracks the lunge until here, then pops at the hit instead of drifting off mid-recoil.
  if (onImpactAuras) tl.add(onImpactAuras, Math.max(0, contactAt));
  ctx.onTimeline?.(tl, { releaseS: c.windupDur + windupPauseS + spreadHoldS + aimHoldS, contactS: contactAt });
  tl.timeScale(speed);
  return tl;
}
