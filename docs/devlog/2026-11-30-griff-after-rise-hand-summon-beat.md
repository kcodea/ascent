# Griff after Rise, and the summon-from-hand beat (2026-11-30)

Owner: *"griff is summoning ahead of rise which is wrong, the rise should resolve first. while here, the summon from
hand animation also needs to be fixed up and cleaned up. it should have its own beat in combat and be very clean when
it triggers"*. Cascades only (Set 5, not live); no live set has a hand-summon card, so no patch note.

## Engine: Griff resolves after the dying minion's return (R-GRIFF-01)

`handSummonOnDeath` (simulate.ts) ran inside `avengePacedDeathWatchers`, which every death branch calls BEFORE the
Rise / Rebirth return. So Griff took the freed slot first (and on a full board the Rise then overflowed). It now runs
from `avengePacedDeathWatchers` on a TRUE death only, and from `killOrReborn`'s Rise and Rebirth branches after the
return (and after its summon-entry effects, Genesis extra and immediate-attack queueing), or after the failed return
on a full board. Placement is unchanged (`nearUid` = the dying uid): the returned body keeps its uid, so Griff lands
immediately to its right. Fixed at the shared hand-summon-on-death boundary; no card id branch.

Order, from the event log (Mama Pup with Rise, Griff in hand):
- before: death, Pup, Pup, **Griff**, Rise. Griff landed left of the Pups; on a full board the Rise overflowed.
- after: death, Pup, Pup, Rise, **Griff** (right of the risen Mama Pup).

Only Griff uses this path. The Spirit hand-summons (Tide Caller / Dreaming Deep Echo, Seedling Spirit Rally, Waking
Reserve at Start of Combat) are the dying body's own Echo or not death-driven, so their order is unchanged.

