/**
 * THE NUMBER WAITS FOR ITS OWN SHOUT, in the Shop (R-CAPTAIN-HORN-01). A Dwarf's whole gain is committed at once, so it is withheld
 * and handed over one Shout at a time, each part as that Shout's light lands.
 */
import { steppedRevealPlan } from '../choreo/sourceCascade';
import { driveRollSegment } from '../fx/combatBuffRoll';
import { cancelShopFx, shopFxLater } from '../fx/shopFxQueue';
import { heldFor, holdOrigin, holdStat, HOLD_GRACE_MS, replaceHold, type StatDelta } from '../fx/statHold';

const ROLL_MS = 320;
/** `stop`: ends the count in progress. */
interface Due { hits: { at: number; gain: number }[]; timers: number[]; stop: (() => void) | null; until: number }
const due = new Map<string, Due>();
/** Shouts a chain (Dawnclaw's Echo) has still to set off for a Dwarf whose whole gain is already withheld. */
const coming = new Map<string, { gains: number[]; until: number }>();
/** `gains`: what each link of the chain will give this Dwarf, in order. `ms`: when the last of them has landed. */
export function expectHorns(uid: string, gains: readonly number[], ms: number): void {
  if (gains.length > 1) coming.set(uid, { gains: [...gains], until: performance.now() + ms });
}

/** Is a chain still to bring this minion more of its number? */
export const expectingHorns = (uid: string): boolean => (coming.get(uid)?.until ?? 0) > performance.now();

/** Withhold a gain from the badge until the horn delivers it, on top of one it is still delivering. */
export function holdForHorn(uid: string, gain: StatDelta, startAt: number): void {
  const mine = holdOrigin(uid) === 'effect' && (due.get(uid)?.until ?? 0) > performance.now();
  holdStat(uid, gain, { origin: mine ? 'effect' : 'cue', startAt });
}

/** A gain that comes with the very Shout about to be asked for (a Drakko repeat, a beat), not with a chain withheld whole. */
const brought = new Set<string>();
export function bringToHorn(uid: string, gain: StatDelta, startAt: number): void {
  brought.add(uid);
  holdForHorn(uid, gain, startAt);
}

/** `hits`: when each Shout lands on this Dwarf (ms from now). `gain`: what each one gives (Attack and Health together). Does
 *  nothing when no number is withheld, or when another effect already delivers it. */
export function hornNumber(uid: string, hits: readonly number[], gain: number, now: number = performance.now()): void {
  const next = coming.get(uid);
  if (!brought.delete(uid) && next) { next.gains.shift(); if (next.gains.length === 0 || next.until <= now) coming.delete(uid); }
  const later = coming.get(uid), rest = later?.gains.reduce((n, g) => n + g, 0) ?? 0;
  const held = heldFor(uid), was = due.get(uid), mine = was !== undefined && was.until > now;
  if (!held || hits.length === 0 || (holdOrigin(uid) === 'effect' && !mine)) return;
  for (const t of was?.timers ?? []) cancelShopFx(t);
  was?.stop?.();
  const fresh = [...(mine ? was.hits.filter((h) => h.at > now) : []), ...hits.map((ms) => ({ at: now + ms, gain }))].sort((a, b) => a.at - b.at);
  // The Shout before is still counting up: it finishes first, in the time it had left, and this one's part waits on top.
  const rolling = mine ? was.hits.filter((h) => h.at <= now && h.at + ROLL_MS > now) : [];
  const owed = rolling.length ? Math.max(0, held.attack + held.health - rest - fresh.reduce((n, h) => n + h.gain, 0)) : 0;
  const last = Math.max(fresh[fresh.length - 1]!.at, later?.until ?? 0) - now + ROLL_MS + HOLD_GRACE_MS;
  if (fresh.length === 1 && rest === 0 && owed === 0) {
    due.set(uid, { hits: fresh, timers: [], stop: null, until: now + last });
    replaceHold(uid, held, { origin: 'cue', startAt: fresh[0]!.at - now, rollMs: ROLL_MS });
    return;
  }
  replaceHold(uid, held, { origin: 'effect', ttlMs: last });
  const mineNow: Due = { hits: [...rolling, ...fresh], timers: [], stop: null, until: now + last };
  due.set(uid, mineNow);
  const roll = (from: number, to: number, ms: number): void => { mineNow.stop?.(); mineNow.stop = driveRollSegment(uid, from, to, ms, () => 1); };
  const steps = steppedRevealPlan([owed, ...fresh.map((h) => h.gain), rest], [0, ...fresh.map((h) => h.at - now), last]);
  if (owed > 0) roll(steps[0]!.from, steps[0]!.to, Math.max(1, rolling[rolling.length - 1]!.at + ROLL_MS - now));
  mineNow.timers = steps.slice(1, 1 + fresh.length) // `rest` is the chain's, and waits for its own link
    .map((s) => shopFxLater(() => roll(s.from, s.to, ROLL_MS), s.atMs));
}
