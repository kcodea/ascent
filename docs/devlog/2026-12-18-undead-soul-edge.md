# 2026-12-18: Soul Edge, the Undead Aura buff animation (R-UNDEAD-SOUL-EDGE-01)

Owner, on the Undead Aura concept page: "Soul edge 2 is cool build that".

## What shipped

When the Undead Aura rises, two blades of teal soul light run down both edges of every Undead it reaches and meet at
the Attack number with a glint. The number goes up as they meet. It replaces the buff ribbon on those Undead and the
screen surge (`undead-aura-buff`), which now only plays when there is no Undead on screen. The sound is the same one
(`sfx.undeadAura`).

- `soulEdge/edgeDraw.ts`: the picture, a pure function of time, in card units.
- `soulEdge/edgeFx.ts`: the pooled play, one per task (same pattern as `growthSeeds/seedFx.ts`), new `SOUL` fuel.
- `choreo/undeadAura.ts`: which buffs are the Aura rising.

## The non-obvious part: combat has no Aura event

In the Shop the reducer stamps `auraFx` with the rise and the cards it reaches, so a captured buff is the rise when its
amount matches and its target is in that list. At End of Turn the sim now emits `auraChanged` with `aura: 'undeadAura'`
(next to the Imp one) and the buffs of that beat on Undead get the blades.

Combat is different. `grantUndeadBuyAtk` / `grantUndeadAura` buff each living Undead with a plain `buff` event and log
no `tribeAura` (only `addTribeAura` does, and no Undead card uses it today). Adding an event at those two chokepoints
would have been the clean signal, but it changes every recorded log and the Buffs panel fold, so this PR does not do it.
Instead `isSoulBuff` knows a rise by its source: the buffer's own effect (`battlecryBuffUndeadAttack`,
`onKillBuffUndeadAttack`, `spellCastBuffUndeadAttack`, `overflowGrowUndeadAura`), the rune's name (`Wake`,
`Dead Weight`, `Haunted Hand`, `Soul Toll`) or the spell (`lanternofsouls`). The buff's `key` and `srcCard` cannot be
used: a Shout set off by Echohorn is stamped with Echohorn's effect, not Deathswarmer's.

**A new source of the Undead Aura must be added to `choreo/undeadAura.ts`.** A test scans card text for
"give your Undead Aura" to catch minions; runes and spells are not covered by it.

## Not covered

- At End of Turn the minion that raised the Aura keeps its own pulse, and Undead on offer show no blades.
- The Soul Furnace's Health follow-up keeps its ribbon.
