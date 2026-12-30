import type { FxAnchors } from './anchors';
import { giverRect, standingRect } from '../landingSpot';
import { anchorsFromRects, type RectLike } from './boardAnchors';

/**
 * REAL screen anchors for a COMBAT MOMENT — the geometry half of the workbench → game bridge.
 *
 * `boardAnchors.ts` answers "where is the board, roughly" for the workbench's real-board preview: first
 * player unit, first opposing unit, sampled on a throttle. This answers the question the game actually
 * asks — "where are THESE two units, right now" — for a specific source/target pair out of a combat event.
 *
 * Selectors are NOT invented here. `unitSelector`'s two combat rows are character-for-character the ones
 * Recruit builds and hands to `useCombatReplay` as its `findEl` (`Recruit.tsx`), i.e. the same element every
 * other combat FX already measures; `.row` is the row class `boardAnchors.ts` already anchors `slot` to.
 * Sharing them is the point: a def-driven effect must land exactly where the hand-written one did. The HAND
 * row is the third alternative (2026-09-15): a `react` layer finds its subject through this selector, and the
 * `hand-buff` cue pops a card IN HAND (`part: "card"`). Document order puts the combat rows before the hand,
 * so a uid briefly rendered in both (a play mid-commit) still resolves to its board body first.
 *
 * The rect → anchors MATH is not duplicated either — `combatAnchorsFromRects` folds a one-ended moment and
 * then delegates to `boardAnchors.ts`'s `anchorsFromRects`, so "unit centre", "slot = x from the unit, y
 * from the row midline" and "camera = viewport centre" have exactly one definition in the codebase.
 *
 * Pure/impure split matches `boardAnchors.ts`: `combatAnchorsFromRects` is total and DOM-free (and unit
 * tested directly); `anchorsForUnits` is the thin DOM read on top.
 *
 * NOT throttled and NOT cached, deliberately — unlike `readBoardAnchors` this is called ONCE per fire (a
 * combat moment), not from a per-frame updater, and the answer is different for every uid pair so a
 * single-slot cache would only ever miss. `playDef` then holds the returned snapshot for the effect's whole
 * life, so a fire costs exactly these few `getBoundingClientRect()` calls and no more. Nothing here polls.
 */

/** The two facing rows a combat unit can live in (mirroring Recruit's `findEl` exactly — see the header),
 *  then the hand row, where a `react` layer's subject may sit (`hand-buff`). */
export const unitSelector = (uid: string): string =>
  `[data-zone="warband"] [data-uid="${uid}"], [data-zone="tavern"] [data-uid="${uid}"], [data-zone="hand"] [data-uid="${uid}"]`;

/** Everything `combatAnchorsFromRects` needs — the DOM read's output, and the only thing separating the
 *  pure math from the browser. */
export interface CombatRects {
  /** The source unit's rect, or `null` for a sourceless moment. */
  source: RectLike | null;
  /** The target unit's rect, or `null` for a targetless moment. */
  target: RectLike | null;
  /** The row containing whichever end is present, used as the `slot` anchor's vertical baseline. Optional —
   *  `slot` degrades to the source unit's own centre without it. */
  row?: RectLike | null;
  viewport: { w: number; h: number };
}

/**
 * PURE: rects → anchors, or `null` when there is nothing usable to anchor to.
 *
 * A one-ended moment still has to land somewhere: plenty of combat events have no source (a sourceless
 * buff, an aura tick) or no target, and `anchorsFromRects` requires both. So the missing end FOLDS onto the
 * present one — `source`, `target` and therefore the whole `travel` arc collapse to that single point,
 * which is the effect playing "on the one unit involved". The alternative, leaving the missing end at the
 * origin, would fling every such effect at the screen's top-left corner. Both ends missing = `null`.
 *
 * A rect that is present but zero-sized (an unlaid-out or hidden element) still yields `null`, via
 * `anchorsFromRects` — a 0×0 rect centres on the top-left corner and reads as a broken FX rather than as
 * "that unit isn't on screen".
 */
export function combatAnchorsFromRects(rects: CombatRects): FxAnchors | null {
  const source = rects.source ?? rects.target;
  const target = rects.target ?? rects.source;
  return anchorsFromRects({ source, target, row: rects.row, viewport: rects.viewport });
}

/**
 * Real screen anchors for a combat moment, read off the live DOM. `null` when the units aren't on screen.
 *
 * The two uid arguments carry different meanings for `null` vs "not found", and the distinction is what
 * makes the result trustworthy:
 *   • a `null` uid = the caller says this moment HAS no such end — it folds onto the other end (above);
 *   • a uid STRING that resolves to nothing = a unit that has died, unmounted, or hasn't rendered yet, so
 *     the caller asked for geometry that does not exist → `null`, and the caller skips the effect cleanly
 *     rather than firing it at the corner of the screen.
 *
 * `cursor` is deliberately absent: a combat moment has no cursor, and `resolveAnchor` already degrades an
 * unstaged anchor to the origin. A def whose layer is cursor-anchored is a workbench-only composition.
 */
export function anchorsForUnits(sourceUid: string | null, targetUid: string | null): FxAnchors | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;
  const sourceEl = sourceUid === null ? null : document.querySelector(unitSelector(sourceUid));
  // A giver sold a moment ago still sends its effect, from where it stood (R-FX-SOLD-PLAYS-ON-01).
  const sourceRect = sourceUid === null ? null : giverRect(sourceUid, sourceEl);
  if (sourceUid !== null && sourceRect === null) return null;
  const targetEl = targetUid === null ? null : document.querySelector(unitSelector(targetUid));
  if (targetUid !== null && targetEl === null) return null;
  // The SOURCE's own row (not a fixed warband/tavern selector): in combat the source may be on either side,
  // and `slot` means "the row midline of the unit the effect belongs to". Falls back to the target's row for
  // a sourceless moment, which is the row that end folded onto.
  const rowEl = (sourceEl ?? targetEl)?.closest('.row') ?? null;
  return combatAnchorsFromRects({
    source: sourceRect,
    target: targetEl && standingRect(targetEl),
    row: rowEl?.getBoundingClientRect() ?? null,
    viewport: { w: window.innerWidth, h: window.innerHeight },
  });
}

/**
 * Anchors from a REMEMBERED source rect to a live target unit: a source that has already left the board (a dying
 * body whose effect fires a beat later, R-RUNE-SPIKE-FX-01's Wildfire spreading out of the enemy that died) still
 * launches from where it stood. Null when the target is not on screen.
 */
export function anchorsFromRectToUnit(source: RectLike, targetUid: string): FxAnchors | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;
  const targetEl = document.querySelector(unitSelector(targetUid));
  if (targetEl === null) return null;
  return combatAnchorsFromRects({
    source,
    target: targetEl.getBoundingClientRect(),
    row: targetEl.closest('.row')?.getBoundingClientRect() ?? null,
    viewport: { w: window.innerWidth, h: window.innerHeight },
  });
}
