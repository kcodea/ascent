# Growth's seeds (2026-12-17)

Kevin picked Seeds from the Growth concept page (*"Seeds is cool for growth"*), asked for the source to be whatever cast it
(*"for a hand cast make it come from the players mouse when they release the spell? If it's like a Tara in combat, have it
come from the Tara etc"*), then *"Build the growth animation"*. Rule: `R-GROWTH-SEEDS-01`. Stacked on the Dragonflame breath
branch, because both use `fireStage.ts` and touch the same hold code.

**What plays.** A small burst at the source, then two seeds per minion fly on curved paths, one into the Attack number and one
into the Health number. The stats go up as they land (330 ms at 1x), the card jumps a size, one ring leaves its rim.

**One hook.** Every phase already played Growth through the `growth-effect` def (the player's cast, a rune's, a minion's, End
of Turn, combat). `playDef` now hands that id to `growthSeeds/seedFx.ts`. The def file stays for the bindings and the FX
workbench.

**Where the seeds come from** is the cast's `source` anchor, which the callers already filled in:

- your own cast: the point you let go of the card (`runSpellCastFire`);
- combat: the casting minion's body (Sparkscale, Taragosa, Nitrogen), either side;
- a rune: the rune's node;
- a minion's cast in the Shop or at End of Turn: `playMinionSpellCastFx` used to pass no anchor (the board's middle). For
  Growth it now passes the minion's body. Other spells are unchanged.

**Where they land.** Every minion in the caster's row: the row the caster stands in, or, with no caster, the enemy row only
when the cast's camera was moved onto it (`combatCastCamera`). The buff records are not consulted, so a minion Growth could
not buff would still get seeds; today Growth buffs the whole row.

**Combat waits for the buff.** A cast on attack is announced when the attacker starts to lean back, and its buffs fire at the
top of the wind-up, about 650 ms later. The old effect played at the announcement. Seeds that land half a second before the
number moves look broken, so in combat a travelling cast (`castFxTravels`, Growth only) waits in `spellCastFx.ts` and
`fireBuffCasts` / `fireSelfBuffs` start it with `releaseCastFx` the moment its first buff fires. A cast whose buffs never come
is dropped after 4 s; a seek clears the list.

**The sound.** `playDef` no longer draws the def, so its Sound layer (Growth's own clip, as tuned) is played through a new
`soundOnly` option, with `sfx.growthSeeds` (whoosh, shimmer, two rising pops) over it: the mix from the concept page.

**Things that would be easy to break:**

- A source that stands on the row throws its seeds out over the middle of the table first (`bow`), so they do not run through
  its neighbours.
- All casts asked for in one task are one play (two draw calls). Two from the same spot follow each other 120 ms apart.
- The numbers wait for the seeds. A roll takes a moment to show its first step, so it starts a little before the landing:
  `SEED_ROLL_MS` in combat (land - 210), `SEED_HOLD_MS` in the Shop (land - 130). Measured flip: 334 ms and 325 ms; the seeds
  land at 330.
- `spellCastSoundAllowed` keeps a burst of casts to one sound.

**Measured** (bench build, 1920x1080, seven minions, Gilded Sparkscale, three runs): frame time p50 0.8 / p95 1.8 / p99 3.2 ms
with seeds; the old effect p50 0.6 / p95 0.9 / p99 1.7 ms. Frames over 8.33 ms: 14 with seeds, 26 before.
