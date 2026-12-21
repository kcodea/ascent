import type { CombatEvent } from '@game/core';
import { isDawnclaw as isDawnclawCard } from '../dawnclawWrap/wrapTiming';
import { isQuestBeat } from './questBeats';

/**
 * DAWNCLAW'S CALL REACHES BOTH NEIGHBOURS AT ONCE (R-DAWNCLAW-WRAP-01, owner 2026-12-20: *"the effect needs to happen at the same
 * time for both. Both sides need to happen."*).
 *
 * The engine fires Dawnclaw's Echo neighbour by neighbour: left then right, a Gilded one each twice (L, L, R, R), every fire a
 * counted `shout` followed by what it did. The replay used to give each fire its own moment, one at a time. Here the fires are
 * paired into CALLS (the k-th fire on the left with the k-th on the right), and each call is one moment: the left Shout's
 * consequences, then the right one's, folded on the same frame. A fire Drakko added (`drakko`) is not a call: it follows on from
 * its own Shout's call as its own beat, as before (R-DRAKKO-BEAT-01).
 *
 * Presentation only, like `deferClashBuffs`: the engine's order is untouched, the replay walks a copy. The right Shout of a call
 * (with the events its moment absorbs) is moved up beside the left one, and a later left fire moves after the earlier right one.
 * Only when every pair of events that changes order COMMUTES (`conflicts`), so the folded frame after each call equals the engine
 * once both have fired; otherwise the run keeps the engine's order and each fire is its own call. Running counters that carry an
 * absolute value (a spell count, a meter) are handed out again in their original order, so the count still only goes up.
 *
 * The right Shout of a call is marked (`isJoinedShout`): `compileMoments` and its oracle `buildBeats` keep absorbing across it.
 */

export interface DawnclawCall {
  /** The Dawnclaw. */
  source: string;
  /** The neighbours this call reaches, left first. */
  targets: string[];
  /** Which call of its Echo this is (0: the first; a Gilded Dawnclaw's second call is 1), and how many it makes. */
  index: number;
  count: number;
}

const JOINED = new WeakSet<CombatEvent>();
const CALLS = new WeakMap<CombatEvent, DawnclawCall>();
/** The right-hand Shout of a call, moved up beside the left one: the moment goes on across it. */
export const isJoinedShout = (e: CombatEvent | undefined): boolean => !!e && JOINED.has(e);
/** The call this `shout` opens, when it is the first Shout of one of Dawnclaw's calls. */
export const dawnclawCallOf = (e: CombatEvent | undefined): DawnclawCall | undefined => (e ? CALLS.get(e) : undefined);

/** What a `shout` moment absorbs behind it: `DEFAULT_RULES.absorbIntoWindup` and a narration (copied: compile.ts imports this). */
const ABSORB = new Set<CombatEvent['type']>([
  'buff', 'rally', 'summon', 'reveal', 'improve', 'tribeAura', 'spellcast', 'questTrigger', 'toHand', 'handBuff', 'keyword', 'keywordLost',
  'teamSend', 'bonusGold', 'minionQuestProgress', 'minionQuestComplete', 'runeSequence', 'runeMeter', 'shopSpellTally',
]);
const inHead = (e: CombatEvent): boolean => e.wave === undefined && !isQuestBeat(e) && (ABSORB.has(e.type) || (e.type === 'sc' && !e.cast));
/** Nothing of an Echo run is ever moved across these. */
const BARRIER = new Set<CombatEvent['type']>(['attack', 'death', 'reborn', 'echoAgain', 'tagIn', 'flyIn', 'boardFallen']);

