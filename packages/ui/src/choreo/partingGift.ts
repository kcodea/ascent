/**
 * EVERY TIME JENSEN & FI BLOWS UP WHAT KILLED THEM (R-JENSEN-GIFT-01). The engine already says so: the hit that destroys the killer is
 * stamped with the Echo that dealt it. No such hit (no killer, or it has fallen too) and there is no gift: the game shows what it
 * always did.
 *
 * The blast is a moment of its own, so the killer stands on the board, with its numbers, until it goes off. Presentation only: the
 * same events, in the same order, cut in one more place.
 */
import type { CombatEvent } from '@game/core';
import { ECHO_BURST_MS } from '../grimSkull/skullTiming';
import { GIFT, GIFT_AGAIN_MS, isGiftHit } from '../jensenGift/giftTiming';
import { ECHO_AGAIN } from '../sylusEcho/echoTiming';

/** Where the moment that opens on a gift at `start` ends: after the killer's death. -1 when the death is not right behind it (the
 *  moment is then the ordinary run of results). */
export function giftEnd(events: readonly CombatEvent[], start: number): number {
  const hit = events[start], death = events[start + 1];
  return isGiftHit(hit) && death?.type === 'death' && death.target === hit.target && death.wave === hit.wave ? start + 2 : -1;
}

/** The gift, by identity (it survives the replay's reorders), and what threw it: a death, or a Sylus's repeat. */
const THROWN_BY = new WeakMap<CombatEvent, CombatEvent>();
/** Read off the engine's own order, before the replay moves anything. */
export function noteGiftThrowers(events: readonly CombatEvent[]): void {
  for (let i = 0; i < events.length; i++) {
    const hit = events[i]!;
    if (!isGiftHit(hit) || THROWN_BY.has(hit)) continue;
    for (let k = i - 1; k >= 0; k--) {
      const e = events[k]!;
      if (e.type !== 'echoAgain' && !(e.type === 'death' && e.target !== hit.target)) continue;
      THROWN_BY.set(hit, e);
      break;
    }
  }
}

/** `hit` = the gift, `target` = the killer, `uid` = who throws it, `died` = the death it answers (or the repeat's own, earlier one),
 *  `from` = the event it is thrown on: that death, the repeat, or the killer's return when one gift has destroyed it already. */
export interface Gift { hit: number; target: string; uid: string; died: number; from: number }
const memo = new WeakMap<readonly CombatEvent[], Gift[]>();
export function planGifts(events: readonly CombatEvent[]): readonly Gift[] {
  const had = memo.get(events);
  if (had) return had;
  const out: Gift[] = [];
  for (let hit = 0; hit < events.length; hit++) {
    const e = events[hit]!;
    if (!isGiftHit(e)) continue;
    const by = THROWN_BY.get(e);
    let at = by ? events.lastIndexOf(by, hit) : -1;
    for (let k = hit - 1; at < 0 && k >= 0; k--) { const x = events[k]!; if (x.type === 'echoAgain' || (x.type === 'death' && x.target !== e.target)) at = k; }
    const thrower = events[at];
    if (thrower?.type !== 'echoAgain' && thrower?.type !== 'death') continue;
    let died = at, from = at;
    if (thrower.type === 'echoAgain') while (died > 0 && !(events[died]!.type === 'death' && (events[died] as { target: string }).target === thrower.target)) died--;
    for (let k = at + 1; k < hit; k++) { const x = events[k]!; if (x.type === 'reborn' && x.target === e.target) from = k; }
    out.push({ hit, target: e.target, uid: thrower.target, died, from });
  }
  memo.set(events, out);
  return out;
}

interface Span { start: number; end: number; deathWaitMs?: number }
const inside = (m: Span, i: number): boolean => i >= m.start && i < m.end;
/** The gift this moment is, or undefined. */
export const giftAt = (gifts: readonly Gift[], m: Span | undefined): Gift | undefined => (m && gifts.length ? gifts.find((g) => inside(m, g.hit)) : undefined);
/** The gifts thrown in this moment. */
export const giftsThrownIn = (gifts: readonly Gift[], m: Span): Gift[] => gifts.filter((g) => inside(m, g.from));
/** Does this death throw one? Its place is kept open, and its purple skull keeps the fight's pace. */
export const giftOfDeath = (gifts: readonly Gift[], death: number): boolean => gifts.some((g) => g.died === death);

/** A body that died swinging is pulled home first, and its purple skull goes up there. */
const PULL_HOME_MS = 340;
/** From the start of the moment it is thrown in to the burst of the purple skull (ms at 1x), which is the effect's time 0. */
export function giftLeadMs(g: Gift, events: readonly CombatEvent[], m: Span, diedSwinging: string | null): number {
  const e = events[g.from]!;
  if (e.type === 'echoAgain') return ECHO_AGAIN.payout;
  if (e.type === 'reborn') return GIFT_AGAIN_MS;
  return ECHO_BURST_MS + (g.uid === diedSwinging ? PULL_HOME_MS : m.deathWaitMs ?? 0);
}
/** …and to the blast. */
export const giftHoldMs = (g: Gift, events: readonly CombatEvent[], m: Span, diedSwinging: string | null): number => giftLeadMs(g, events, m, diedSwinging) + GIFT.blow;
