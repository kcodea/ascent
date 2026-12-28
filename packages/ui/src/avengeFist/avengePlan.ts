/**
 * WHOSE AVENGE GOES OFF ON WHICH DEATH (R-FX-AVENGE-FIST-01). The log carries what an Avenge DID (`avenge: true`), a beat or more after the
 * death that filled its tally, often without saying which copy did it, and some of them not at all. The effect starts on the death itself, so this reads the
 * log once per fight and counts as the tally on the card does (`avengeSeen` in `useCombatReplay.ts`): one play per avenger per death that
 * fills it, on both sides. Pure: it reads the log, it never decides an outcome.
 */
import { CARD_INDEX } from '@game/content';
import type { CombatEvent, MinionSnapshot, Side } from '@game/core';

/** `at`: the event it starts on. `fallen`: who is avenged, or null when no death set it off (it was made to go off some other way). */
export interface AvengePlay { at: number; uid: string; fallen: string | null }
interface Body { uid: string; cardId: string; side: Side; base: number; up: boolean }
interface Paid { i: number; card: string; uid: string | null; side: Side | null; seen: boolean }

const needsOf = (cardId: string): number[] =>
  (CARD_INDEX[cardId]?.effects ?? []).filter((e) => e.on === 'avenge').map((e) => Math.max(1, Number((e.params as { count?: number } | undefined)?.count ?? 2)));

export function planAvenges(events: readonly CombatEvent[], initial: { player: readonly MinionSnapshot[]; enemy: readonly MinionSnapshot[] }): AvengePlay[] {
  const paid: Paid[] = [];
  events.forEach((e, i) => {
    if (e.avenge && typeof e.srcCard === 'string') paid.push({ i, card: e.srcCard, uid: 'source' in e && typeof e.source === 'string' ? e.source : null, side: 'side' in e && (e.side === 'player' || e.side === 'enemy') ? e.side : null, seen: false });
  });
  const bodies = new Map<string, Body>(), deaths: Record<Side, number> = { player: 0, enemy: 0 }, out: AvengePlay[] = [];
  const enter = (m: MinionSnapshot, side: Side, base: number): void => { bodies.set(m.uid, { uid: m.uid, cardId: m.cardId, side, base, up: true }); };
  for (const m of initial.player) enter(m, 'player', 0);
  for (const m of initial.enemy) enter(m, 'enemy', 0);
  /** What a death sets off is over by the next ordinary swing (a swing an Avenge itself makes is part of it). */
  const endOf = (from: number): number => { let j = from + 1; while (j < events.length && !(events[j]!.type === 'attack' && !events[j]!.avenge)) j++; return j; };
  const paysFor = (b: Body, p: Paid): boolean => p.card === b.cardId && (p.uid === null || p.uid === b.uid) && (p.side === null || p.side === b.side);
  /** The sides that lost someone since the last ordinary swing. */
  const fell = new Set<Side>();
  let next = 0;
  events.forEach((e, i) => {
    if (e.type === 'attack' && !e.avenge) fell.clear();
    if (e.type === 'death') {
      const dead = bodies.get(e.target);
      if (dead) dead.up = false;
      if (e.side === 'player' || e.side === 'enemy') {
        fell.add(e.side);
        const n = (deaths[e.side] += 1), end = endOf(i);
        for (const b of bodies.values()) {
          if (!b.up || b.side !== e.side) continue;
          const seen = n - b.base;
          if (seen <= 0 || !needsOf(b.cardId).some((need) => seen % need === 0)) continue;
          // Its tally filled, so it goes off, whether or not the log says what it gave (a Ward or a Fodder is not marked as an Avenge's).
          for (const p of paid) if (p.i > i && p.i < end && paysFor(b, p)) p.seen = true;
          out.push({ at: i, uid: b.uid, fallen: e.target });
        }
      }
    } else if (e.type === 'reborn') {
      const b = bodies.get(e.target);
      if (b) { b.up = true; b.base = deaths[b.side]; }
    } else if (e.type === 'ascend') {
      const b = bodies.get(e.target);
      if (b) b.cardId = e.into;
    } else if (e.type === 'summon') enter(e.minion, e.side, deaths[e.side]);
    else if (e.type === 'tagIn') { deaths[e.side] = 0; for (const b of bodies.values()) if (b.side === e.side) b.up = false; for (const m of e.minions) enter(m, e.side, 0); }
    else if (e.type === 'flyIn') for (const m of e.minions) enter(m, e.side, deaths[e.side]);
    // An Avenge that paid with no death filling its tally: something else set it off. It plays from the fist, once for all it does here.
    while (next < paid.length && paid[next]!.i <= i) {
      const p = paid[next++]!;
      if (p.seen) continue;
      const b = p.uid ? bodies.get(p.uid) : [...bodies.values()].find((x) => x.up && paysFor(x, p)), end = endOf(i);
      if (!b?.up || needsOf(b.cardId).length === 0) continue;
      if (e.type === 'improve' && fell.has(b.side)) continue; // a number that grows with every death is not the Avenge going off
      for (const q of paid) if (!q.seen && q.i >= i && q.i < end && paysFor(b, q)) q.seen = true;
      out.push({ at: i, uid: b.uid, fallen: null });
    }
  });
  return out;
}

/** The plays that start in this beat, one per avenger, with everyone it avenges at once. */
export function avengesIn(plan: readonly AvengePlay[], beat: { start: number; end: number }): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const p of plan) {
    if (p.at < beat.start || p.at >= beat.end) continue;
    const had = out.get(p.uid) ?? [];
    if (p.fallen !== null) had.push(p.fallen);
    out.set(p.uid, had);
  }
  return out;
}
