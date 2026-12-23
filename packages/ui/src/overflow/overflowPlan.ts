/** WHAT AN OVERFLOW PAYS OUT IN A FIGHT (R-SQUATIMUS-WRAITHS-01), read off the replay's own events: one `Payout` for each Echo. Pure. */
import type { CombatEvent } from '@game/core';
import type { Moment } from '../choreo/compile';
import { type NoRoom, overflowGiver, overflowOf } from '../choreo/overflowBodies';
import { isRuneGiver, type Payer, payersOf } from './overflowKind';
import { type Settled, settle } from './payoff';
import { OVERFLOW } from './overflowTiming';

export interface PaidBuff { /** Its place in the log. */ i: number; body: number; giver: string; target: string; gain: number }
export interface Payout { echo: number; side: 'player' | 'enemy'; bodies: NoRoom[]; /** The cards that pay, in the game's own order. */ payers: Payer[]; buffs: PaidBuff[]; /** Its first buff. */ start: number }

/** Every Echo that had no room for a body while a card with a payoff here stood on that board, in the order they happen. */
export function payoutsOf(events: readonly CombatEvent[], cardIds: ReadonlyMap<string, string>): Payout[] {
  const by = new Map<number, { i: number; b: NoRoom; giver: string; to: string; cardId: string | undefined; gain: number }[]>();
  events.forEach((e, i) => {
    const b = e.type === 'buff' ? overflowOf(e) : undefined;
    if (!b || e.type !== 'buff') return;
    const l = by.get(b.echo), g = { i, b, giver: overflowGiver(e, b), to: e.target, cardId: cardIds.get(e.source), gain: Math.max(0, e.attack) + Math.max(0, e.health) };
    if (l) l.push(g); else by.set(b.echo, [g]);
  });
  return [...by].flatMap(([echo, all]): Payout[] => {
    const payers = payersOf(all), ours = all.filter((g) => payers.some((p) => p.uid === g.giver));
    if (ours.length === 0) return [];
    const bodies: NoRoom[] = [];
    const buffs = ours.map((g): PaidBuff => {
      let body = bodies.findIndex((x) => x.n === g.b.n);
      if (body < 0) body = bodies.push(g.b) - 1;
      return { i: g.i, body, giver: g.giver, target: g.to, gain: g.gain };
    });
    return [{ echo, side: ours[0]!.b.side, bodies, payers, buffs, start: ours[0]!.i }];
  });
}
export const settledOf = (p: Payout): Settled => settle(p.bodies.length, p.payers, p.buffs.map((b) => ({ body: b.body, giver: b.giver, to: b.target })));
export const payoutsIn = (l: readonly Payout[], m: { start: number; end: number } | undefined): Payout[] => (m && l.length ? l.filter((p) => p.buffs.some((b) => b.i >= m.start && b.i < m.end)) : []);
/** The payout that begins with this moment, if one does. */
export const payoutFrom = (l: readonly Payout[], m: { start: number; end: number } | undefined): Payout | undefined => (m ? l.find((p) => p.start >= m.start && p.start < m.end) : undefined);

/** How long the bodies wait after the first arrival starts to land: they leap with it. */
export const LEAP_AFTER_ARRIVAL_MS = 80;
/** The cards paying out an Overflow of their own in this stretch of the log. */
export function wraithGivers(m: { start: number; end: number }, events: readonly CombatEvent[], cardIds: ReadonlyMap<string, string> | undefined): ReadonlySet<string> {
  const gifts: { giver: string; cardId: string | undefined; to: string }[] = [];
  for (let i = m.start; i < m.end; i++) { const e = events[i], b = overflowOf(e); if (e?.type === 'buff' && b) gifts.push({ giver: overflowGiver(e, b), cardId: cardIds?.get(e.source), to: e.target }); }
  return new Set(gifts.length ? payersOf(gifts).map((p) => p.uid) : []);
}

/** One place along a full row, in the effect's own units. */
export const PITCH = 212;
/** When the last number of a payout goes up, for a full row: `playWraiths` measures the real one, this is known before anything is drawn. */
export function payoutLast(p: Payout): number {
  const s = settledOf(p), row = [...new Set(p.buffs.filter((b) => s.squats.includes(b.giver)).map((b) => b.target))], far = Math.max(0, row.length - 1);
  const reach = (uid: string): number => { if (isRuneGiver(uid)) return (far + 1) * PITCH; const g = Math.max(0, row.indexOf(uid)); return Math.max(g, far - g) * PITCH; };
  return Math.max(OVERFLOW.slam, ...p.buffs.map((b) => s.at(b.body, b.giver, s.squats.includes(b.giver) ? reach(b.giver) : 0)));
}
/** A swing may already be winding up while the last wave rolls: its hit still comes after the last number. */
const WINDUP_OVERLAP_MS = 240;
/** How long (1x) after the leap the next beat may start: once the last number has gone up, sooner when that is a swing's wind-up or Sylus stirring. */
export const payoutHoldMs = (last: number, next: Moment): number => last + (next.primary.type === 'echoAgain' ? OVERFLOW.readAgain : next.primary.type === 'attack' ? -WINDUP_OVERLAP_MS : OVERFLOW.read);

/** Several payouts can reach a minion on one wave: one step for each moment its number moves, so nothing is lost and nothing ticks twice. */
export function stepsAt(list: readonly { gain: number; atMs: number }[]): { gain: number; atMs: number }[] {
  const out: { gain: number; atMs: number }[] = [];
  for (const s of [...list].sort((a, b) => a.atMs - b.atMs)) { const l = out[out.length - 1]; if (l && s.atMs - l.atMs < 1) l.gain += s.gain; else out.push({ ...s }); }
  return out;
}
