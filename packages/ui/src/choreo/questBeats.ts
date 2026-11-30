import type { CombatEvent } from '@game/core';

/**
 * A QUEST COMPLETING IS ITS OWN BEAT (owner ask 2026-11-29: "we need a quest complete animation").
 *
 * In the raw log `minionQuestComplete` is a silent rider: it sits beside whatever filled the counter (inside a clash,
 * a buff run or a wind-up) and never forms a beat, so the fight's beats are what they would be without the keyword
 * (`combatBeats.ts` RIDER_TYPES). A rider gets no time, and a completion needs time to read.
 *
 * So the REPLAY's order stages each completion: the event is lifted out of the run it rode in and set down at the
 * next clean boundary, where it compiles to a moment of its own (`MomentKind` `minionQuestComplete`):
 *   - right before the `ascend` of the same minion when its reward is an evolve, so the two play as one sequence
 *     (Quest complete, then evolve) with nothing in between;
 *   - otherwise right before the next swing (or at the end of the fight).
 * A minion that dies before that boundary keeps its silent rider: there is no body left to play it on.
 *
 * Presentation only. The staged event is a COPY (the raw log is never touched, so every other reader of it still
 * sees a rider), and moving it later only delays the "paid" mark the card text reads, never a stat. The counter
 * ticks (`minionQuestProgress`) stay where they are, so the tally still moves on the hit that moved it.
 */
const STAGED = new WeakSet<CombatEvent>();
const CACHE = new WeakMap<readonly CombatEvent[], CombatEvent[]>();

/** Is `e` a Quest completion the replay staged as its own beat? (False for the raw log's silent rider.) */
export function isQuestBeat(e: CombatEvent | undefined): boolean {
  return !!e && STAGED.has(e);
}

type Complete = Extract<CombatEvent, { type: 'minionQuestComplete' }>;

/** Where the completion at `i` is set down: an index into `events` it is inserted BEFORE, or -1 to leave it a rider. */
function boundaryFor(events: readonly CombatEvent[], i: number, target: string): number {
  let swing = -1;
  for (let j = i + 1; j < events.length; j++) {
    const e = events[j]!;
    if (e.type === 'death' && e.target === target) return -1; // no body left to play it on
    if (e.type === 'ascend' && e.target === target && !e.gild) return j; // its evolve: chain into it
    if (e.type !== 'attack' || e.wave !== undefined) continue;
    // Past the next swing only an evolve of this minion could still claim it, and an evolve lands between actions,
    // so it would have shown up before that swing. Stop at the second one.
    if (swing >= 0) break;
    swing = j;
  }
  return swing >= 0 ? swing : events.length;
}

/**
 * The replay order with every Quest completion staged as its own beat. Returns `events` itself when the fight has
 * none. Cached per input array, so the replay's two calls (the event list and the moment list) share the same staged
 * objects.
 */
export function stageQuestBeats(events: CombatEvent[]): CombatEvent[] {
  const hit = CACHE.get(events);
  if (hit) return hit;
  let any = false;
  for (const e of events) if (e.type === 'minionQuestComplete') { any = true; break; }
  if (!any) return events;
  /** insertions[k] = the staged copies set down before `events[k]` (k === events.length: at the end), in log order. */
  const insertions = new Map<number, CombatEvent[]>();
  const lifted = new Set<number>();
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    if (e.type !== 'minionQuestComplete' || e.wave !== undefined) continue;
    const at = boundaryFor(events, i, e.target);
    if (at < 0) continue;
    const staged: Complete = { ...e };
    STAGED.add(staged);
    lifted.add(i);
    const list = insertions.get(at);
    if (list) list.push(staged); else insertions.set(at, [staged]);
  }
  if (lifted.size === 0) { CACHE.set(events, events); return events; }
  const out: CombatEvent[] = [];
  for (let k = 0; k <= events.length; k++) {
    const ins = insertions.get(k);
    if (ins) out.push(...ins);
    if (k < events.length && !lifted.has(k)) out.push(events[k]!);
  }
  CACHE.set(events, out);
  return out;
}

/** The uids whose Quest completes in `[start, end)` as a staged beat, each with whether its evolve is the next event. */
export function questCompletesIn(events: readonly CombatEvent[], start: number, end: number): { uid: string; evolves: boolean }[] {
  const out: { uid: string; evolves: boolean }[] = [];
  for (let i = start; i < end; i++) {
    const e = events[i];
    if (e?.type !== 'minionQuestComplete' || !isQuestBeat(e)) continue;
    const next = events[end]; // a staged completion is set down right before its own evolve
    out.push({ uid: e.target, evolves: next?.type === 'ascend' && next.target === e.target && !next.gild });
  }
  return out;
}
