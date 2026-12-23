import type { CombatEvent } from '@game/core';
import { badgeIdsForCombatFlag } from '@game/content';
import type { Moment } from '../choreo/compile';
import { KEYWORD_BEAM_GAP_MS, KEYWORD_BEAM_SOUND_MAX, launchKeywordBeam, type BeamKeyword } from './keywordBeam';
import { foeRuneSlotPoint, runeSlotPoint, sideHeroPowerPoint } from './keywordOrigin';
import { isAncientProcFlag, ROSSLER_CHARMING_FLAG } from '@game/sim';
import { bankedCastPlayerAnchor } from '../castPreview';
import { bankedCastAnchor } from '../choreo/channels/bankedCast';
import { canPlayDefs } from './playDef';
import { unitSelector } from './combatAnchors';

/**
 * A RUNE GIVES RISE, EXECUTE OR WARD IN COMBAT (R-FX-KEYWORD-ORIGIN-01, owner 2026-11-13: "this same logic should
 * apply from any RUNE slot that applies these effects ... it would tendril from the rune slot itself"). The engine
 * marks a rune's fire with a `questTrigger` on its side and logs the grant with no giving minion (no source, or the
 * receiver named as its own source). Either side's runes: the foe's leave its own rune badge beside its portrait
 * (owner 2026-11-13: "all of these effects should also be reflected on the opponents runes, units and spells").
 *
 * THE FIRE AND ITS GRANT ARE DIFFERENT BEATS (owner report 2026-11-13: Deathtouched Apple "did not show the
 * tendrils"). A `questTrigger` is its own beat, so the first version, which looked for both inside one beat, never
 * matched. They share the engine's `step` instead:
 *  - Rising Graves fires, THEN grants: the grant's beat launches, matched to the fire by step.
 *  - Deathtouched Apple grants inside the death's beat, THEN fires, and its receiver is a body that has not come back
 *    yet. The grant WAITS for that body's return (`reborn`) and leaves a breath after it (owner 2026-11-13: "its
 *    hitting a unit that isnt there, can it resummon and then get the tendril?").
 *  - Rising Graves' second Rise is a later step with no fire of its own: it continues the fire it directly follows.
 */
export type BeamSide = 'player' | 'enemy';
export interface RuneKeywordGrant { kw: BeamKeyword; target: string; flag: string; side: BeamSide }

/** The last rune fire, and where the run of beats that belong to it ends (the next beat may continue it). */
export interface RuneCarry { flag: string; side: BeamSide; end: number }

/** A grant held for its receiver to return to the board. */
export type WaitingGrant = RuneKeywordGrant;
/** Delay (ms at 1x) from a returning body's beat to its beam leaving, so the body is back on the board first. */
export const RUNE_BEAM_AFTER_RETURN_MS = 320;

/** How far (events) a grant and its rune fire may sit apart while sharing a step. */
const STEP_WINDOW = 16;

/** A keyword grant no minion gave: Rise / Execute with no source (or self-named, untinted), a Ward with no giving card. */
function grantOf(e: CombatEvent | undefined): { kw: BeamKeyword; target: string } | null {
  if (!e) return null;
  if (e.type === 'keyword' && (e.keyword === 'R' || e.keyword === 'V') && !e.tint && (e.source === undefined || e.source === e.target)) return { kw: e.keyword, target: e.target };
  // Flurry counts only with NO source: a body that gives itself Flurry (a Start of Combat) names itself.
  if (e.type === 'keyword' && (e.keyword === 'W' || e.keyword === 'CR' || e.keyword === 'T') && e.source === undefined) return { kw: e.keyword, target: e.target };
  // A Ward made RESILIENT names no giver, or the body itself (Bastion).
  if (e.type === 'keyword' && e.keyword === 'RW' && (e.source === undefined || e.source === e.target)) return { kw: 'RW', target: e.target };
  if (e.type === 'shieldUp' && (e as { srcCard?: string }).srcCard === undefined) return { kw: 'DS', target: e.target };
  return null;
}

/** AN ANCIENT or a hero power gave it (Gorun x Genesis, Midas x War, Rossler's Charming): it leaves the hero power button, on either side
 *  (R-RUNE-KEYWORD-GIVEN-01). These flags mark many kinds of fire, so only a grant in the very same step is theirs. */
export const isHeroFire = (flag: string): boolean => flag === ROSSLER_CHARMING_FLAG || isAncientProcFlag(flag);

/** The rune fire (either side's) sharing `step`, within the window around `at` and inside [lo, hi); with none, the hero's. */
function fireWithStep(events: CombatEvent[], at: number, step: number | undefined, lo: number, hi: number): { flag: string; side: BeamSide } | null {
  if (step === undefined) return null;
  let hero: { flag: string; side: BeamSide } | null = null;
  for (let i = Math.max(lo, at - STEP_WINDOW); i < Math.min(hi, at + STEP_WINDOW + 1); i++) {
    const e = events[i];
    if (e?.type !== 'questTrigger' || e.step !== step) continue;
    if (!isHeroFire(e.flag)) return { flag: e.flag, side: e.side };
    hero ??= { flag: e.flag, side: e.side };
  }
  return hero;
}