/** Running counters: the event carries the count so far, so the k-th of a key keeps the k-th value. */
function counterKey(e: CombatEvent): string | null {
  switch (e.type) {
    case 'spellcast': return `spellcast|${e.side}`;
    case 'shopSpellTally': return `shopSpellTally|${e.side}`;
    case 'runeMeter': return `runeMeter|${e.side}|${e.flag}`;
    case 'runeSequence': return `runeSequence|${e.side}`;
    case 'minionQuestProgress': return `minionQuestProgress|${e.target}`;
    case 'hpGrant': return `hpGrant|${e.target}`;
    case 'spellProgress': return `spellProgress|${e.target}`;
    default: return null;
  }
}
/** Events that add to a body (or to nothing on the board) and so commute with each other in any order. */
const FREE = new Set<CombatEvent['type']>([
  'buff', 'improve', 'tribeAura', 'questTrigger', 'toHand', 'handBuff', 'bonusGold', 'maxGold', 'teamSend', 'reveal', 'rally', 'shout',
  'shieldUp', 'keywordLost', 'minionQuestComplete', 'spellcast', 'shopSpellTally', 'runeMeter', 'runeSequence', 'minionQuestProgress',
  'hpGrant', 'spellProgress', 'keyword', 'sc',
]);
const touches = (e: CombatEvent): string[] => {
  const r = e as { target?: unknown; minion?: { uid?: unknown }; uid?: unknown };
  const out: string[] = [];
  if (typeof r.target === 'string') out.push(r.target);
  if (typeof r.minion?.uid === 'string') out.push(r.minion.uid);
  if (typeof r.uid === 'string') out.push(r.uid);
  if (e.type === 'heal') for (const h of e.heals) out.push(h.target);
  return out;
};
/** Would swapping these two change what the board shows once both have happened? */
function conflicts(a: CombatEvent, b: CombatEvent): boolean {
  if (a.type === 'summon' && b.type === 'summon') return a.side === b.side; // each one's slot index counts the other
  const ta = touches(a), tb = touches(b);
  const shared = ta.some((u) => tb.includes(u));
  if (!shared) return false;
  const free = (e: CombatEvent): boolean => FREE.has(e.type) && !(e.type === 'sc' && e.setHealth !== undefined) && !(e.type === 'keyword' && e.keyword === 'DS');
  if (a.type === 'summon' || b.type === 'summon') return true; // something done to a body that has not arrived yet
  if (a.type === 'toHand' || b.type === 'toHand') return a.type === 'handBuff' || b.type === 'handBuff';
  return !(free(a) && free(b));
}

type Shout = Extract<CombatEvent, { type: 'shout' }>;
const isShout = (e: CombatEvent | undefined): e is Shout => e?.type === 'shout';

/** The uids that are Dawnclaws, read off the log alone (the replay has no roster): a body summoned as one; the source of a
 *  `shout` its own Echo logged (`srcCard`) that no Shout ever targets (a Dawnclaw has no Shout of its own, while a neighbour
 *  whose Shout fires more Shouts logs those with the same `srcCard`); the source of the first `shout` after Rune of Dawnclaw's
 *  trigger. Ryme fires the same engine effect, so the effect key alone would catch Ryme too. */
const dawnMemo = new WeakMap<readonly CombatEvent[], Set<string>>();
/** Is this uid a Dawnclaw (see above)? */
export const isDawnclaw = (events: readonly CombatEvent[], uid: string): boolean => dawnclawsOf(events).has(uid);
function dawnclawsOf(events: readonly CombatEvent[]): Set<string> {
  const had = dawnMemo.get(events);
  if (had) return had;
  const dawn = new Set<string>(), seen = new Set<string>(), targeted = new Set<string>();
  let rune = false;
  for (const e of events) {
    if (e.type === 'summon' && isDawnclawCard(e.minion.cardId)) dawn.add(e.minion.uid);
    else if (e.type === 'questTrigger' && e.flag === 'runeDawnclaw') rune = true;
    else if (e.type === 'attack') rune = false;
    else if (isShout(e)) {
      targeted.add(e.target);
      if (rune || isDawnclawCard(e.srcCard)) seen.add(e.source);
      rune = false;
    }
  }
  for (const u of seen) if (!targeted.has(u)) dawn.add(u);
  dawnMemo.set(events, dawn);
  return dawn;
}

