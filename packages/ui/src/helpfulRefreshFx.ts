/**
 * SMART REFRESHES (Season 1 rune): the magic that says a Refresh was a helpful one (R-S6-SMART-REFRESH-FX-01).
 *
 * Owner 2026-12-22: "I don't want a text box saying the refresh result. It should just have a magic animation when it
 * occurs that shows it was a helpful refresh". No words. The picture is `smart-refresh` in `moveFx/looks.ts` (R-FX-BOARD-LOOKS-01):
 * threads from the Refresh button into the cards. `refreshWarble.ts` swaps the cards as they land.
 *
 * Presentation only, and it never blocks a click.
 */
import { useEffect, useRef, type RefObject } from 'react';
import type { HelpfulRefreshState } from '@game/sim';
import { SMART_HIT } from './moveFx/looks';
import { playLook } from './moveFx/moveFx';
import { warbles } from './refreshWarbleSwitch';
import { sfx } from './sfx';

/** When the first thread reaches its card: right behind the last card's landing. The owner wants it FAST. */
export const HR_HIT_MS = 400;
/** When the threads leave the button. */
export const HR_LAUNCH_MS = HR_HIT_MS - SMART_HIT;

/** Send them into these cards of the row (all of it when none are named), nearest the button first. `land` is told that order as the
 *  first one arrives. They leave `source` (Harlan's hero power button, buyoutRefreshFx.ts), else the Refresh button. Returns a cancel that stops what has not started and clears what is on screen. */
export function sendThreads(row: HTMLElement, only: readonly string[] | null, land?: (order: readonly string[]) => void, source?: Element): () => void {
  let stop: (() => void) | null = null, order: string[] = [];
  const launch = setTimeout(() => {
    const cards = [...row.querySelectorAll<HTMLElement>(':scope > .card[data-uid]')].filter((c) => !only || only.includes(c.dataset.uid!));
    const r = (source ?? document.querySelector('.rfbwrap'))?.getBoundingClientRect(), from = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    const far = new Map(cards.map((c) => { const b = c.getBoundingClientRect(); return [c, Math.abs(b.left + b.width / 2 - (from?.x ?? 0))] as const; }));
    cards.sort((a, b) => far.get(a)! - far.get(b)!);
    order = cards.map((c) => c.dataset.uid!);
    if (cards.length === 0) return;
    sfx.helpfulRefresh();
    if (from) stop = playLook('smart-refresh', { from, to: cards.map((card) => ({ x: 0, y: 0, card })) });
  }, HR_LAUNCH_MS);
  const hit = setTimeout(() => { if (order.length) sfx.helpfulRefreshLand(); land?.(order); }, HR_HIT_MS); // one sound for the whole row
  return () => { clearTimeout(launch); clearTimeout(hit); stop?.(); };
}

/** The row on the table came from a helpful Refresh (an ordinary one counts a miss). */
export const isHelpfulDeal = (s: HelpfulRefreshState | undefined): boolean => !!s?.shown && s.misses === 0;

/** Plays when a Refresh turns out helpful. The count it mounted with never plays (a restored run, a screen change). */
export function useHelpfulRefreshFx(state: HelpfulRefreshState | undefined, rowRef: RefObject<HTMLElement>): void {
  const n = state?.shown?.n ?? 0;
  const seen = useRef(n);
  const live = useRef(state);
  live.current = state;
  const cancel = useRef<(() => void) | null>(null);
  const held = !!state;
  useEffect(() => { if (held) sfx.warmHelpfulRefresh(); }, [held]); // decoded before the first helpful one
  useEffect(() => {
    const isNew = n > seen.current;
    seen.current = n;
    if (!isNew || !rowRef.current || warbles(live.current)) return; // the warble plays this one itself
    cancel.current?.();
    cancel.current = sendThreads(rowRef.current, null);
  }, [n, rowRef]);
  useEffect(() => () => cancel.current?.(), []);
}
