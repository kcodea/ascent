import type { RiseTint } from '@game/core';
import { playDef } from '../../fx/playDef';
import type { RiseAhead } from '../../riseReturn/riseAhead';
import { breakRise, landRise } from '../../riseReturn/riseFx';
import { wardLost } from '../../fx/wardSnapLive';
import { sfx } from '../../sfx';
import { getRebirthConfig } from '../../rebirthConfig';
import { liveCombatSpeed } from '../../floatConfig';
import { spawnRebirthBurn } from '../../fx/rebirthPillar';

/**
 * Aura channel (choreographer phase 3c) — the single owner of every combat aura burst/break/re-form FX+sfx
 * dispatch, relocated out of `Recruit.tsx`'s old `syncShields` and `useCombatReplay`'s reborn block. The
 * DECISION of when to fire lives in the Score/engine; WHICH auras a unit carries is read off the card's CSS
 * markers (`.dscard` / `.reborncard`) at fire time — both auras are CSS stacks on the card now, with no
 * persistent Pixi bubble, so the DOM marker is the source of truth.
 */

/** A unit DIES while still carrying auras → each explodes in place at the passed `rect`: the Ward bursts
 *  (owner-authored `ward-break-burst`) and a Rise body comes apart in mist (`riseReturn/`, R-FX-RISE-RETURN-01). Both are read off the
 *  dying unit's card markers (`.dscard` / `.reborncard`); a unit can carry both. `ahead`: what the log says comes next (`riseAhead.ts`). */
export function burstDeathAuras(uid: string, rect: { cx: number; cy: number; w: number; h: number } | null = null, speed = 1, ahead?: RiseAhead): void {
  if (!rect || typeof document === 'undefined') return;
  const card = document.querySelector<HTMLElement>(`.unit[data-uid="${uid}"] .card`);
  if (!card) return;
  wardLost(uid); // a Ward still on its way here never lands
  if (card.classList.contains('dscard')) { playDef('ward-break-burst', { target: { x: rect.cx, y: rect.cy } }, { uids: { source: null, target: uid } }); sfx.wardBreak(); }
  if (card.classList.contains('reborncard')) {
    // Ancients × Lord of the Risen: a tinted Rise (War red, Death's regained blue) releases its spirit in its own colour.
    const tint: RiseTint | undefined = card.classList.contains('risetint-red') ? 'red' : card.classList.contains('risetint-blue') ? 'blue' : undefined;
    breakRise(uid, card.closest<HTMLElement>('.unit') ?? card, { tint, speed, rest: { x: rect.cx, y: rect.cy }, ahead });
    sfx.rebornShatter();
  }
  // A REBIRTH body burns away in blue flame, embers hovering in its slot until it returns (owner 2026-09-26).
  if (card.classList.contains('rebirthcard')) spawnRebirthBurn(rect);
}

/** A Ward was consumed → play `ward-break-burst` now + its sound (R-FX-WARD-SNAP-01), at the unit's
 *  `rect` — the persistent bubble is CSS now, so there's no Pixi bubble to read coords from. The anchor is the
 *  caller's (the lunge's `contact` for an attack; the auraBreak cue offset for a non-attack break). `uid` is
 *  the unit that lost the Ward — handed to `playDef` so a `react` layer (if the def ever grows one) knows which
 *  card this is about (see `playDefUids.test.ts`). `from`: where the blow came from, so the shell bursts away from it; with
 *  none it bursts away from the other side of the table. */
export function breakShieldAura(rect: { cx: number; cy: number; w: number; h: number } | null, uid: string | null = null, from: { cx: number; cy: number } | null = null): void {
  if (uid) wardLost(uid);
  if (rect) playDef('ward-break-burst', { ...(from ? { source: { x: from.cx, y: from.cy } } : {}), target: { x: rect.cx, y: rect.cy } }, { uids: { source: null, target: uid } });
  sfx.wardBreak();
}

/** A RESILIENT Ward took its first hit and dropped to a plain Ward (`wardDowngrade`): the orange layer bursts away from the
 *  blow exactly as a Ward does, over the plain Ward the card now wears (R-FX-WARD-SNAP-01), on the same beat a break uses.
 *  `quiet`: a real Ward break in the same exchange already plays the sound. */
export function crackResilientWard(rect: { cx: number; cy: number; w: number; h: number } | null = null, uid: string | null = null, quiet = false, from: { cx: number; cy: number } | null = null): void {
  if (rect) playDef('resilient-ward-burst', { ...(from ? { source: { x: from.cx, y: from.cy } } : {}), target: { x: rect.cx, y: rect.cy } }, { uids: { source: null, target: uid } });
  if (!quiet) sfx.wardCrack();
}

/** A unit is back from its Rise: the landing + its sound, on the frame the body appears whole (R-FX-RISE-RETURN-01). `unit`: the
 *  new body; `died`: the uid it fell under (its own in a fight, another in the Shop); `tint`: the Risen Ancients' red / blue. */
export function reformReborn(unit: HTMLElement | null, died: string, o: { rect?: { cx: number; cy: number } | null; tint?: RiseTint | undefined; speed?: number } = {}): void {
  landRise(unit, { died, tint: o.tint, speed: o.speed, rest: o.rect ? { x: o.rect.cx, y: o.rect.cy } : null });
  sfx.rebornSummon();
}

/** A unit REBIRTHS (the `RB` keyword's full-body return, `reborn { rebirth: true }`): light in the colour of its tribe is drawn in,
 *  opens, and the body steps out of it (`rebirth-flame`, R-FX-COMBAT-LOOKS-01), and the flame whoosh follows `soundOffset` ms later
 *  (gap-gated, so a mass rebirth rings once). It plays on the returning unit's own card (`uid`), or at `rect` when there is none.
 *  Fired at the beat START by the `rebirthFx` cue. */
export function reformRebirth(rect: { cx: number; cy: number; w: number; h: number } | null, uid: string | null): void {
  const c = getRebirthConfig();
  if (rect) playDef('rebirth-flame', { target: { x: rect.cx, y: rect.cy } }, { uids: { source: null, target: uid }, speed: liveCombatSpeed() });
  if (c.soundGain > 0 && rebirthSoundAllowed()) sfx.rebirthFlame(c.soundGain, c.soundOffset);
}
let lastRebirthSoundAt = 0;
function rebirthSoundAllowed(): boolean {
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  if (now - lastRebirthSoundAt < 120) return false;
  lastRebirthSoundAt = now;
  return true;
}
