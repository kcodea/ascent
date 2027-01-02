import type { CombatEvent } from '@game/core';
import { giverRect } from '../landingSpot';
import { CARD_INDEX } from '@game/content';
import type { Moment } from '../choreo/compile';
import { bindingFor } from '../choreo/bindings';
import { wardsGivenIn, type WardGiven } from '../choreo/channels/wardGiven';
import { anchorsForUnits, combatAnchorsFromRects, unitSelector } from './combatAnchors';
import { defArrivalMs } from './defArrival';
import { getDef } from './fxDefs';
import { canPlayDefs, playDef } from './playDef';
import { holdWard, WARD_HOLD_MAX_MS } from './wardHold';
import { WARD_GATHER_MS, WARD_SEAT_MS, WARD_STAGGER_MS } from './wardSnapClock';
import { noteMelt, wardInFlight, wardLands, wardLeaves, wardSounding } from './wardSnapLive';
import { pixiFx } from '../pixiFx';
import { toScreen } from '../stage';
import { sfx } from '../sfx';

/**
 * "ON WARD GIVEN" in combat (R-FX-WARD-GIVEN-01): an Echo that gives Ward (Lastlight) launches its bound effect from
 * the GIVER'S SLOT, and each Ward forms when that effect lands: the Ward-gained effect (`ward-gain-snap`, the `shieldGain`
 * binding, R-FX-WARD-GAIN-EVERY-01) builds the shell, brings its sound, and hands over to the card's own Ward.
 *
 *  - A DEATH-fired Echo launches from the replay's death handling (both the in-place death and the dying attacker
 *    pulled home) a breath after its skull, never from the beat start: at beat start a dying attacker is still
 *    mid-lunge, which is where the first version fired from (owner report 2026-11-04).
 *  - A FORCED Echo (Spots' Start of Combat, an Echohorn Rally) launches from the LIVING giver as its Wards' beat
 *    starts (`startTravelledWards`).
 *  - Every FIRE is its own volley: a Sylus-multiplied Echo reads beam > Wards, then beam > Wards (owner 2026-11-04),
 *    never every Ward at once. A forced fire is already its own beat (one rally each); a death-fired Echo's procs share
 *    the death's beat, so they are split by the giver's per-fire Ward count.
 */

/** From the Echo skull to the effect (ms at 1x). Its light gathers in the giver first, so the shots themselves leave 400 ms
 *  after the skull, matching Fel Spikes' Echo volley. */
export const WARD_GIVEN_LAUNCH_DELAY_MS = 400 - WARD_GATHER_MS;
/** Pause (ms at 1x) after one fire's Wards arrive before the next fire's effect starts: its shots leave as those Wards seat. */
export const WARD_GIVEN_FIRE_GAP_MS = WARD_SEAT_MS - WARD_GATHER_MS;

/** A Ward travelled to by its giver: bound, and the giver is a known body (dying, or alive for a forced Echo). */
export function isTravelledWard(w: WardGiven): boolean {
  return w.source !== null && !!bindingFor(w.cardId, 'wardGiven');
}

/** The rate for an effect whose waits run on `speed`: a Skip's turbo races the effects' own clock, and `speed` has it in. */
export const fxSpeed = (speed: number): number => Math.max(0.05, speed > 0 ? speed : 1) / (pixiFx.getTimeScale() || 1);

/** Does this effect build the shell itself (`wardSnap`)? Then the card's own Ward waits for it to seat. */
const buildsShell = (defId: string): boolean => getDef(defId)?.layers.some((l) => (l as { primitive?: string }).primitive === 'wardSnap') ?? false;

/**
 * THE WARD-GAINED EFFECT on `target`, in every phase, with its sound. The card's own Ward stays hidden until the effect
 * seats it. `index`: which of a group this is (they start one after another). False when nothing played: the Ward is
 * simply there, and stands down without a word when the Ward is still on its way (its own landing calls this). `own`: the minion gave it to itself (R-FX-WARD-OWN-01): the same look, half as loud.
 */
