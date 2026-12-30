import { fallLeadMs } from '../freeFall';
import { standingRect } from '../landingSpot';
import { shopTimeout } from './shopHurry';
import type { CombatEvent } from '@game/core';
import type { Moment } from '../choreo/compile';
import { givesRise, risesGivenIn, type RiseGiven } from '../choreo/channels/riseGiven';
import { anchorsForUnits, unitSelector } from './combatAnchors';
import { holdRise, landRise, RISE_HOLD_MAX_MS } from './riseHold';
import { RISE_GIVEN } from '../riseReturn/riseGiven';
import { sendSouls } from '../riseReturn/riseGivenFx';
import { sfx } from '../sfx';

/**
 * A RISE BEING GIVEN (R-FX-RISE-GIVEN-01, owner 2026-11-12: "wired in all the exact same ways as the ward beam and execute
 * beam"; the picture is the owner's "Two Souls Set Out", 2026-12-22, `riseReturn/riseGiven.ts`): two souls leave the giver for each
 * minion it gave Rise to, and that minion's look comes up as they land. `launchRise` is the one way there, for a minion
 * (Mumi, Wolvie, Anubis, Gravewarden, Runic Beetle), a spell, a rune and a hero power (`keywordBeam.ts`) alike.
 *
 *  - An ECHO's giver has just died: its effect leaves from its SLOT a breath after its skull, called from the replay's
 *    death handling (the Ward path's two call sites), never from a body still mid-lunge.
 *  - A LIVING giver (Gravewarden's Start of Combat, an Echo forced by Spots or Echohorn) launches as the beat starts.
 *  - MORE THAN ONE RISE AT ONCE IS A CASCADE (owner 2026-11-12: "any instance of more than one rise being applied at
 *    the same time should be staggered"): each next effect leaves `RISE_GIVEN_GAP_MS` after the one before, and each
 *    dome appears as its own effect lands.
 *  - The souls follow their receiver (`CardFollow`), since the death that fired the Echo collapses the row while they fly.
 */

/** Delay (ms at 1x) from the Echo skull to the first launch, matching the Ward path. */
export const RISE_GIVEN_LAUNCH_DELAY_MS = 400;
/** The gap (ms at 1x) between one Rise leaving and the next, when several are given at once. */
export const RISE_GIVEN_GAP_MS = 180;
/** A cascade rings its sounds on its first few effects only; a board-wide grant (Anubis) is not six stacked copies. */
export const RISE_GIVEN_SOUND_MAX = 3;
/** If the replay's death handling never launches an Echo's grants (ms at 1x from the beat start), launch them anyway. */
export const RISE_GIVEN_FALLBACK_MS = 1400;

type Rect = { left: number; top: number; width: number; height: number };
type Slot = { cx: number; cy: number; w: number; h: number };
const slotRect = (s: Slot): Rect => ({ left: s.cx - s.w / 2, top: s.cy - s.h / 2, width: s.w, height: s.h });

/** Is this grant one the souls travel for: a card that gives Rise gave it (`givesRise`)? */
export function isTravelledRise(g: RiseGiven): boolean {
  return givesRise(g.cardId);
}

/** When the k-th effect of a cascade LEAVES (ms at 1x): `firstMs` for the first, one gap later for each next. */
export function riseLaunchAtMs(k: number, firstMs = 0): number {
  return Math.max(0, firstMs) + Math.max(0, k) * RISE_GIVEN_GAP_MS;
}

/** Where a giver that has since left the board stood (screen px), for a grant that plays in a LATER beat (Anubis). */
const lastSlot = new Map<string, Rect>();
const rememberSlot = (uid: string, r: Rect): void => {
  if (lastSlot.size > 64) lastSlot.clear(); // long past; never grows with a run
  lastSlot.set(uid, r);
};

/**
 * ONE Rise on its way to `target` (R-FX-RISE-GIVEN-01), whoever gives it: its look is held back, two souls leave `from` after `launchAt`
 * ms (at 1x) and the look comes up as they land. The timers are the same whether or not anything can be drawn. `from` is read as the
 * souls leave: a giver may still be landing. `dead`: it is the empty place of a fallen giver.
 */
export function launchRise(
  target: string,
  from: () => Rect | null,
  opts: { speed: number; launchAt: number; sound: boolean; index?: number; dead?: boolean; register: (id: number) => void; onLand?: (() => void) | undefined; /** The Shop's timers (`shopTimeout`). */ later?: typeof shopTimeout },
): void {
  const s = opts.speed > 0 ? opts.speed : 1, index = opts.index ?? 0;
  const lead = Math.min(opts.launchAt, opts.dead ? RISE_GIVEN.dead : RISE_GIVEN.glow);
  const after = (ms: number, f: () => void): void => { if (ms <= 0) f(); else opts.register((opts.later ?? window.setTimeout)(f, ms / s)); };
  holdRise(target, (opts.launchAt + RISE_GIVEN.fly) / s + 50); // safety net; the landing releases it on time
  after(opts.launchAt - lead, () => { sendSouls({ to: () => document.querySelector(unitSelector(target)), from, lead, speed: s, index, dead: opts.dead === true }); });
  after(opts.launchAt, () => {
    if (opts.sound) sfx.riseGiven('leave', index, s);
    after(RISE_GIVEN.fly, () => {
      landRise(target);
      if (opts.sound) sfx.riseGiven('land', index, s);
      opts.onLand?.();
    });
  });
}

