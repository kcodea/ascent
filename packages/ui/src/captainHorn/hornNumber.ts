/**
 * THE NUMBER WAITS FOR ITS OWN SHOUT, in the Shop (R-CAPTAIN-HORN-01). A Dwarf's whole gain is committed at once, so it is withheld
 * and handed over one Shout at a time, each part as that Shout's light lands.
 */
import { steppedRevealPlan } from '../choreo/sourceCascade';
import { driveRollSegment } from '../fx/combatBuffRoll';
import { cancelShopFx, shopFxLater } from '../fx/shopFxQueue';
import { heldFor, holdOrigin, holdStat, HOLD_GRACE_MS, replaceHold, type StatDelta } from '../fx/statHold';

const ROLL_MS = 320;
interface Due { hits: { at: number; gain: number }[]; timers: number[]; until: number }
const due = new Map<string, Due>();
/** Shouts a chain (Dawnclaw's Echo) has still to set off for a Dwarf whose whole gain is already withheld. */
const coming = new Map<string, { gains: number[]; until: number }>();
/** `gains`: what each link of the chain will give this Dwarf, in order. `ms`: when the last of them has landed. */
export function expectHorns(uid: string, gains: readonly number[], ms: number): void {
  if (gains.length > 1) coming.set(uid, { gains: [...gains], until: performance.now() + ms });
}

/** Withhold a gain from the badge until the horn delivers it, on top of one it is still delivering. */
export function holdForHorn(uid: string, gain: StatDelta, startAt: number): void {
  const mine = holdOrigin(uid) === 'effect' && (due.get(uid)?.until ?? 0) > performance.now();
  holdStat(uid, gain, { origin: mine ? 'effect' : 'cue', startAt });
}

/** `hits`: when each Shout lands on this Dwarf (ms from now). `gain`: what each one gives (Attack and Health together). Does
 *  nothing when no number is withheld, or when another effect already delivers it. */
export function hornNumber(uid: string, hits: readonly number[], gain: number, now: number = performance.now()): void {
  const next = coming.get(uid);
  if (next) { next.gains.shift(); if (next.gains.length === 0 || next.until <= now) coming.delete(uid); }
  const later = coming.get(uid), rest = later?.gains.reduce((n, g) => n + g, 0) ?? 0;
  const held = heldFor(uid), was = due.get(uid), mine = was !== undefined && was.until > now;
  if (!held || hits.length === 0 || (holdOrigin(uid) === 'effect' && !mine)) return;
  for (const t of was?.timers ?? []) cancelShopFx(t);
  const list = [...(mine ? was.hits.filter((h) => h.at > now) : []), ...hits.map((ms) => ({ at: now + ms, gain }))].sort((a, b) => a.at - b.at);
  const last = Math.max(list[list.length - 1]!.at, later?.until ?? 0) - now + ROLL_MS + HOLD_GRACE_MS;
  if (list.length === 1 && rest === 0) {
    due.set(uid, { hits: list, timers: [], until: now + last });
    replaceHold(uid, held, { origin: 'cue', startAt: list[0]!.at - now, rollMs: ROLL_MS });
    return;
  }
  replaceHold(uid, held, { origin: 'effect', ttlMs: last });
  const timers = steppedRevealPlan([...list.map((h) => h.gain), rest], [...list.map((h) => h.at - now), last])
    .slice(0, list.length) // `rest` is the chain's, and waits for its own link
    .map((s) => shopFxLater(() => { driveRollSegment(uid, s.from, s.to, ROLL_MS, () => 1); }, s.atMs));
  due.set(uid, { hits: list, timers, until: now + last });
}