/** Pair Dawnclaw's fires into calls, in the replay's copy of the log. The same array back when nothing moved. */
export function pairDawnclawCalls(events: CombatEvent[]): CombatEvent[] {
  if (!events.some((e) => isShout(e) && e.source !== e.target)) return events;
  const dawn = dawnclawsOf(events);
  if (dawn.size === 0) return events;
  const isDawn = (e: CombatEvent | undefined): e is Shout => isShout(e) && !e.eot && e.source !== e.target && dawn.has(e.source);
  const out: CombatEvent[] = [];
  let changed = false, i = 0;
  while (i < events.length) {
    const first = events[i]!;
    if (!isDawn(first)) { out.push(first); i++; continue; }
    // THE RUN: this Dawnclaw's fires, one neighbour's then the other's, until anything else happens.
    const fires: number[] = [i];
    const t1 = first.target;
    let t2: string | null = null;
    for (let j = i + 1; j < events.length; j++) {
      const x = events[j]!;
      if (BARRIER.has(x.type)) break;
      if (!isDawn(x) || x.source !== first.source) continue;
      if (x.target === t1 && t2 === null) { fires.push(j); continue; }
      if (t2 === null && x.target !== t1) { t2 = x.target; fires.push(j); continue; }
      if (x.target === t2) { fires.push(j); continue; }
      break; // the left neighbour again: the Echo went off again (Uron, a rune), a new run
    }
    const headEnd = (p: number): number => { let k = p + 1; while (k < events.length && inHead(events[k]!)) k++; return k; };
    const last = fires[fires.length - 1]!, end = headEnd(last);
    const units = fires.map((p, f) => ({ p, head: [p, f === fires.length - 1 ? end : Math.min(headEnd(p), fires[f + 1]!)] as const, end: f === fires.length - 1 ? end : fires[f + 1]! }));
    const callOf = (u: (typeof units)[number]): boolean => !(events[u.p] as { drakko?: string }).drakko;
    const left = units.filter((u) => (events[u.p] as Shout).target === t1), right = units.filter((u) => (events[u.p] as Shout).target !== t1);
    const lc = left.filter(callOf), rc = right.filter(callOf), pairs = Math.min(lc.length, rc.length);
    // The new order, as indices into `events`.
    const order: number[] = [];
    const span = (a: number, b: number): void => { for (let k = a; k < b; k++) order.push(k); };
    const placed = new Set<(typeof units)[number]>();
    const following = (list: typeof units, c: (typeof units)[number]): typeof units => { const at = list.indexOf(c), out2: typeof units = []; for (let k = at + 1; k < list.length && !callOf(list[k]!); k++) out2.push(list[k]!); return out2; };
    for (let k = 0; k < pairs; k++) {
      const L = lc[k]!, Rr = rc[k]!;
      span(L.head[0], L.head[1]); span(Rr.head[0], Rr.head[1]);
      span(L.head[1], L.end); placed.add(L);
      for (const u of following(left, L)) { span(u.p, u.end); placed.add(u); }
      span(Rr.head[1], Rr.end); placed.add(Rr);
      for (const u of following(right, Rr)) { span(u.p, u.end); placed.add(u); }
    }
    for (const u of units) if (!placed.has(u)) span(u.p, u.end);
    // Every pair that changes order must commute, or the run keeps the engine's order.
    let ok = true;
    const pos = new Map(order.map((idx, k) => [idx, k]));
    outer: for (let a = i; a < end && ok; a++) for (let b = a + 1; b < end; b++) {
      if (pos.get(a)! > pos.get(b)! && conflicts(events[a]!, events[b]!)) { ok = false; break outer; }
    }
    const solo = !ok || pairs === 0;
    // The calls: one per pair (its left fire opens it), else one per fire that is not Drakko's.
    type Unit = (typeof units)[number];
    const targetOf = (u: Unit): string => (events[u.p] as Shout).target;
    const calls: { head: Unit; targets: string[] }[] = solo
      ? units.filter(callOf).map((u) => ({ head: u, targets: [targetOf(u)] }))
      : [...lc.slice(0, pairs).map((u) => ({ head: u, targets: [t1, t2!] })), ...[...lc.slice(pairs), ...rc.slice(pairs)].map((u) => ({ head: u, targets: [targetOf(u)] }))];
    calls.sort((x, y) => x.head.p - y.head.p);
    calls.forEach((c, k) => CALLS.set(events[c.head.p]!, { source: first.source, targets: c.targets, index: k, count: calls.length }));
    if (solo) { for (let k = i; k < end; k++) out.push(events[k]!); i = end; continue; }
    for (const u of rc.slice(0, pairs)) JOINED.add(events[u.p]!);
    const moved = order.map((idx) => events[idx]!);
    // Running counters keep their values in the original order.
    const slots = new Map<string, number[]>(), vals = new Map<string, CombatEvent[]>();
    moved.forEach((e, k) => { const key = counterKey(e); if (key) (slots.get(key) ?? slots.set(key, []).get(key)!).push(k); });
    for (let k = i; k < end; k++) { const key = counterKey(events[k]!); if (key) (vals.get(key) ?? vals.set(key, []).get(key)!).push(events[k]!); }
    for (const [key, at] of slots) at.forEach((k, n) => { moved[k] = vals.get(key)![n]!; });
    if (order.some((idx, k) => idx !== i + k)) changed = true;
    out.push(...moved);
    i = end;
  }
  return changed ? out : events;
}

/** The last event of each Dawnclaw's last call in this log, per Dawnclaw: its slot stays open until then (a ghost holds it). */
const lastMemo = new WeakMap<readonly CombatEvent[], Map<string, number>>();
export function lastDawnclawCallOf(events: readonly CombatEvent[]): Map<string, number> {
  const had = lastMemo.get(events);
  if (had) return had;
  const out = new Map<string, number>();
  events.forEach((e, i) => { const c = CALLS.get(e); if (c) out.set(c.source, i); else if (JOINED.has(e) && isShout(e)) out.set(e.source, i); });
  lastMemo.set(events, out);
  return out;
}
