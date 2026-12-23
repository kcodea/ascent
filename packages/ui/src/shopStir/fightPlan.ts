/**
 * SHOP BUFFS in a fight, when and where (R-SHOP-STIR-02, owner 2026-12-20): always directly above the minion that gives the buff,
 * wherever it stands. Pure.
 */
import type { CombatEvent } from '@game/core';
import { runeShopNoteOf, shopNoteOf } from './shopNote';
import { POP_SWING, repeatGap } from './stirTiming';

export interface PopFire { /** ms at 1x after the first. */ at: number; attack: number; health: number }
export interface PopPlan { uid: string; one: boolean; fires: PopFire[] }

/** The Shop buffs of one beat, one pop-up for each giver. Repeats of a giver's buff play over each other in its own pop-up. */
export function popsIn(events: readonly CombatEvent[], start: number, end: number, mine: (uid: string) => boolean): PopPlan[] {
  const out: PopPlan[] = [];
  for (let i = start; i < end; i++) {
    const rune = runeShopNoteOf(events[i]), n = rune ?? shopNoteOf(events[i]);
    if (!n || (!rune && !mine(n.uid))) continue;
    let p = out.find((q) => q.uid === n.uid && q.one === n.one);
    if (!p) out.push(p = { uid: n.uid, one: n.one, fires: [] });
    p.fires.push({ at: 0, attack: n.attack, health: n.health });
  }
  for (const p of out) p.fires.forEach((f, i) => { f.at = i * repeatGap(p.fires.length); });
  return out;
}

/** How much longer the attacker holds its backswing so the last of its own repeats has played: 0 for a single buff, which the
 *  Rally's own `pauseMs` already covers. */
export function popHoldMs(pops: readonly PopPlan[], attacker: string, windupMs: number, pauseMs: number): number {
  const last = Math.max(-1, ...pops.filter((p) => p.uid === attacker).map((p) => p.fires[p.fires.length - 1]!.at));
  return last < 0 ? 0 : Math.max(0, POP_SWING.at + last + POP_SWING.leave - windupMs - pauseMs);
}

// ───────────────────────────────────────────── where ─────────────────────────────────────────────

/** The pop-up is drawn this much smaller than the cards' own units, so its medallions are a card's own size. */
export const POP_SCALE = 0.87;
/** Units of the pop-up, from its middle: its half width, and how far the word reaches up. */
const HALF = { one: 100, all: 150 } as const, REACH = 66;
/** Card units: how far below an opponent's middle its numbers reach, and the pop-up's height above the giver's middle with room. */
const FOE_CLEAR = 98, RISE = 175;

export interface PopSpot { /** The middle of the pop-up. */ x: number; y: number; /** Where its mist leaves the giver. */ from: { x: number; y: number }; scale: number }
/**
 * `giver`: where it stands (or fell), screen px. `card`: a card's scale (its frame / 190). `foeY`: the middle of the opponent's row,
 * or null with nobody left. `board`: the felt's left and right edge. It is centred over the giver, high enough to clear it but
 * always below the opponents' numbers, and moves sideways only as far as it must to stay on the board.
 */
export function popSpot(giver: { x: number; y: number }, card: number, foeY: number | null, one: boolean, board: { left: number; right: number } | null): PopSpot {
  const scale = card * POP_SCALE, half = (one ? HALF.one : HALF.all) * scale;
  const foe = foeY ?? giver.y - 251 * card; // nobody left over there: where that row stands
  const y = Math.max(giver.y - RISE * card, foe + FOE_CLEAR * card + REACH * scale);
  const x = board && board.right - board.left > half * 2 ? Math.min(board.right - half, Math.max(board.left + half, giver.x)) : giver.x;
  return { x, y, from: { x: giver.x, y: y + 43 * scale }, scale };
}

export interface Rect { x: number; y: number; w: number; h: number }
/** The fight's board art (`playingboard-combat.webp`), as shares of it: the box the edge light covers, and the felt between the rims. */
export const EDGE_BOX: Rect = { x: 860 / 3840, y: 400 / 2143, w: 2140 / 3840, h: 720 / 2143 };
export const FELT = { left: 0.267, right: 0.743 } as const;
/** A card's frame is this much wider than its unit on the fight board (`frameBox`). */
export const CARD_FRAME = 1.2347;
