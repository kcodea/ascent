/**
 * GRIFF'S PER-COMBAT CAP (owner 2026-12-04, R-GRIFF-TEXT-01): how many times ONE hand card carrying the
 * `handSummonOnTribeDeath` marker may summon itself in one fight.
 *
 * The card's own `perCombat` (1 when absent) plus one for Griff's Nest ("Griff can be summoned twice per combat"; a
 * second copy of the rune adds a second Griff, never a third summon). Combat's death site (`handSummonOnDeath`,
 * simulate.ts) caps on this, and the printed "(Once per combat)" / "(Twice per combat)" is derived from it
 * (`handSummonCapText`, ui cardText.ts), so the engine and the card text cannot drift.
 */
export function handSummonOnDeathCap(params: Readonly<Record<string, unknown>> | undefined, griffsNest: boolean): number {
  const base = typeof params?.perCombat === 'number' ? params.perCombat : 1;
  return base + (griffsNest ? 1 : 0);
}
