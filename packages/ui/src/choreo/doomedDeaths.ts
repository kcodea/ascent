import type { CombatEvent } from '@game/core';
import { isGiftHit } from '../jensenGift/giftTiming';

/**
 * A BODY ALREADY AT 0 HEALTH DIES BEFORE ANYTHING IS SUMMONED BESIDE IT (R-COMBAT-ROW-CAP-01, Mike's report
 * 2026-12-01: "the start of turn board (usually opponent) will expand beyond 7 minions momentarily before fixing
 * itself").
 *
 * The simulator resolves a volley that drops several bodies to 0 together, then lets the first one's Echo summon
 * BEFORE it logs the others' deaths. Walked in log order, the replay drew the summons beside bodies that were
 * already dead: a full board of 7 grew to 11 for several beats (a Start of Combat volley into a Deathrattle that
 * summons five), then snapped back when the late deaths played.
 *
 * Presentation only (the sim's order is the truth for gameplay): a `death` whose target's LAST touch was a killing
 * `dmg` (`remainingHp <= 0`) moves up to just before the first `summon` on its side that lands after that hit.
 * Conservative: any other event naming the body in between (a heal, a buff, a Ward, a reborn) leaves it where it
 * is. The same in front of Jensen & Fi's blast (R-JENSEN-GIFT-01), which waits for its fuse: whatever the clash already
 * killed falls with it, not after the bang. Hoisted deaths keep their relative order, and their own consequences stay where the sim put them.
 */
export function hoistDoomedDeaths(events: CombatEvent[]): CombatEvent[] {
  if (!events.some((e) => e.type === 'summon' || isGiftHit(e))) return events;
  // death index -> the summon (or blast) index it moves in front of
  const moveTo = new Map<number, number>();
  const lastKill = new Map<string, number>(); // uid -> index of its killing hit, while nothing else has touched it
  const touches = (e: CombatEvent): string[] => {
    const out: string[] = [];
    if (e.type === 'echoAgain') return out; // a marker: it does nothing to the body it names
    const r = e as { target?: unknown };
    if (typeof r.target === 'string') out.push(r.target);
    return out;
  };
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    if (e.type === 'dmg') {
      if (e.remainingHp <= 0) lastKill.set(e.target, i);
      else lastKill.delete(e.target);
      continue;
    }
    if (e.type === 'death') {
      const k = lastKill.get(e.target);
      lastKill.delete(e.target);
      if (k === undefined || e.side === undefined) continue;
      for (let j = k + 1; j < i; j++) {
        const s = events[j]!;
        if ((s.type === 'summon' && s.side === e.side) || (isGiftHit(s) && s.target !== e.target)) { moveTo.set(i, j); break; }
      }
      continue;
    }
    for (const uid of touches(e)) lastKill.delete(uid);
  }
  if (moveTo.size === 0) return events;
  const before = new Map<number, CombatEvent[]>();
  for (const [d, s] of [...moveTo].sort((a, b) => a[0] - b[0])) {
    const list = before.get(s) ?? [];
    list.push(events[d]!);
    before.set(s, list);
  }
  const out: CombatEvent[] = [];
  for (let i = 0; i < events.length; i++) {
    const pre = before.get(i);
    if (pre) out.push(...pre);
    if (!moveTo.has(i)) out.push(events[i]!);
  }
  return out;
}
