/**
 * WHICH BUFFS ARE WARHORN CAPTAIN'S HORN (R-CAPTAIN-HORN-01): the Attack and Health its own Shout gives another minion. A spell or an
 * Ancient's grant that happens to leave it keeps its own effect.
 */
import type { CombatEvent } from '@game/core';
import type { RunState } from '@game/sim';
import { CAPTAIN_ID, hornReadMs } from '../captainHorn/hornTiming';
import { groupBuffCasts, type BuffCast } from './channels/buffCast';
import type { Moment } from './compile';

export const isHorn = (c: BuffCast, cardOf: ReadonlyMap<string, string>): boolean =>
  cardOf.get(c.source) === CAPTAIN_ID && c.attack > 0 && c.health > 0 && c.spellId === undefined && c.label === undefined;

/** Its casts in a fight, one entry per Captain, each Dwarf once with how often it was given to and how much in all. */
export function hornsBySource(casts: readonly BuffCast[], cardOf: ReadonlyMap<string, string>): Map<string, { target: string; count: number; gain: number }[]> {
  const out = new Map<string, { target: string; count: number; gain: number }[]>();
  for (const c of casts) {
    if (!isHorn(c, cardOf)) continue;
    const list = out.get(c.source) ?? [], had = list.find((a) => a.target === c.target), n = c.count ?? 1, gain = c.attack + c.health;
    if (had) { had.count += n; had.gain += gain; } else list.push({ target: c.target, count: n, gain });
    out.set(c.source, list);
  }
  return out;
}

/** How often each Captain Shouts in this stretch of the log: one `shout` line per fire, or its casts when the log has none. */
export function hornFires(events: CombatEvent[], moment: Pick<Moment, 'start' | 'end'>, cardOf: ReadonlyMap<string, string>): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = moment.start; i < moment.end; i++) {
    const e = events[i];
    if (e?.type === 'shout' && !e.eot && cardOf.get(e.target) === CAPTAIN_ID) out.set(e.target, (out.get(e.target) ?? 0) + 1);
  }
  for (const [source, list] of hornsBySource(groupBuffCasts(moment as Moment, events), cardOf)) out.set(source, Math.max(out.get(source) ?? 0, ...list.map((a) => a.count)));
  return out;
}
/** How long (1x) a beat with these Shouts stays up: every Dwarf struck, and the Captain flat again before the next one. */
export const hornBeatMs = (fires: ReadonlyMap<string, number>): number => hornReadMs(Math.max(0, ...fires.values()));

type BuffFx = RunState['recruitBuffFx'][number];
/** Outside a fight: did this Captain's Shout give it? */
export const isHornFx = (e: Pick<BuffFx, 'sourceCardId' | 'sourceUid' | 'shoutFires' | 'ancient' | 'spellId'>): boolean =>
  e.sourceCardId === CAPTAIN_ID && e.sourceUid !== undefined && e.shoutFires !== undefined && e.ancient === undefined && e.spellId === undefined;
