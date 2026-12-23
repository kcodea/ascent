# Waking Rift's Starfall (2026-12-17)

Kevin picked Starfall from round 3 of the Waking Rift concept page: *"Startfall looks good, build that"*. Rule:
`R-WAKING-RIFT-STARFALL-01`. Stacked on the Growth seeds branch: same surface, same hook, same combat hold.

**What plays.** A blue rift star drops onto each minion and slams into the card, 40 ms apart down the row (first landing at
180 ms at 1x). 300 ms later a bigger gold star drops on each. Falling = bigger with a shadow under it (the table rule). Each
landing presses its card, throws one ring off the rim and rings both numbers.

**One hook.** `playDef` hands the `waking-rift-fx` def to `riftStars/starFx.ts`. Targets are every minion in the caster's row
(`castRow` in `playDef.ts`, shared with Growth). The stars do not come from the source; they fall on each card.

**Combat order, both ways.** Growth's fix made a travelling cast wait for its buffs, on the assumption that the log
announces the cast first. Riftwalker's Avenge logs the buffs FIRST and the announcement after, so its cast waited for buffs
that had already gone and nothing played. `releaseCastFx(spellId, caster)` now handles both: with a cast waiting it starts
it; with none waiting it starts the effect from the buff's own source and counts the announcement that follows as shown.
This also fixes any Growth cast logged buffs-first.

**Numbers.** One roll from the blue landing through the gold: `STAR_ROLL_MS` in combat, `STAR_HOLD_MS` + a 340 ms roll in the
Shop. Measured in the Shop: first step at 176 ms, full value at 443 ms.

**Sound.** The def's own clip through `soundOnly`, with the concept page's mix over it (`sfx.riftStars(n)`): a rise, one thump
per star rising in pitch down the row (high for blue, low for gold), and a boom under the gold. The page used
`blue-impact-hit` for the blue stars; that long clip put the phone audio working set over its budget
(`phoneAudioQuality.test.ts`: 48.8 MB against 48.1), so the blue hit reuses the thump, pitched up, and the opening
`stars-rise` became the `whoosh-03` the game already holds. The owner has not heard these two swaps.
