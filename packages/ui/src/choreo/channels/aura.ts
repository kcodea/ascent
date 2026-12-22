import type { RiseTint } from '@game/core';
import { playDef } from '../../fx/playDef';
import type { RiseAhead } from '../../riseReturn/riseAhead';
import { breakRise, landRise } from '../../riseReturn/riseFx';
import { sfx } from '../../sfx';
import { getRebirthConfig, rebirthPalette } from '../../rebirthConfig';
import { pillarHostFor, spawnRebirthBurn, spawnRebirthPillar } from '../../fx/rebirthPillar';

/**
 * Aura channel (choreographer phase 3c) — the single owner of every combat aura burst/break/re-form FX+sfx
 * dispatch, relocated out of `Recruit.tsx`'s old `syncShields` and `useCombatReplay`'s reborn block. The
 * DECISION of when to fire lives in the Score/engine; WHICH auras a unit carries is read off the card's CSS
 * markers (`.dscard` / `.reborncard`) at fire time — both auras are CSS stacks on the card now, with no
 * persistent Pixi bubble, so the DOM marker is the source of truth.
 */

/** A unit DIES while still carrying auras → each explodes in place at the passed `rect`: the Ward bursts
 *  (owner-authored `ward-lost-blast`) and a Rise body comes apart in mist (`riseReturn/`, R-FX-RISE-RETURN-01). Both are read off the
 *  dying unit's card markers (`.dscard` / `.reborncard`); a unit can carry both. `ahead`: what the log says comes next (`riseAhead.ts`). The Ward SOUND
 *  (`sfx.shieldBreak`) is unchanged — only its visual moved from the `shatterAt` shard-burst to the def. */
export function burstDeathAuras(uid: string, rect: { cx: number; cy: number; w: number; h: number } | null = null, speed = 1, ahead?: RiseAhead): void {
  if (!rect || typeof document === 'undefined') return;
  const card = document.querySelector<HTMLElement>(`.unit[data-uid="${uid}"] .card`);
  if (!card) return;
  if (card.classList.contains('dscard')) { playDef('ward-lost-blast', { target: { x: rect.cx, y: rect.cy } }, { uids: { source: null, target: uid } }); sfx.shieldBreak(); }
  if (card.classList.contains('reborncard')) {
    // Ancients × Lord of the Risen: a tinted Rise (War red, Death's regained blue) releases its spirit in its own colour.
    const tint: RiseTint | undefined = card.classList.contains('risetint-red') ? 'red' : card.classList.contains('risetint-blue') ? 'blue' : undefined;
    breakRise(uid, card.closest<HTMLElement>('.unit') ?? card, { tint, speed, rest: { x: rect.cx, y: rect.cy }, ahead });
    sfx.rebornShatter();
  }
  // A REBIRTH body burns away in blue flame, embers hovering in its slot until it returns (owner 2026-09-26).
  if (card.classList.contains('rebirthcard')) spawnRebirthBurn(rect);
}

/** A Ward was consumed → play `ward-lost-blast` now + the unchanged `sfx.shieldBreak` sound, at the unit's
 *  `rect` — the persistent bubble is CSS now, so there's no Pixi bubble to read coords from. The anchor is the
 *  caller's (the lunge's `contact` for an attack; the auraBreak cue offset for a non-attack break). `uid` is
 *  the unit that lost the Ward — handed to `playDef` so a `react` layer (if the def ever grows one) knows which
 *  card this is about (see `playDefUids.test.ts`). Owner ask 2026-09-09: the def replaced the old `shatterAt`
 *  gold-shard burst; the sound stays. */
export function breakShieldAura(rect: { cx: number; cy: number; w: number; h: number } | null, uid: string | null = null): void {
  if (rect) playDef('ward-lost-blast', { target: { x: rect.cx, y: rect.cy } }, { uids: { source: null, target: uid } });
  sfx.shieldBreak();
}

/** A RESILIENT Ward took its first hit and dropped to a plain Ward (`wardDowngrade`). The shell shatter itself is the
 *  card's own one-shot (`WardGlass` in Card.tsx: flash, outline kick, six angular shards, as the frame drops `RW`);
 *  this adds the `resilient-ward-shatter` spark burst off the shell's edge at the unit's `rect` (owner 2026-09-26,
 *  "a burst/shatter effect ... really clean") and the Ward-break sound (unless `quiet`), on the same beat the Ward break uses. */
export function crackResilientWard(rect: { cx: number; cy: number; w: number; h: number } | null = null, uid: string | null = null, quiet = false): void {
  if (rect) playDef('resilient-ward-shatter', { target: { x: rect.cx, y: rect.cy } }, { uids: { source: null, target: uid }, scale: rect.w / 120 });
  if (!quiet) sfx.shieldBreak(); // `quiet`: a real Ward break in the same exchange already plays the sound
}

/** A unit is back from its Rise: the landing + its sound, on the frame the body appears whole (R-FX-RISE-RETURN-01). `unit`: the
 *  new body; `died`: the uid it fell under (its own in a fight, another in the Shop); `tint`: the Risen Ancients' red / blue. */
export function reformReborn(unit: HTMLElement | null, died: string, o: { rect?: { cx: number; cy: number } | null; tint?: RiseTint | undefined; speed?: number } = {}): void {
  landRise(unit, { died, tint: o.tint, speed: o.speed, rest: o.rect ? { x: o.rect.cx, y: o.rect.cy } : null });
  sfx.rebornSummon();
}

/** A unit REBIRTHS (the `RB` keyword's full-body return, `reborn { rebirth: true }`) → its phoenix moment in blue
 *  and white fire (owner 2026-09-25; made loud 2026-09-26, "its not noticeable"): the one-shot `rebirth-flame`
 *  column erupts from the slot, recoloured to the 🔥 tuner's flame colours, sized by `burstScale` and stretched by
 *  `burstTime`; the flame whoosh follows `soundOffset` ms later (gap-gated, so a mass rebirth rings once). The unit's
 *  own re-form out of the fire is CSS (`.unit.rebirthing`), started by the same beat, and the pillar of fire it
 *  rises from is `fx/rebirthPillar.ts` (hosted on the unit, or `host` when a caller passes one). Fired at the beat START by the
 *  `rebirthFx` cue. `uid` is the returning unit.
 *
 *  SIZE: the rect is measured at beat start, while the re-entering slot is still expanding from zero WIDTH
 *  (`summonexpand`) — sizing off `w` made the first burst near-invisible. The height is stable, so the burst sizes
 *  off it (a card is ~0.75 as wide as it is tall). */
export function reformRebirth(rect: { cx: number; cy: number; w: number; h: number } | null, uid: string | null, host: HTMLElement | null = null): void {
  const c = getRebirthConfig();
  spawnRebirthPillar(host ?? pillarHostFor(uid), rect);
  if (rect) {
    const cardW = Math.max(rect.w, rect.h * 0.75);
    playDef('rebirth-flame', { target: { x: rect.cx, y: rect.cy } }, {
      uids: { source: null, target: uid },
      scale: c.burstScale * (cardW / 180),
      time: c.burstTime,
      recolor: rebirthPalette(c),
    });
  }
  if (c.soundGain > 0 && rebirthSoundAllowed()) sfx.rebirthFlame(c.soundGain, c.soundOffset);
}
let lastRebirthSoundAt = 0;
function rebirthSoundAllowed(): boolean {
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  if (now - lastRebirthSoundAt < 120) return false;
  lastRebirthSoundAt = now;
  return true;
}