/** The side of the last fire of `flag` before `at`. */
function fireBefore(events: CombatEvent[], at: number, flag: string): BeamSide | null {
  for (let i = at - 1; i >= Math.max(0, at - STEP_WINDOW); i--) { const e = events[i]; if (e?.type === 'questTrigger' && e.flag === flag) return e.side; }
  return null;
}

/**
 * The rune-given keywords to launch AS THIS BEAT STARTS, and the carry for the next beat.
 *  (a) a grant in this beat whose fire (same step) sits at or before this beat's end, or which continues the carry;
 *  (b) a fire in this beat whose grants (same step) sit BEFORE this beat: they waited for the fire.
 */
export function runeKeywordGrantsIn(
  moment: Moment, events: CombatEvent[], carry: RuneCarry | null, waiting: readonly WaitingGrant[] = [],
): { grants: RuneKeywordGrant[]; returned: RuneKeywordGrant[]; carry: RuneCarry | null; waiting: WaitingGrant[] } {
  const grants: RuneKeywordGrant[] = [];
  // A waiting grant leaves when its receiver's return is in THIS beat.
  const back = new Set<string>();
  for (let i = moment.start; i < moment.end; i++) { const e = events[i]; if (e?.type === 'reborn') back.add(e.target); }
  const returned = waiting.filter((w) => back.has(w.target));
  const stillWaiting: WaitingGrant[] = waiting.filter((w) => !back.has(w.target));
  /** Is `target` a body that died to return and has not returned by `from`? */
  const awaitsReturn = (target: string, grantAt: number, from: number): boolean => {
    let died = false;
    for (let j = Math.max(0, grantAt - STEP_WINDOW); j < grantAt; j++) { const d = events[j]; if (d?.type === 'death' && d.target === target && d.rise) died = true; }
    if (!died) return false;
    for (let j = grantAt; j < from; j++) if (events[j]?.type === 'reborn' && (events[j] as { target: string }).target === target) return false;
    for (let j = from; j < Math.min(events.length, from + 4 * STEP_WINDOW); j++) if (events[j]?.type === 'reborn' && (events[j] as { target: string }).target === target) return true;
    return false;
  };
  let next: RuneCarry | null = null;
  let onlyGrants = true;
  // A body that ARRIVES with a rune's Ward (Undertow): the Ward leaves the badge once the body is on the board.
  for (let i = moment.start; i < moment.end; i++) {
    const e = events[i];
    if (e?.type === 'summon' && e.wardFrom) returned.push({ kw: 'DS', target: e.minion.uid, flag: e.wardFrom, side: e.side });
    else if (e?.type === 'reborn' && e.wardFrom) { const fire = fireBefore(events, i, e.wardFrom); if (fire) returned.push({ kw: 'DS', target: e.target, flag: e.wardFrom, side: fire }); }
  }
  for (let i = moment.start; i < moment.end; i++) {
    const e = events[i];
    if (e?.type === 'questTrigger') {
      if (isHeroFire(e.flag)) continue;
      next = { flag: e.flag, side: e.side, end: moment.end };
      // (b) grants logged before this beat that share the fire's step.
      for (let j = Math.max(0, moment.start - STEP_WINDOW); j < moment.start; j++) {
        const g = grantOf(events[j]);
        if (!g || events[j]!.step !== e.step) continue;
        if (awaitsReturn(g.target, j, moment.end)) stillWaiting.push({ ...g, flag: e.flag, side: e.side });
        else grants.push({ ...g, flag: e.flag, side: e.side });
      }
      continue;
    }
    const g = grantOf(e);
    if (!g) { onlyGrants = false; continue; }
    // (a) its fire is at or before this beat's end (a later fire launches it itself, case b)...
    const fire = fireWithStep(events, i, e!.step, 0, moment.end)
      // ...or it directly continues the previous beat's fire.
      ?? (carry && carry.end === moment.start && fireWithStep(events, i, e!.step, moment.end, events.length) === null ? { flag: carry.flag, side: carry.side } : null);
    if (fire) { grants.push({ ...g, ...fire }); if (!isHeroFire(fire.flag)) next = { ...fire, end: moment.end }; }
  }
  // A beat of nothing but continued grants keeps the carry alive for the one after it.
  if (!next && carry && carry.end === moment.start && onlyGrants && grants.length > 0) next = { flag: carry.flag, side: carry.side, end: moment.end };
  return { grants, returned, carry: next, waiting: stillWaiting };
}

/**
 * A NEXT-COMBAT SPELL GIVES A KEYWORD AS THE FIGHT OPENS (Executioner's Edge: Critical Strike; Last Stand: Rise). The
 * engine logs a `bankedCast` marker for the spell (either side's) and then one `keyword` per minion it lands on. Those
 * grants, for the ones in this beat: the run of keyword events directly behind a marker, with the marker's side.
 */
