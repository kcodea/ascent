# 2026-12-18: Sunmane's Solar Wave, the attack starts and then one ring of daylight lights each Beast

Owner picked the round 5 concept "Solar Wave, clean" (green with a gold core): *"Yea the solar wave one is good. Build
it"*, with the order note *"Have the attack start then the rally animation go off, not the animation before the
attack"*. Rule: **R-FX-SUNMANE-WAVE-01** (`packages/rules/src/registry/approved/ordering.ts`).

**What the player sees.** When the spreading Rally goes off (Sunmane, a Beast it grafted, or the Rune of the Sunpony),
the attacker starts its wind-up first. 120 ms in, a soft sun forms on the attacker's arc (or beside the rune's socket)
and one ring of daylight rolls out at 3 px a ms. Each Beast lights as the ring reaches it: its Attack rolls up right
then, a soft wash of light, a thin ring out from its frame, a small pop, and the arc draws on along the top of its
frame. The strike connects no sooner than 150 ms after the first Beast lit (and 90 ms
after the attacker's own +1 for the rune); with the game's 540 ms wind-up that rarely needs a hold at all. The rune's
wave leaves 110 ms after the carrier's own wave lit its last Beast. Sound: Sunmane's call on the launch (`vo-b2-sunmane`,
softer and a touch higher from a carrier or the rune), a soft `flurry-whoosh` as the ring leaves, and a `combo-punch`
per Beast, a step higher and a little quieter each time.

**The arc.** A tapered sliver on top of the oval frame (58 degrees each side), thicker at +4 and +9 carried, on every
Beast carrying the Rally in combat, both sides; Sunmane has none. Painted once at boot (`sunWave/arcArt.ts`, three
weights + the flare, as `:root` custom properties) and shown as a static background inside the card's frame box
(`sunWave/SunArc.tsx`, `.sunarc` in styles.css). One-shot cues only: draw-on (clip-path, 160 ms), flare when its
carrier attacks (opacity + 6% scale). It reads its own slot in a unit-keyed store (`sunWave/arcStore.ts`,
`useSyncExternalStore`), so only the card whose arc changed re-renders.

**No count (owner + Mike, same day).** The first build showed the concept's stack count, an "x2" plate on the arc and a
tag on each hit. Removed on review: the arc already says the minion has it, the count got confusing between a gilded
and a plain Sunmane, and a "+" repeats the Attack badge. The arc alone is the carrier signal; its thickness by what it
carries stays. The engine's per-minion counter went with it; the buff event keeps only a yes/no mark.

**The mark is the engine's.** `rallySpreadTribeBuff` marks each buff it gives in combat with `rallySpread: true`
(`BuffRider` through `ctx.buff`, presentation only, no state kept). The UI reads only the mark, so a replay from before
this change shows no wave and no arc and plays the old Rally exactly.

**The order change is scoped.** `solarWavesIn` finds the marked buffs in an attack moment; the stock tendril and
self-buff cues skip those indices (`groupBuffCasts` / `groupSelfBuffs` take a `skip` set); the stock On Rally effect
stands down for that swing (a card's own authored one still plays); and the lunge gets `onSpreadLaunch` /
`spreadAtMs` / `spreadGateMs` (`choreo/channels/lunge.ts`), which launches inside the wind-up and holds only as long as
the gate needs. When the swing ALSO carries other wind-up content (a watcher's buff, a Ruby, an aura, a forced Echo),
the stock Rally pause stays for that content. Every other Rally is untouched.

**The picture (Pixi).** `sunWave/waveFx.ts`, the `multicast/dropFx.ts` pattern: five textures painted once (sun, wave
ring, receive ring, glint, soft wash), a pooled stage whose sprites are all made up front, one play per swing on the
FX clock, layout read once when the swing begins, warmed at boot (`Game.tsx`), cleared by the combat hard stop.
`drawSolarWave` is a pure fold of time. Numbers and arcs land on timers from the launch, so they land even when the
picture is skipped (speed over 8, no renderer).

**Perf (first build, with the count plate; the final build is not yet re-measured).** Bench build (`VITE_PERF_BENCH=1`), headless Chrome on the real GPU, 1600 x 900, the concept's "Real fight"
(Sunmane, Griff, Wooly, Solaris, Mirrorwing vs Imp, Gilligan, Silverback), 2.5 s from the first lunge, 5 runs each.
Frame interval mean 5.82 to 5.98 ms before and 5.82 to 5.98 ms after (the display's cadence), p99 6.5 ms in both after
the first (cold) run, no frame over 8.4 ms in runs 2 to 5 of either but one 12 ms frame in each. Main thread: 216 to
254 ms/s before, 263 to 288 ms/s after; script down (77 to 107 vs 58 to 80 ms/s), style up about 9 ms/s, layout up
about 2 ms/s. The two windows are not like for like: the new swing strikes about 600 ms sooner, so the after window
holds more of the fight.

**Not 1:1 with the concept.** The game's wind-up is 540 ms (the concept pulled back for 110 ms), so the sun forms while
the attacker is still pulling back. The rune badge still bounces as the beat starts, not as its wave leaves, and keeps
its own trigger sound instead of the concept's trigger pulse. No arc on a Taunt shield (no oval rim). No stack count anywhere (the concept's plate and hit tag were cut). Carrier card text
is unchanged (`rallySpreadText` only matches Sunmane's own def; a follow-up).