The summon now carries `fromHandLeft` when the card can still summon itself this fight (Griff's Nest), and
`handSummonedShownThrough` greys a hand card only on its last use.

Tests: `packages/sim/src/griffAfterRise.test.ts` (every ordering case fails on the pre-fix engine; the true-death and determinism cases pass on both).

## The summon-from-hand effect, rebuilt, and its own beat (R-HANDSUMMON-FX-01, R-HANDSUMMON-BEAT-01)

The 2026-10-23 effect (#2252) cloned the hand card into a DOM ghost that flew toward the slot and dissolved, with a
Pixi bloom, the `landing-dust` def and a ring pulse. It had no beat: the clock only waited for its remaining time.

Now (`handSummonFx.ts`, `handSummonScene.ts`, `handSummonTextures.ts`, `handSummonConfig.ts`):
- the hand card lifts a little toward the board and settles (0 to 370 ms, an added transform, the card never leaves);
- a streak of light leaves it at 70 ms and drops straight into the slot by 320 ms (the path's last stretch is vertical,
  so it never crosses the neighbouring cards);
- the slot has opened before that (its `summonexpand` is hurried to finish 60 ms before the landing);
- the minion forms out of a 60 ms flash, solid in about 50 ms, one slight overshoot to rest by 680 ms (the owner-tuned
  `settleMs`, `formFrom`, `overshoot` are kept);
- glow, ground wave, sparks and pale dust play UNDER the cards; the summon sound rings on the landing frame;
- the hand card takes its spent look as the minion lands.

The scene is pooled and built at boot (`warmHandSummonFx`), everything rides `pixiFx.addUpdater`, nothing is allocated
per frame. In combat a `summon` with `fromHandUid` compiles to the `handSummon` kind; `clock.ts` gives it a 300 ms lead
and holds the next beat 740 ms. Tests: `handSummonFx.test.ts`, `handSummonScene.test.ts`, `choreo/handSummonBeat.test.ts`.

Captures (deterministic 1/60 s rig adapted from the Quest FX one) and three rounds of fixes: the minion was half
transparent with its medallions for 9 frames (now about 3), the enemy streak crossed the next card's art (now arrives
vertically), sparks and the landing flash sat over the new card's art (sparks moved under, flash cut to 60 ms), motes
lingered over the slot (now out by the landing).

Perf (production bench, 1920x1080, vsync off): steady frames while it plays p95 about 2 ms, p99 about 2.2 ms. The frame
the beat starts on is 8 to 13 ms (a plain Echo summon beat in the same scene is 7 to 11 ms: the mount of a new unit);
the first play of a session measured 26 ms once.

## Round 4: a critic's 3/10, then the owner ("rushed and kinda janky")

A critic read the first rebuild as "a stray spark followed by a fade-in", and the owner, watching it live, called it
rushed and janky. Rebuilt again, about a second long:
- the hand card rises into a fire pose (1.06, 16 px; the face-down card of the foe swells 1.3x) with a rim flash, and
  HOLDS while a card-shaped light peels off its edge;
- the light travels 430 ms on one eased cubic path (across low, then straight up into the slot), trailing a ribbon,
  morphing from a card into the token oval;
- the neighbours ease apart over 300 ms and finish as it arrives;
- a token-sized bloom held two frames; the minion cuts in at FULL strength (no cross-fade) with a 1.12, 0.97, 1.0 pop
  and a 3 px drop;
- a ground ring past its feet, sparks thrown out past its outline, pale dust at its feet; it greys after the impact.

Jank found by stepping the frames (a per-frame metric of every unit's box, the hand card and its filter):
- the slot opened 13 frames early in 5 frames: the code only ever HURRIED the `summonexpand` CSS animation, never
  delayed it. Its playhead is now driven from the FX clock, with linear keyframes under one smoothstep;
- every combat summon and Rise ended about 24 px too wide and snapped back: `summonexpand` grew to `--cw`, but under
  `.app.compactui` a unit is `--ccw` wide. Fixed for all summons (`--unit-w`);
- the risen minion snapped 10 px when the hand-summon beat cut its 0.4 s re-entry short: the lead is now 460 ms;
- 380 ms of padding after the token settled: the beat is now exactly the effect.

Real time on the production bench (vsync on, no fake clock): 68 to 69 frames at 16.7 ms through the effect, none over
20 ms, in three of four runs (the first run of a session had one 33 ms frame).

## Round 5: "a 6/10, please clean it up and make it a AAA experience"

The owner and a second critic pass both scored round 4 a 6. Done in the critic's priority order:
- **The enemy token looked summoned twice.** Not this effect: the foe board's opening arrival rule (`enemyarrive`)
  matched any foe unit without `.summoned`, so when a mid-fight summon's beat ended the arrival replayed on it (sank to
  20 %, jumped 64 px, bounced back in). Every foe summon did it. Scoped to before `.fighting`
  (R-COMBAT-ENTER-ONCE-01, `enemyArriveOnce.test.ts`); the capture rig now flags any re-fade of the token.
- **The light had no colour or value.** It is now stacked additive light in the card's TRIBE colour (Beast green for
  Griff, `tribeColorConfig.ts`; neutral gold): an outer glow hugging the card shape, a face lit brightest at its leading
  edge, a white-hot rim, the card's own art faint inside (where it has art), a streak ribbon tied to the hand card,
  twinkles. It fills with light as it becomes the oval, so no empty ring ever waits.
- **One throw:** a 50 ms peel, then 280 ms on `cubic-bezier(0.55, 0, 0.65, 0.9)` (the critic's `0.2, 1` braked so hard
  it sat still over the slot), a 24 px bow and a slight tilt, morphing in the last 40 %, arriving at 0.9 so the token
  takes over at the same size. The neighbours slide on the same clock.
- **Impact:** a filled flash inside the portrait for two frames, 12 rays kept clear of the stat badges, the pop 0.9,
  1.12, 0.96, 1, a 3 px drop and a 3 px nudge of the neighbours.
- **Aftermath on the tan board:** two thicker rings 60 ms apart centred on the foot line, 12 sparks falling with
  gravity, a warm brown dust kick below the token that fades within 300 ms.
- **Hand card:** a glow hugging its shape and a sheen instead of the rectangle; it holds the pose until the impact, then
  drops and greys. The foe's face-down card swells 1.3 then holds 1.15.
- **The beat** is the effect, 690 ms: trigger to impact 490 ms. The capture rig steps 16 ms (the fake clock's rAF
  interval), so it no longer shows a double step every 25 frames.