export function bankedKeywordGrantsIn(moment: Pick<Moment, 'start' | 'end'>, events: readonly CombatEvent[]): Array<{ kw: BeamKeyword; target: string; side: BeamSide }> {
  const out: Array<{ kw: BeamKeyword; target: string; side: BeamSide }> = [];
  for (let i = moment.start; i < moment.end; i++) {
    const e = events[i];
    if (e?.type !== 'keyword' || e.source !== undefined) continue;
    if (e.keyword !== 'R' && e.keyword !== 'V' && e.keyword !== 'W' && e.keyword !== 'CR' && e.keyword !== 'T') continue;
    let j = i - 1;
    while (j >= 0 && events[j]?.type === 'keyword') j--;
    const marker = events[j];
    if (marker?.type === 'bankedCast') out.push({ kw: e.keyword, target: e.target, side: marker.side });
  }
  return out;
}

/**
 * A MINION GIVES ANOTHER MINION TAUNT IN COMBAT (Arena Heckler: "give the minion opposite this Taunt"; owner
 * 2026-11-13). The engine logs the grant with the giver as its source. Those grants in this beat, giver to receiver.
 * Taunt only: a minion-given Rise, Execute or Ward has its own bound path (`riseGivenLaunch.ts` and its twins).
 */
export function minionTauntGrantsIn(moment: Pick<Moment, 'start' | 'end'>, events: readonly CombatEvent[]): Array<{ source: string; target: string }> {
  const out: Array<{ source: string; target: string }> = [];
  for (let i = moment.start; i < moment.end; i++) {
    const e = events[i];
    if (e?.type === 'keyword' && e.keyword === 'T' && e.source !== undefined && e.source !== e.target) out.push({ source: e.source, target: e.target });
  }
  return out;
}

let carry: RuneCarry | null = null;
let waiting: WaitingGrant[] = [];

/** Beat start in COMBAT: each rune-given Rise / Execute / Ward leaves the rune's own slot, a gap apart. */
export function startRuneKeywordBeams(moment: Moment, events: CombatEvent[], speed: number, register: (id: number) => void): void {
  if (moment.start === 0) waiting = []; // a new fight: nothing waits across fights
  const out = runeKeywordGrantsIn(moment, events, carry, waiting);
  carry = out.carry;
  waiting = out.waiting.slice(-8);
  // A banked spell's keyword leaves where its cast card shows (the rune rack, else the hero power slot).
  const banked = canPlayDefs() ? bankedKeywordGrantsIn(moment, events) : [];
  if (banked.length > 0) {
    // The foe's cast card shows mirrored across the screen (`bankedCastAnchor`), so its beam leaves from there.
    const p = bankedCastPlayerAnchor();
    if (p) banked.forEach((g, i) => { const a = bankedCastAnchor(g.side, p, window.innerWidth); launchKeywordBeam(g.kw, { x: a.left + a.width / 2, y: a.top + a.height / 2 }, g.target, { launchAt: i * KEYWORD_BEAM_GAP_MS, speed, sound: i < KEYWORD_BEAM_SOUND_MAX, register }); });
  }
  // A minion's own Taunt grant leaves that minion (read as the beam leaves: it may still be settling into its slot).
  if (canPlayDefs()) {
    minionTauntGrantsIn(moment, events).forEach((g, i) => {
      const giver = (): { x: number; y: number } | null => {
        const r = document.querySelector(unitSelector(g.source))?.getBoundingClientRect();
        return r && (r.width > 0 || r.height > 0) ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
      };
      launchKeywordBeam('T', giver, g.target, { launchAt: i * KEYWORD_BEAM_GAP_MS, speed, sound: i < KEYWORD_BEAM_SOUND_MAX, register });
    });
  }
  if (!canPlayDefs() || (out.grants.length === 0 && out.returned.length === 0)) return;
  let k = 0;
  const ordered = [...out.returned.map((g) => ({ g, first: RUNE_BEAM_AFTER_RETURN_MS })), ...out.grants.map((g) => ({ g, first: 0 }))];
  for (const { g, first } of ordered) {
    let at: { x: number; y: number } | null = isHeroFire(g.flag) ? sideHeroPowerPoint(g.side) : null;
    for (const id of badgeIdsForCombatFlag(g.flag)) { at = g.side === 'enemy' ? foeRuneSlotPoint(id) : runeSlotPoint(id); if (at) break; }
    if (!at) continue; // the flag belongs to something with no slot on screen (a quest): today's cue stands
    if (launchKeywordBeam(g.kw, at, g.target, { launchAt: first + k * KEYWORD_BEAM_GAP_MS, index: k, speed, sound: k < KEYWORD_BEAM_SOUND_MAX, register })) k++;
  }
}
