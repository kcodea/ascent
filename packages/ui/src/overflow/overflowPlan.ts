/** WHAT SQUATIMUS PAYS OUT IN A FIGHT (R-SQUATIMUS-WRAITHS-01), read off the replay's own events: one `Payout` for each Echo. Pure. */
import type { CombatEvent } from '@game/core';
import type { Moment } from '../choreo/compile';
import { type NoRoom, overflowOf } from '../choreo/overflowBodies';
import { OVERFLOW, slamsFor, SQUATIMUS_ID, waveAt } from './overflowTiming';

export interface PaidBuff { /** Its place in the log. */ i: number; body: number; giver: string; target: string; gain: number }
export interface Payout { echo: number; side: 'player' | 'enemy'; bodies: NoRoom[]; givers: string[]; buffs: PaidBuff[]; /** Its first buff. */ start: number }

/** Every Echo that had no room for a body while a Squatimus stood on that board, in the order they happen. */
export function payoutsOf(events: readonly CombatEvent[], cardIds: ReadonlyMap<string, string>): Payout[] {
  const by = new Map<number, Payout>();
  events.forEach((e, i) => {
    const b = e.type === 'buff' ? overflowOf(e) : undefined;
    if (!b || e.type !== 'buff' || cardIds.get(e.source) !== SQUATIMUS_ID) return;
    let p = by.get(b.echo);
    if (!p) by.set(b.echo, (p = { echo: b.echo, side: b.side, bodies: [], givers: [], buffs: [], start: i }));
    let body = p.bodies.findIndex((x) => x.n === b.n);
    if (body < 0) body = p.bodies.push(b) - 1;
    if (!p.givers.includes(e.source)) p.givers.push(e.source);
    p.buffs.push({ i, body, giver: e.source, target: e.target, gain: Math.max(0, e.attack) + Math.max(0, e.health) });
  });
  return [...by.values()];
}
export const payoutsIn = (l: readonly Payout[], m: { start: number; end: number } | undefined): Payout[] => (m && l.length ? l.filter((p) => p.buffs.some((b) => b.i >= m.start && b.i < m.end)) : []);
/** The payout that begins with this moment, if one does. */
export const payoutFrom = (l: readonly Payout[], m: { start: number; end: number } | undefined): Payout | undefined => (m ? l.find((p) => p.start >= m.start && p.start < m.end) : undefined);

/** How long the bodies wait after the first arrival starts to land: they leap with it. */
export const LEAP_AFTER_ARRIVAL_MS = 80;
/** The Squatimuses paying out in this stretch of the log. */
export function wraithGivers(m: { start: number; end: number }, events: readonly CombatEvent[], cardIds: ReadonlyMap<string, string> | undefined): ReadonlySet<string> {
  const out = new Set<string>();
  for (let i = m.start; i < m.end; i++) { const e = events[i]; if (e?.type === 'buff' && overflowOf(e) && cardIds?.get(e.source) === SQUATIMUS_ID) out.add(e.source); }
  return out;
}

/** One place along a full row, in the effect's own units. */
export const PITCH = 212;
/** When the last number of a payout goes up, for a full row: `playWraiths` measures the real one, this is known before anything is drawn. */
export function payoutLast(p: Payout): number {
  const row = [...new Set(p.buffs.map((b) => b.target))], far = Math.max(0, row.length - 1);
  return Math.max(OVERFLOW.slam, ...slamsFor(p.bodies.length, p.givers.length).map((s) => { const g = Math.max(0, row.indexOf(p.givers[s.giver] ?? '')); return waveAt(s, Math.max(g, far - g) * PITCH); }));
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
