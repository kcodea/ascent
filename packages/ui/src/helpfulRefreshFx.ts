/**
 * SMART REFRESHES (Season 1 rune): the magic that says a Refresh was a helpful one (R-S6-SMART-REFRESH-FX-01).
 *
 * Owner 2026-12-22: "I don't want a text box saying the refresh result. It should just have a magic animation when it
 * occurs that shows it was a helpful refresh". No words: light and sparks burst from the rune's badge, which stays still, as the new row deals in, throws a
 * streak of light at the Shop, and the streak races along the row: every card it passes pops, flashes and throws sparks.
 *
 * Presentation only, and it never blocks a click. One batched read of the row as the comet launches, none per frame.
 */
import { useEffect, useRef, type RefObject } from 'react';
import type { HelpfulRefreshState } from '@game/sim';
import { cardFxScale } from './fx/cardScale';
import { canPlayDefs, playDef } from './fx/playDef';
import { centreOf, nodeOf } from './fx/runeCastFlourish';
import { warbles } from './refreshWarbleSwitch';
import { sfx } from './sfx';

export const HR_RUNE_ID = 's6_rune_smart_refreshes';
/** When the streak leaves the badge: it crosses the row right behind the last card's landing. The owner wants it FAST. */
export const HR_LAUNCH_MS = 290;
/** Badge to the row's near end, then along the row. */
export const HR_FLIGHT_MS = 110;
export const HR_SWEEP_MS = 170;
/** The comet's and the wave's authored flight; `speed` rescales a play to its leg above. */
export const HR_COMET_AUTHORED_MS = 400;

/** The Shop's particle budget is tight as the streak crosses, and would retire each glow for the next. A play
 *  with an `onDone` is never trimmed (`fxBudget.ts`); the wave and the glows are a handful of particles each. */
export const keepPlay = (): void => undefined;

type Point = { x: number; y: number };
export interface TouchedCard { uid: string; at: Point; scale: number; delayMs: number }

/** The row's cards in sweep order, each with the moment the comet crosses it. Starts at the end nearer the badge. */
export function planSweep(cards: readonly { uid: string; x: number; y: number; w: number }[], from: Point): { cards: TouchedCard[]; a: Point; b: Point; w: number } | null {
  if (cards.length === 0) return null;
  const l = [...cards].sort((p, q) => p.x - q.x);
  if (Math.abs(from.x - l[0]!.x) > Math.abs(from.x - l[l.length - 1]!.x)) l.reverse();
  const first = l[0]!, last = l[l.length - 1]!;
  const dir = last.x >= first.x ? 1 : -1;
  const a = { x: first.x - dir * first.w * 0.6, y: first.y };
  const b = { x: last.x + dir * last.w * 0.6, y: last.y };
  const span = Math.max(1, Math.abs(b.x - a.x));
  return { a, b, w: first.w, cards: l.map((c) => ({ uid: c.uid, at: { x: c.x, y: c.y }, scale: cardFxScale(c.w), delayMs: Math.round((Math.abs(c.x - a.x) / span) * HR_SWEEP_MS) })) };
}

/** Where each card RESTS: its layout box in the row, not its rect, which is still mid-flight while the deal runs. */
export function readRow(row: HTMLElement): { uid: string; x: number; y: number; w: number }[] {
  const r = row.getBoundingClientRect();
  const k = row.offsetWidth > 0 ? r.width / row.offsetWidth : 1; // the stage's scale
  return [...row.querySelectorAll<HTMLElement>(':scope > .card[data-uid]')].map((el) => ({
    uid: el.dataset.uid!,
    x: r.left + (el.offsetLeft + el.offsetWidth / 2) * k,
    y: r.top + (el.offsetTop + el.offsetHeight / 2) * k,
    w: el.offsetWidth * k,
  })).filter((c) => c.w > 0);
}

/** Play it over `row`. Returns a cancel that stops what has not started and clears what is on screen. */
export function playHelpfulRefresh(row: HTMLElement): () => void {
  const timers: ReturnType<typeof setTimeout>[] = [];
  const stops: (() => void)[] = [];
  const play = (stop: (() => void) | null): void => { if (stop) stops.push(stop); };
  const later = (ms: number, fn: () => void): void => { timers.push(setTimeout(fn, ms)); };
  const badge = nodeOf(HR_RUNE_ID);
  if (canPlayDefs()) {
    const camera = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const node = centreOf(badge);
    if (node) play(playDef('smart-refresh-wake', { source: node, target: node, cursor: node, camera }));
    later(HR_LAUNCH_MS, () => {
      const plan = planSweep(readRow(row), node ?? { x: 0, y: 0 });
      if (!plan) return;
      const scale = plan.cards[0]!.scale;
      sfx.helpfulRefresh();
      const lead = node ? HR_FLIGHT_MS : 0;
      if (node) play(playDef('smart-refresh-comet', { source: node, target: plan.a, cursor: node, camera }, { scale, speed: HR_COMET_AUTHORED_MS / HR_FLIGHT_MS }));
      later(lead, () => { play(playDef('smart-refresh-sweep', { source: plan.a, target: plan.b, cursor: plan.a, camera }, { scale, speed: HR_COMET_AUTHORED_MS / HR_SWEEP_MS, onDone: keepPlay })); });
      for (const c of plan.cards) later(lead + c.delayMs, () => {
        // A card bought in the meantime has left its slot: nothing to touch there.
        if (!row.querySelector(`:scope > .card[data-uid="${CSS.escape(c.uid)}"]`)) return;
        play(playDef('smart-refresh-glow', { source: c.at, target: c.at, cursor: c.at, camera }, { scale: c.scale, onDone: keepPlay, uids: { source: c.uid, target: c.uid } }));
        play(playDef('smart-refresh-touch', { source: c.at, target: c.at, cursor: c.at, camera }, { scale: c.scale, uids: { source: c.uid, target: c.uid } }));
      });
    });
  }
  return () => { timers.forEach(clearTimeout); stops.forEach((s) => s()); };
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
  useEffect(() => {
    const isNew = n > seen.current;
    seen.current = n;
    if (!isNew || !rowRef.current || warbles(live.current)) return; // the warble trial plays this one itself
    cancel.current?.();
    cancel.current = playHelpfulRefresh(rowRef.current);
  }, [n, rowRef]);
  useEffect(() => () => cancel.current?.(), []);
}
