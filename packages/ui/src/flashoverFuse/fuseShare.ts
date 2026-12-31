/**
 * WHICH GAINS ARE FLASHOVER'S FUSE (R-FX-FLASHOVER-FUSE-01), with nothing drawn behind it: what the combat replay and the Shop
 * need to know to hand a gain to the fuse and to hold its number until the fuse ignites.
 */
import { HEALTH_TO_ATTACK_EFFECT, healthToAttackRate } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { isTribe, type BoardCard } from '@game/sim';
import type { CombatEvent } from '@game/core';
import type { BuffCast } from '../choreo/channels/buffCast';
import { fightBodies } from '../fightRoster';

/** Flashover's evolved form, the one card whose passive this is. */
export const FLASHOVER_ID = 'd2_flashover_lit';

const isGiver = (cardId: string | undefined): boolean =>
  !!cardId && (CARD_INDEX[cardId]?.effects ?? []).some((e) => e.do === HEALTH_TO_ATTACK_EFFECT);

/** Is a Flashover (any copy carrying the marker) on this board? */
export const hasFuseGiver = (board: readonly { cardId: string }[]): boolean => board.some((c) => isGiver(c.cardId));

/**
 * COMBAT: every body that is Flashover at some point in this fight (uid). A uid keeps its STARTING card in the replay's
 * lookups, and Flashover is only ever reached by evolving, often mid-fight: read by the starting card alone, the copy that
 * evolved in the fight was still Smolder and its fuse was never lit (R-FX-FLASHOVER-FUSE-03). Before it evolves it gives
 * nothing, so "at some point" is exact.
 */
export function fuseGiversOf(combat: Parameters<typeof fightBodies>[0]): ReadonlySet<string> {
  const givers = new Set<string>();
  for (const b of fightBodies(combat)) if (isGiver(b.cardId)) givers.add(b.uid);
  for (const e of combat.events) if (e.type === 'ascend' && isGiver(e.into)) givers.add(e.target);
  return givers;
}

/** Flashover answering its OWN Health gain: the grant's source and target are the same body, so it is a self-buff in the log. */
export const isOwnFuse = (e: Extract<CombatEvent, { type: 'buff' }>, givers: ReadonlySet<string> | undefined): boolean =>
  givers !== undefined && e.source === e.target && e.from === undefined && !e.ruby && e.attack > 0 && e.health <= 0 && givers.has(e.target);

/**
 * COMBAT: the engine gives a Dragon that gained Health its Attack as one buff from the FIRST Flashover on the side, with the
 * full amount (a Gilded one and a second copy add to it; owner ruling 2026-12-19: one fuse). That buff is Attack only, and its
 * source is that Flashover. A spell that gave the Health stamps its id on it too, so the id does not decide anything here.
 */
export const isFuseCast = (c: BuffCast, givers: ReadonlySet<string>): boolean =>
  givers.has(c.source) && c.attack > 0 && c.health <= 0 && c.label === undefined;

/**
 * THE SHOP: a gain is seen as a board diff around whatever caused it, so Flashover's Attack is folded into the record of the
 * Health that set it off. This is that share, worked out the way `flashoverShopGain` (sim) gives it: a BOARD minion of the
 * marker's tribe, one per Flashover on the board, two for a Gilded one, never more than the Attack the record carries. Also
 * names the Flashover the engine credits (the first on the board). Null when the fuse has nothing to do with this gain.
 */
export function shopFuseShare(
  board: readonly BoardCard[],
  targetUid: string,
  gain: { attack: number; health: number },
): { giverUid: string; attack: number } | null {
  if (!(gain.health > 0) || !(gain.attack > 0)) return null;
  const target = board.find((c) => c.uid === targetUid);
  const giver = board.find((c) => isGiver(c.cardId));
  if (!target || !giver) return null;
  const rate = healthToAttackRate(board, (c) => CARD_INDEX[c.cardId]?.effects ?? [], (tribe) => isTribe(target, tribe as Parameters<typeof isTribe>[1]));
  const attack = Math.min(gain.attack, gain.health * rate);
  return attack > 0 ? { giverUid: giver.uid, attack } : null;
}
