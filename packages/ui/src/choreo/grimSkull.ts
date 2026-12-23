/**
 * EVERY TIME A GRIM'S ECHO GOES OFF IN A FIGHT (R-GRIM-SKULL-01). The log already says so: each one is its own Beast `tribeAura`,
 * with or without a Beast to give to, followed by the buffs that leave him. His gift to a Beast that arrives later is a lone buff
 * with no `tribeAura` before it, so it is not one of these and keeps its ribbon.
 */
import type { CombatEvent } from '@game/core';
import { ECHO_BURST_MS, isGrim, SKULL, SKULL_EMPTY_MS, SKULL_READ_MS } from '../grimSkull/skullTiming';
import type { Moment } from './compile';

export interface GrimGain { i: number; target: string; gain: number }
/** `at` = the `tribeAura`, `last` = the last event of it, `died` = the death it answers (undefined: he is alive), `again` = the Sylus
 *  repeat it belongs to. */
export interface GrimFire { at: number; last: number; uid: string; died?: number; again?: number; gains: GrimGain[] }

const memo = new WeakMap<readonly CombatEvent[], GrimFire[]>();
/** The fight's plan once it has been worked out (the frame fold has no card index of its own). */
export const grimFiresOf = (events: readonly CombatEvent[]): readonly GrimFire[] => memo.get(events) ?? [];

/** Something else has happened: what follows is not this Echo's any more. */
const ENDS = new Set<CombatEvent['type']>(['tribeAura', 'attack', 'dmg', 'death', 'summon', 'reborn', 'rally', 'tagIn', 'echoAgain']);

export function planGrimFires(events: readonly CombatEvent[], cardOf: ReadonlyMap<string, string>, sideOf?: ReadonlyMap<string, string>): GrimFire[] {
  const had = memo.get(events);
  if (had) return had;
  const out: GrimFire[] = [];
  const isGrimUid = (uid: string | undefined): boolean => uid !== undefined && isGrim(cardOf.get(uid));
  const dead = new Map<string, number>(), answered = new Set<string>(); // fallen Grims, and those whose Echo has gone off since
  events.forEach((e, at) => {
    if (e.type === 'death') { if (isGrimUid(e.target)) { dead.set(e.target, at); answered.delete(e.target); } return; }
    if (e.type === 'reborn') { dead.delete(e.target); return; }
    if (e.type !== 'tribeAura' || e.tribe !== 'beast') return;
    const gains: GrimGain[] = [];
    let uid: string | null = null;
    let k = at - 1; // a Sylus says whose Echo he makes go off again; a Rally that set the Echo off is logged again in between
    while (events[k]?.type === 'rally') k--;
    const ring = events[k], named = ring?.type === 'echoAgain' && isGrimUid(ring.target) ? ring.target : null;
    for (let i = at + 1; i < events.length && !ENDS.has(events[i]!.type); i++) {
      const b = events[i]!;
      if (b.type !== 'buff' || !isGrimUid(b.source) || (uid !== null && b.source !== uid)) continue;
      uid = b.source;
      gains.push({ i, target: b.target, gain: Math.max(0, b.attack) + Math.max(0, b.health) });
    }
    if (uid === null && isGrim(e.srcCard)) { // no Beast to give to, so he has fallen (alive, he is one himself): which Grim?
      const mine = named !== null ? [named] : [...dead.keys()].filter((u) => !sideOf || sideOf.get(u) === e.side);
      uid = mine.find((u) => !answered.has(u)) ?? mine[mine.length - 1] ?? null;
    }
    if (uid === null) return;
    answered.add(uid);
    const died = dead.get(uid);
    out.push({ at, last: gains.length ? gains[gains.length - 1]!.i : at, uid, gains, ...(died !== undefined ? { died } : {}), ...(named === uid ? { again: k } : {}) });
  });
  memo.set(events, out);
  return out;
}

type Span = Pick<Moment, 'start' | 'end'>;
const inside = (m: Span, i: number): boolean => i >= m.start && i < m.end;
/** The Echoes that go off in this stretch of the log. */
export const firesIn = (fires: readonly GrimFire[], m: Span): GrimFire[] => fires.filter((f) => inside(m, f.at));
/** The buffs here that the skull delivers: every stock cue leaves them alone. */
export function grimBuffsIn(fires: readonly GrimFire[], m: Span): Set<number> {
  const out = new Set<number>();
  for (const f of fires) for (const g of f.gains) if (inside(m, g.i)) out.add(g.i);
  return out;
}
/** Will this death's Echo go off? His slot is kept, and his card waits for the purple skull. */
export const echoOfDeath = (fires: readonly GrimFire[], death: number): boolean => fires.some((f) => f.died === death);

/** A body that died swinging is pulled home first, and its purple skull goes up there. */
const PULL_HOME_MS = 340;
/**
 * The beat clock around his Echo (ms at 1x). `exact` replaces the usual wait before `next`, `floor` is the least it may be.
 *   his death          -> the mask      : the purple skull, to its burst
 *   the mask           -> the numbers   : up to the break (the shards land `SKULL.hit` after the burst, timed off the effect)
 *   the numbers        -> whatever next : until they have been read
 *   a Sylus's ring     -> the mask      : at once, though the Rally that set the Echo off is told again in between
 */
export function grimHold(fires: readonly GrimFire[], shown: Span, next: Span, diedSwinging: string | null): { exact?: number; floor?: number } {
  if (fires.length === 0) return {};
  const up = fires.find((f) => inside(next, f.at)), here = firesIn(fires, shown);
  if (here.length === 0 && up?.died !== undefined && inside(shown, up.died)) return { exact: ECHO_BURST_MS + (up.uid === diedSwinging ? PULL_HOME_MS : 0) };
  if (here.length === 0 && up?.again !== undefined && shown.start > up.again) return { exact: 0 };
  let floor = 0;
  if (here.length > 0) {
    const last = here[here.length - 1]!, lead = (here.length - 1) * SKULL.gap;
    if (last.gains.some((g) => inside(next, g.i))) return { exact: lead + SKULL.shatter };
    floor = lead + (last.gains.length ? SKULL_READ_MS : SKULL_EMPTY_MS);
  } else if (fires.some((f) => f.gains.some((g) => inside(shown, g.i)))) floor = SKULL_READ_MS - SKULL.shatter;
  return floor > 0 ? { floor } : {};
}
/** How much longer an attacker that sets his Echo off in its wind-up holds back, over the `has` ms it waits anyway: its blow lands
 *  after the last numbers. */
export const grimWindupExtraMs = (fires: number, has: number): number => (fires > 0 ? Math.max(0, (fires - 1) * SKULL.gap + SKULL.hit + 150 - has) : 0);
