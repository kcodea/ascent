/**
 * THE ANCIENTS RELEASE SWITCH, as a LEAN module (no engine imports), plus a light mirror of which heroes have no
 * Ancient pairings written. The full story lives in `ancientsRelease.ts`, which re-exports `ANCIENTS_LIVE` from here.
 *
 * Why it is split out (owner report 2026-12-06: "Last night I was offered runesmith in duos"): the Versus Worker
 * deals heroes through `@game/sim/versus/server`, a deliberately lean entry that never loads `ancientsRelease.ts`
 * (that module pulls the whole Ancients + recruit engine). The archive gate it installs into `heroes.ts` was
 * therefore never installed in the Worker, so the Worker dealt Runesmith and Guardian in Versus and Ranked Duos.
 * `heroes.ts` now starts with the gate below, which needs nothing heavy; `ancientsRelease.ts` still replaces it
 * with the exact `ANCIENT_PAIRINGS` check (plus the test override) wherever it loads.
 *
 * `HEROES_WITHOUT_ANCIENTS` must match `ANCIENT_PAIRINGS`. ancientsSwitch.test.ts pins that, so writing a hero's
 * six pairings fails CI until its id is removed here.
 */

/** THE RELEASE SWITCH. `true` turns Ancients on for every NEW run (owner 2026-11-17 "okay turn on ancients"). */
export const ANCIENTS_LIVE: boolean = true;

/** Heroes with no (or not all six) Ancient pairings written. Archived while the switch is on. Only Runesmith and
 *  Guardian (runeguard) matter today: every other id here is also `wip`-archived. Listed in full so the lean gate
 *  equals the real one exactly. */
export const HEROES_WITHOUT_ANCIENTS: ReadonlySet<string> = new Set([
  'runesmith', 'runeguard',
  'aevor', 'aster', 'chaos', 'chronoshero', 'coran', 'devourer', 'djinn', 'fi', 'fibbsy', 'harlan', 'jenkins', 'odelle',
  'rohan', 'sable', 'tiff', 'voidhero',
]);

/** The lean archive gate: the switch is on and the hero has no pairings. */
export function heroArchivedByAncientsLean(heroId: string): boolean {
  return ANCIENTS_LIVE && HEROES_WITHOUT_ANCIENTS.has(heroId);
}
