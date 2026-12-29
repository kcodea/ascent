/**
 * The KEYWORD-FIRED channel: which keywords were given or taken INSIDE a moment that something else leads.
 *
 * A `keyword` / `keywordLost` event usually rides somebody else's moment: a Tauntbreaker strips Taunt as it swings, so the
 * strip is absorbed into the swing (`absorbIntoWindup`), and a grant folds into the hit or the death it followed. The
 * bindings at those two kinds (`keyword-gain`, `keyword-lost`) are only read off the event that LEADS a moment, so neither
 * was ever seen there. This scan is per event, like `pummelFired.ts`.
 *
 * The leading event is left out: the `fxDef` row plays that one. So is a grant whose keyword has a travel of its own
 * (Ward, Rise, Execute, Flurry, Critical Strike, Taunt, Rise and Ward): the travel is what shows it.
 */
import type { CombatEvent } from '@game/core';
import type { Moment } from '../compile';

const TRAVELLED = new Set(['DS', 'R', 'V', 'W', 'CR', 'T', 'RW']);

export interface KeywordFired { uid: string; kind: 'keyword' | 'keywordLost' }

/** One entry per minion and direction: losing Taunt and Rise together is one effect, not two on top of each other. */
export function keywordsFiredIn(moment: Pick<Moment, 'start' | 'end' | 'primary'>, events: CombatEvent[]): KeywordFired[] {
  const out: KeywordFired[] = [];
  const lead = moment.primary;
  for (let i = moment.start; i < moment.end; i++) {
    const e = events[i];
    if (!e || (e.type !== 'keyword' && e.type !== 'keywordLost')) continue;
    if (e.type === 'keyword' && TRAVELLED.has(e.keyword)) continue;
    if (lead.type === e.type && lead.target === e.target) continue;
    if (!out.some((k) => k.uid === e.target && k.kind === e.type)) out.push({ uid: e.target, kind: e.type });
  }
  return out;
}