/** ONE grant of a minion, in either phase: from `from` (else the giver's live box, else where it last stood). `k`: which of several. */
export function launchRiseGiven(
  g: RiseGiven,
  opts: { speed: number; launchAt: number; sound: boolean; from: Rect | null; k: number; register: (id: number) => void; later?: typeof shopTimeout },
): void {
  if (!isTravelledRise(g)) return;
  launchRise(g.target, () => {
    // A giver still collapsing out of its row is measured where its skull fired, not at its shrinking box.
    const el = document.querySelector(unitSelector(g.source)), live = el && standingRect(el);
    const gone = !el || (el.classList.contains('dying') && !el.classList.contains('rising'));
    return opts.from ?? (gone ? lastSlot.get(g.source) ?? live : live);
  }, { speed: opts.speed, launchAt: opts.launchAt, sound: opts.sound, index: opts.k, dead: g.died, register: opts.register, ...(opts.later ? { later: opts.later } : {}) });
}

/** One cascade: every grant in order, a gap apart, the first after `firstMs`. */
function launchCascade(grants: RiseGiven[], firstMs: number, from: Rect | null, speed: number, register: (id: number) => void): void {
  grants.forEach((g, k) => {
    launchRiseGiven(g, { speed, launchAt: riseLaunchAtMs(k, firstMs), sound: k < RISE_GIVEN_SOUND_MAX, from, k, register });
  });
}

/** Echo grants hidden at beat start and still waiting for their giver's skull: giver uid -> its grants. */
const awaitingSkull = new Map<string, RiseGiven[]>();

/**
 * Beat start in COMBAT: hide every given Rise dome; launch the LIVING givers' effects now as one cascade (an
 * attacker's own grant waits for its Rally pulse, the wind-up's length); leave an Echo's for `launchRisesGiven`.
 */
export function startRisesGiven(
  moment: Moment,
  events: CombatEvent[],
  cardIds: ReadonlyMap<string, string>,
  speed: number,
  register: (id: number) => void,
  attackerUid: string | null,
  windupMs: number,
): void {
  const s = speed > 0 ? speed : 1;
  const given = risesGivenIn(moment, events, cardIds).filter(isTravelledRise);
  const living = given.filter((g) => !g.died);
  living.forEach((g, k) => {
    const first = attackerUid !== null && g.source === attackerUid ? Math.max(0, windupMs) : 0;
    launchRiseGiven(g, { speed, launchAt: riseLaunchAtMs(k, first), sound: k < RISE_GIVEN_SOUND_MAX, from: null, k, register });
  });
  const byGiver = new Map<string, RiseGiven[]>();
  for (const g of given) if (g.died) byGiver.set(g.source, [...(byGiver.get(g.source) ?? []), g]);
  for (const [giver, grants] of byGiver) {
    for (const g of grants) holdRise(g.target, RISE_HOLD_MAX_MS);
    awaitingSkull.set(giver, grants);
    // BACKSTOP: a death the replay's skull handling skipped must still deliver its Rise, not sit hidden.
    register(window.setTimeout(() => {
      if (awaitingSkull.get(giver) !== grants) return;
      awaitingSkull.delete(giver);
      launchCascade(grants, 0, null, speed, register);
    }, RISE_GIVEN_FALLBACK_MS / s));
  }
}

/**
 * The giver's skull just fired at `slot` (layout-frame centre + footprint): launch its Echo's grants from there as
 * one cascade, the first a breath after the skull.
 */
export function launchRisesGiven(
  dyingUid: string,
  slot: Slot,
  moment: Moment,
  events: CombatEvent[],
  cardIds: ReadonlyMap<string, string>,
  speed: number,
  register: (id: number) => void,
): void {
  const from = slotRect(slot);
  rememberSlot(dyingUid, from); // a board-wide grant's later beats (Anubis) launch from here too
  awaitingSkull.delete(dyingUid);
  const given = risesGivenIn(moment, events, cardIds).filter((g) => g.source === dyingUid && g.died && isTravelledRise(g));
  if (given.length) launchCascade(given, RISE_GIVEN_LAUNCH_DELAY_MS, from, speed, register);
}

/**
 * THE SHOP: a Rise given by a minion's own beat (an Echo fired in the Shop, a forced Rally or Start of Combat replay
 * at End of Turn) arrives as a `keywordChanged` on the giver's beat. The beat has already pulsed the giver, so the
 * effect leaves at once; a beat's further grants follow a gap apart. A giver that is not on screen YET (Runic Beetle
 * gives its Rise in the same action that puts it on the board) gets a short wait to mount; one that never appears
 * just shows the Rise with its landing sound. False (the generic flash plays) only when the card gives no Rise.
 */
export const RISE_SHOP_MOUNT_WAIT_MS = 120;
const shopCounts = new Map<string, number>();
export function launchShopRiseGiven(g: Omit<RiseGiven, 'died'>, beatId: string): boolean {
  const grant: RiseGiven = { ...g, died: false };
  if (!isTravelledRise(grant) || g.source === g.target) return false;
  // …and for the giver to land, when it was just played (R-PLAY-FREE-FALL-01).
  const wait = Math.max(anchorsForUnits(g.source, g.target) ? 0 : RISE_SHOP_MOUNT_WAIT_MS, fallLeadMs());
  const key = `${beatId}|${g.source}`;
  if (shopCounts.size > 64) shopCounts.clear(); // beats are long past; never grows with a run
  const k = shopCounts.get(key) ?? 0;
  shopCounts.set(key, k + 1);
  launchRiseGiven(grant, { speed: 1, launchAt: riseLaunchAtMs(k, wait), sound: k < RISE_GIVEN_SOUND_MAX, from: null, k, register: () => {}, later: shopTimeout });
  return true;
}
