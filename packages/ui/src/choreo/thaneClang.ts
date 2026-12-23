/**
 * WHICH BUFFS ARE LIEUTENANT THANE'S SWING (R-THANE-CLANG-01): Attack he himself gives another minion. A spell or an Ancient's
 * grant that happens to leave him keeps its own effect, and so does anything that gives Health.
 */
import type { CombatEvent } from '@game/core';
import { CLANG, clangPasses } from '../thaneClang/clangDraw';
import { CLANG_READ_MS, THANE_ID } from '../thaneClang/clangTiming';
import { groupBuffCasts, type BuffCast } from './channels/buffCast';
import type { Moment } from './compile';

export const isClang = (c: BuffCast, cardOf: ReadonlyMap<string, string>): boolean =>
  cardOf.get(c.source) === THANE_ID && c.attack > 0 && c.health <= 0 && c.spellId === undefined && c.label === undefined;

/** His casts, one entry per Thane, each ally once with how often it was given to and how much in all. */
export function clangsBySource(casts: readonly BuffCast[], cardOf: ReadonlyMap<string, string>): Map<string, { target: string; count: number; attack: number }[]> {
  const out = new Map<string, { target: string; count: number; attack: number }[]>();
  for (const c of casts) {
    if (!isClang(c, cardOf)) continue;
    const list = out.get(c.source) ?? [], had = list.find((a) => a.target === c.target);
    if (had) { had.count += c.count ?? 1; had.attack += c.attack; } else list.push({ target: c.target, count: c.count ?? 1, attack: c.attack });
    out.set(c.source, list);
  }
  return out;
}

/** The most swings any one Thane makes in this stretch of the log (0: none). */
export function clangSwings(events: CombatEvent[], moment: Pick<Moment, 'start' | 'end'>, cardOf: ReadonlyMap<string, string>): number {
  let most = 0;
  for (const list of clangsBySource(groupBuffCasts(moment as Moment, events), cardOf).values()) most = Math.max(most, 1 + Math.max(...clangPasses(list.map((a) => a.count)).flat()));
  return most;
}
/** How long (1x) a beat that is nothing but his swings stays up. */
export const clangBeatMs = (swings: number): number => (swings > 0 ? CLANG_READ_MS + (swings - 1) * CLANG.gap : 0);
/** A wind-up has room for two swings; each one more holds his strike back this much longer (1x). */
export const clangWindupExtraMs = (swings: number): number => Math.max(0, swings - 2) * CLANG.gap;