export function playWardGained(target: string, srcCard: string | null, o: { index?: number; speed?: number; given?: boolean; own?: boolean; sound?: boolean } = {}): boolean {
  if (wardInFlight(target)) return false;
  const b = bindingFor(srcCard, 'shieldGain');
  const own = o.own === true;
  const el = typeof document === 'undefined' ? null : document.querySelector(unitSelector(target));
  const falling = !!el && el.classList.contains('dying') && !el.classList.contains('rising');
  const a = b && !falling ? anchorsForUnits(null, target) : null;
  const speed = o.speed && o.speed > 0 ? o.speed : 1;
  const wait = (o.index ?? 0) * WARD_STAGGER_MS;
  const shell = !!b && !!a && buildsShell(b.def);
  if (shell) holdWard(target, (wait + WARD_SEAT_MS) / speed + 300); // the effect releases it on time; this is the safety net
  // It rides its card by itself (`primitives/wardSnap.ts`): a row closing up, an attacker drawn back in its wind-up, the player's hand.
  const stop = b && a ? playDef(b.def, a, { uids: { source: null, target }, index: o.index ?? 0, gain: b.gain, speed: fxSpeed(speed) }) : null;
  if (!stop || !shell) holdWard(target, 0);
  if (!stop) return false;
  if (o.sound !== false) wardSounding(target, sfx.wardGain({ given: o.given, own, resilient: el?.querySelector('.rwcard') != null || el?.classList.contains('rwcard'), speed, delay: wait }));
  return true;
}

/** THE WARD OF A MINION JUST SOLD melts into light where it was let go (R-FX-WARD-HELD-01). `copy` is the picture of that minion the sale plays
 *  on: its Ward comes off it and is drawn instead. One whose Ward is still forming has none on it, and melts by itself. */
let sales = 0;
export function meltSoldWard(copy: Element | null | undefined, ward: { x: number; y: number; w: number; tilt: number; resilient: boolean } | null | undefined): void {
  if (!copy || !ward || !canPlayDefs()) return;
  const key = `sold-${++sales}`;
  noteMelt(key, ward);
  const at = { x: ward.x, y: ward.y };
  if (playDef('ward-melt', { source: at, target: at, cursor: at }, { uids: { source: null, target: key } })) copy.querySelector('.wardglass')?.remove();
}

/**
 * Where `target` will SETTLE once the giver's slot has collapsed (screen px, x only). The dying card's slot shrinks
 * out of its centred row while the effect flies, so the row's survivors glide toward the gap: a target measured at
 * launch is off by whatever is left of that glide (owner report 2026-11-04, "they shift after lastlight dies").
 * In a centred flex row, removing the slot's remaining footprint moves every unit before it right, and every
 * unit after it left, by half of it. No shift when the giver is gone already, alive, or sits in another row.
 */
