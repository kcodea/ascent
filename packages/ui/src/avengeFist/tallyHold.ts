/**
 * THE TALLY STAYS FULL UNTIL ITS FIST HAS LANDED (R-TEXT-AVENGE-TALLY-01, R-FX-AVENGE-FIST-01). The effect says when a minion's plate
 * empties; the plate (`AvengeTally`) listens for its own minion. A plate nobody speaks for empties by itself, as a hero's does.
 */
const until = new Map<string, number>();
const ears = new Map<string, Set<() => void>>();

/** This minion's plate empties `ms` from now (real time). */
export function holdTally(uid: string, ms: number, now = performance.now()): void {
  for (const [k, v] of until) if (v < now) until.delete(k);
  until.set(uid, now + ms);
  for (const f of ears.get(uid) ?? []) f();
}
/** How long this minion's plate still stays full, or null when nothing holds it. */
export function tallyHeld(uid: string | undefined, now = performance.now()): number | null {
  const at = uid === undefined ? undefined : until.get(uid);
  return at === undefined || at <= now ? null : at - now;
}
export function onTallyHold(uid: string | undefined, f: () => void): () => void {
  if (uid === undefined) return () => {};
  const mine = ears.get(uid) ?? new Set();
  ears.set(uid, mine.add(f));
  return () => { mine.delete(f); if (mine.size === 0 && ears.get(uid) === mine) ears.delete(uid); };
}
/** Every plate empties now: a seek, a reset, the hard stop. */
export function clearTallyHolds(): void {
  const held = [...until.keys()];
  until.clear();
  for (const uid of held) for (const f of ears.get(uid) ?? []) f();
}
