// packages/ui/src/choreo/channels/buffCast.ts
import type { CombatEvent } from '@game/core';
import { CORE_ID, type CoreGift } from '@game/sim';
import { fromImpBuff } from '../impBuffs';
import { isOwnFuse } from '../../flashoverFuse/fuseShare';
import type { Moment } from '../compile';

/** One tendril to fire: a buffer (`source`) empowering another unit (`target`) by the summed delta this moment.
 *
 *  `spellId` is the SPELL that caused the buff, when one did (stamped by the sim on the buff event). It rides
 *  along so the presentation can ask "does this buff have an authored effect of its own?" — a spell's def
 *  REPLACES the stock tendril rather than playing over it, and after on-attack casts began resolving inside
 *  the wind-up there is no moment-level binding left to make that decision with: the moment is the ATTACK's,
 *  and the spell is only visible per-buff (owner report 2026-09-01, Dragonflame "back to casting tendrils"). */
/** `label` = the grant's source LABEL when `from` moved its visible origin onto a body (an Ancient's `trigger`-origin grant):
 *  `source` is then the minion, and the label still names the Ancient (R-FX-ANCIENT-TENDRIL-02). */
/** `imp` = the buff is an "your Imps get +X/+Y" one (R-IMP-GRIN-01): an Imp it lands on shows the grin, not the ribbon. */
/** `count`: how many buffs were summed into this one (2+ only: a spell cast twice in one moment, Sparkscale beside Queen Morro). */
/** `arrived`: the target had only just been summoned, so this is what was waiting for it (an Echo's "summoned Beasts" half, a watcher's
 *  welcome), not the giver's effect going off. */
export interface BuffCast { source: string; target: string; attack: number; health: number; spellId?: string; label?: string; imp?: true; count?: number; arrived?: true; /** Which of the Core's powers gave it. */ core?: CoreGift }

/** The Core's effects, by the factory the log stamps on what they emit (`withEffect`). */
const CORE_GIFT: Readonly<Record<string, CoreGift>> = { rallyBuffAll: 'rally', deathrattleBuffTribe: 'echo', /** recorded before 2026-12-31 */ deathrattleBuffAll: 'echo', scGiveStatsToAdjacent: 'giant' };
const coreGiftOf = (e: CombatEvent): CoreGift | undefined => (e.srcCard === CORE_ID ? CORE_GIFT[e.key?.split(':')[1] ?? ''] : undefined);

/** Where a buff VISIBLY comes from: the body the sim stamped on a label grant (`from`, R-FX-ANCIENT-ORIGIN-01: an
 *  Ancient's grant that starts at the minion that set it off, or at the recipient itself for a self-buff), else its
 *  `source`. Both stock channels read this one answer, so an origin moves a grant between them without a special case. */
export function buffOriginOf(e: Extract<CombatEvent, { type: 'buff' }>): string {
  return e.from ?? e.source;
}

/** Was `uid` summoned right before the event at `i`, with nothing since but what lands on an arrival? */
function justArrived(events: readonly CombatEvent[], i: number, uid: string): boolean {
  for (let j = i - 1; j >= 0 && j > i - 24; j--) {
    const e = events[j]!;
    if (e.type === 'summon') return e.minion.uid === uid;
    if (e.type === 'reborn') return e.target === uid;
    if (e.type === 'attack' || e.type === 'dmg' || e.type === 'death' || e.type === 'tribeAura') return false;
  }
  return false;
}

/** Collect this moment's buff events into per-(source,target) casts, EXCLUDING self-buffs (source === target),
 *  summing repeated buffs to the same pair. Order: first appearance of each (source,target) pair. Pure.
 *  `fuseGivers` (this fight's Flashovers): a Flashover's answer to its own Health gain is a cast too, so its fuse is lit and
 *  timed with the other Dragons' (R-FX-FLASHOVER-FUSE-03). Pass the same set to `groupSelfBuffs`, which then leaves it out. */
export function groupBuffCasts(moment: Moment, events: CombatEvent[], skip?: ReadonlySet<number>, fuseGivers?: ReadonlySet<string>): BuffCast[] {
  const order: string[] = [];
  const byKey = new Map<string, BuffCast>();
  for (let i = moment.start; i < moment.end; i++) {
    const e = events[i];
    if (!e || e.type !== 'buff') continue;
    if (skip?.has(i)) continue; // delivered by its own channel (the Solar Wave, `sunWave/wavePlan.ts`)
    const source = buffOriginOf(e);
    if (source === e.target && !isOwnFuse(e, fuseGivers)) continue; // self-buff: keeps its +N float, no tendril
    if (e.ruby) continue; // a Ruby is TOLD BY THE GEM — see the note above `groupSelfBuffs`
    const core = coreGiftOf(e), key = `${source} ${e.target}${core ? ` ${core}` : ''}`;
    const cur = byKey.get(key);
    const imp = fromImpBuff(e, events);
    if (cur) { cur.attack += e.attack; cur.health += e.health; cur.count = (cur.count ?? 1) + 1; if (imp) cur.imp = true; }
    else {
      const c: BuffCast = { source, target: e.target, attack: e.attack, health: e.health };
      // From the FIRST buff of the pair. Two different spells buffing the same pair in one moment is not a
      // shape the sim produces (a cast's buffs share its step), and taking the first keeps this pure and cheap.
      if (e.spellId !== undefined) c.spellId = e.spellId;
      if (e.from !== undefined) c.label = e.source;
      if (imp) c.imp = true;
      if (core) c.core = core;
      if (justArrived(events, i, e.target)) c.arrived = true;
      byKey.set(key, c); order.push(key);
    }
  }
  return order.map((k) => byKey.get(k)!);
}