export function settledShiftX(dyingEl: Element | null, targetEl: Element): number {
  const row = targetEl.parentElement;
  if (!dyingEl || !row || dyingEl.parentElement !== row || dyingEl === targetEl) return 0;
  const el = dyingEl as HTMLElement;
  if (!el.classList.contains('dying')) return 0; // a forced Echo's giver is alive: nothing collapses
  // Slot held (a Rise body, a Fel Spikes spray): it never collapses while this effect flies.
  if (el.classList.contains('rising') || el.classList.contains('holdecho')) return 0;
  const cs = getComputedStyle(el);
  const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
  const remaining = el.offsetWidth + gap + (parseFloat(cs.marginRight) || 0);
  if (remaining <= 0) return 0;
  const before = (dyingEl.compareDocumentPosition(targetEl) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
  return toScreen(remaining / 2) * (before ? 1 : -1);
}

/** Split one giver's Wards into its fires: by `fire` (a forced Echo's rally) or, for a death, by its per-fire count. */
export function fireGroups(given: WardGiven[], perFire: number): WardGiven[][] {
  if (!given.length) return [];
  if (given.some((w) => w.fire !== undefined)) {
    const by = new Map<number, WardGiven[]>();
    for (const w of given) { const k = w.fire ?? -1; by.set(k, [...(by.get(k) ?? []), w]); }
    return [...by.values()];
  }
  const n = Math.max(1, perFire);
  const out: WardGiven[][] = [];
  for (let i = 0; i < given.length; i += n) out.push(given.slice(i, i + n));
  return out;
}

/** How many Wards one fire of `cardId`'s Echo gives (its `count` param, doubled when golden). */
export function wardsPerFire(cardId: string, golden: boolean): number {
  const eff = CARD_INDEX[cardId]?.effects?.find((f) => f.on === 'onDeath' && f.do === 'deathrattleGrantWardRandom');
  const count = typeof eff?.params?.count === 'number' ? eff.params.count : 2;
  return count * (golden ? 2 : 1);
}

type Slot = { cx: number; cy: number; w: number; h: number };

/**
 * Play each fire's volley in turn from `sourceUid` (at `slot`, or its live rect when null): fire 0 launches after
 * `firstDelayMs`, each later fire once the previous one's Wards have landed plus a short pause. Every target stays
 * hidden from now until its own fire lands. `register` keeps the timers in the combat-lifetime registry so a seek /
 * reset cancels them (a cancelled hold still expires on its own).
 */
function playFires(sourceUid: string, slot: Slot | null, groups: WardGiven[][], firstDelayMs: number, speed: number, register: (id: number) => void): void {
  const s = speed > 0 ? speed : 1;
  const cardId = groups[0]?.[0]?.cardId ?? null;
  const b = bindingFor(cardId, 'wardGiven');
  const arrive = b ? defArrivalMs(getDef(b.def)) : 0;
  const step = arrive + (Math.max(1, ...groups.map((g) => g.length)) - 1) * WARD_STAGGER_MS + WARD_GIVEN_FIRE_GAP_MS;
  groups.forEach((group, g) => {
    const launchAt = firstDelayMs + g * step;
    group.forEach((w, k) => {
      const at = launchAt + k * WARD_STAGGER_MS;
      holdWard(w.target, (at + arrive) / s + 50); // safety net; the landing takes over on time
      const flight = wardLeaves(w.target, (at + arrive) / s);
      const land = (): void => { if (wardLands(w.target, flight)) playWardGained(w.target, w.cardId, { given: true, speed: s }); };
      register(window.setTimeout(() => {
        const giver = document.querySelector(unitSelector(sourceUid));
        const source = slot
          ? { left: slot.cx - slot.w / 2, top: slot.cy - slot.h / 2, width: slot.w, height: slot.h }
          : giverRect(sourceUid, giver);
        const tEl = document.querySelector(unitSelector(w.target));
        let target: { left: number; top: number; width: number; height: number } | null = null;
        if (tEl) {
          const r = tEl.getBoundingClientRect();
          // Aim where the target ENDS UP, not where it is mid-glide into the giver's gap.
          target = { left: r.left + settledShiftX(giver, tEl), top: r.top, width: r.width, height: r.height };
        }
        const anchors = b && source && target
          ? combatAnchorsFromRects({ source, target, row: null, viewport: { w: window.innerWidth, h: window.innerHeight } })
          : null;
        if (!b || !anchors) { land(); return; }
        playDef(b.def, anchors, { uids: { source: sourceUid, target: w.target }, index: 0, gain: b.gain, speed: fxSpeed(s) });
        if (arrive > 0) sfx.wardWhoosh(s, WARD_GATHER_MS);
        if (arrive <= 0) land(); else register(window.setTimeout(land, arrive / s));
      }, at / s));
    });
  });
}

/**
 * Beat start: hide every DEATH-fired travelled Ward until its launch (below) lands it, and launch every FORCED one
 * now, from its living giver, one fire after another.
 */
export function startTravelledWards(
  moment: Moment,
  events: CombatEvent[],
  cardIds: ReadonlyMap<string, string>,
  speed: number,
  register: (id: number) => void,
): void {
  if (!canPlayDefs()) return;
  const forced = new Map<string, WardGiven[]>();
  const given = wardsGivenIn(moment, events, cardIds).filter(isTravelledWard);
  // Every other Ward gained in this beat forms where it is: hidden from this first frame, or it would show whole and then
  // build itself. The effect (`playWardGained`, off the beat's own cues) takes the hold over.
  let k = 0;
  for (let i = moment.start; i < moment.end; i++) {
    const e = events[i];
    if (e?.type !== 'shieldUp' || given.some((w) => w.target === e.target)) continue;
    const b = bindingFor(typeof e.srcCard === 'string' ? e.srcCard : null, 'shieldGain');
    if (b && buildsShell(b.def)) holdWard(e.target, (k * WARD_STAGGER_MS + WARD_SEAT_MS) / (speed > 0 ? speed : 1) + 300);
    k++;
  }
  for (const w of given) {
    if (w.forced) forced.set(w.source!, [...(forced.get(w.source!) ?? []), w]);
    else holdWard(w.target, WARD_HOLD_MAX_MS);
  }
  for (const [src, given] of forced) playFires(src, null, fireGroups(given, 1), 0, speed, register);
}

/**
 * The giver's skull just fired at `slot` (layout-frame centre + footprint): schedule each fire's Wards, the first a
 * breath after the skull. `golden` reads the giver's gild (it doubles the Wards per fire).
 */
export function launchWardsGiven(
  dyingUid: string,
  slot: Slot,
  moment: Moment,
  events: CombatEvent[],
  cardIds: ReadonlyMap<string, string>,
  speed: number,
  register: (id: number) => void,
  golden = false,
): void {
  if (!canPlayDefs()) return;
  const given = wardsGivenIn(moment, events, cardIds).filter((w) => w.source === dyingUid && !w.forced && isTravelledWard(w));
  if (!given.length) return;
  playFires(dyingUid, slot, fireGroups(given, wardsPerFire(given[0]!.cardId, golden)), WARD_GIVEN_LAUNCH_DELAY_MS, speed, register);
}
