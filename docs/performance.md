# ASCENT — performance (the north star)

**Performance is ASCENT's north star. The game must feel snappy at all times** — instant shop response, a
combat replay that never drops a frame, drag that tracks the cursor with no stutter. Snappiness is
fundamental to the feel of play; a hitch at the wrong moment reads as a bug even when the logic is correct.
Treat a frame drop as a defect, not a polish item. When a change *could* cost performance, measure it
(below) before shipping — **against the budget in §0, on the `worst` frame, not the mean.**

This doc is how we keep it honest — half of it I can automate, half we do together.

---

## 0. The frame budget (the number every measurement is judged against)

| | Refresh | Budget per frame |
|---|---|---|
| **Target** | **240 Hz** | **4.17 ms** |
| Stretch | 360 Hz (the owner's display) | 2.78 ms |
| Legacy reference | 60 Hz | 16.67 ms |

**The whole game, combat *and* shop, must fit in 4.17 ms.** Not the average frame — *every* frame. That
includes the shop opening, a drag, a combat collision, an autosave, and whatever React does when a phase
changes.

### `worst`, not mean, is the metric

A mean improvement that leaves the worst frame where it was **has not fixed anything a player can feel**. A
hitch is one frame; averages are exactly the instrument that hides it. Real example from this repo: the
`plateGild` canvas fix cut the mean frame in the gild's opening window by **24%** (6.48 → 5.82 ms) — a
genuine win, correctly measured — but the *worst* frame in that same window was ~16.7 ms, which read as
"fine, that's a 60 fps frame" and is **4× over budget** on the hardware the game is played on. Judge a
change by:

1. `worst` frame in the affected window (must trend toward ≤ 4.17 ms),
2. then the `long` / `jank` counts,
3. then p95. The mean is context, not a verdict.

### The calibration trap (why this section exists)

**A fixed millisecond threshold silently encodes an assumed refresh rate.** `perfMonitor` shipped with
`LONG_FRAME_MS = 33` / `JANK_MS = 50`, which look like neutral "slow frame" numbers and are in fact *60 Hz*
numbers: 2 and 3 frames at 16.67 ms. On a 360 Hz display a frame drops at 2.8 ms, so `long` only counted
after ~8 dropped frames and `jank` after ~12 — **the HUD reported a clean session while the game dropped
frames continuously.** The number that looks fine at 60 Hz is four times over budget at 240.

So the thresholds are no longer constants. They are **derived from the display we are actually presenting
to** (`packages/ui/src/refreshRate.ts`):

- `long` = **2 frame intervals** (dropped at least one frame), `jank` = **3** (a visible hitch). At 60 Hz
  that is exactly 33.3 / 50.0, so every log recorded before this change stays comparable; at 240 Hz it is
  **8.33 / 12.5**; at 360 Hz, **5.56 / 8.33**.
- The refresh is estimated from the **low decile of observed rAF intervals**, not the mean or median. Load
  can only make a frame interval *longer*, never shorter, so the fastest sustained cadence is the panel —
  and a loaded warm-up second (module eval, shader link, first paint) can no longer read as a low refresh
  rate and under-report for the rest of the session. Estimates snap to the ladder of real panel rates, which
  is what keeps a VRR/G-Sync display from wobbling the thresholds every second.
- Adoption is **asymmetric on purpose**: a *faster* reading is adopted immediately (nothing can fake a short
  interval), a *slower* one needs three consecutive corroborating windows. So a throttled or occluded
  second cannot permanently re-baseline the HUD, while genuinely dragging the window to a 60 Hz monitor
  does re-calibrate a few seconds later. Backgrounded buckets (`hidden`) are never fed in at all.
- Anything outside 24–1000 Hz is rejected as *no evidence* rather than clamped — a clamped absurd sample
  would masquerade as a real reading.

**Reading the HUD:** the `display · budget` row tells you which calibration is in force
(`240 Hz · 4.17 ms`). `60 Hz (assumed)` means no window has been measured yet — the first second. The
`long / jank` row prints its own thresholds, and every exported bucket carries the `hz` it was measured
against, because `long: 0` means "smooth" at one refresh and "we weren't looking" at another. The export
header also carries `display`, `thresholds` and the `budget` above, so a saved log is self-describing.

---


## The in-game perf HUD (measuring a real session)

`?perf=1` (sticky, or `localStorage.ascent.perf = '1'`, or 📊 Perf HUD in the dev menu) turns on a
bottom-right frame-health readout. **It ships in the production build on purpose** — this doc's own rule is
that a slowness report only counts against the prod build, so a dev-only HUD would measure the wrong thing.
Disabled it costs nothing: no rAF loop, no observers, nothing registered.

What it records, once per second, into an exportable timeline:

| | |
|---|---|
| `fps` | frames actually presented. A **ceiling**, not a score — rAF is capped at the display refresh, so 60 means "nothing dropped", not "fast". |
| `med / p95 / worst` | frame times. **`worst` is the number that finds hitches** — a 500ms stall inside an otherwise smooth second is invisible in an average, and it is judged against the §0 budget, not against 16.7 ms. |
| `long` / `jank` | frames over 2 / 3 frame intervals — **derived from the detected refresh** (§0), not fixed ms. 8.33 / 12.5 ms at 240 Hz. |
| `display · budget` | the detected refresh and its per-frame budget — the calibration the two rows above are measured against. `(assumed)` = not yet measured. |
| `longest task` | longest main-thread block, from `PerformanceObserver('longtask')`. Attributed by the browser, not inferred. |
| counters | live particles, sprite pool, weld rings, shields (from `pixiFx`). |
| `heap`, `dom nodes` | leak detection — a climbing node count shows up as slow style recalc. |
| context | phase + wave, so a spike is tied to where in the run it happened. |
| marks | which FX fired that second (`fx:weld`, `fx:aura`, …). |

### marks vs hotspots — correlation vs attribution

Two layers, and the difference matters:

- **`marks`** are cheap annotations — "this happened in this second". `suspects` ranks them by jank that
  co-occurred. That is **correlation**: a bucket is a whole second and several marks share it, so it ranks
  what to profile first, it does not name a culprit.
- **`hotspots`** are *measured* spans from `perfMonitor.measure(label, fn)` — the milliseconds are on the
  clock for that named block. Ranked by the **worst single call**, not total, because a hitch is one slow
  call and a cheap thing called 10,000 times will out-total the 58ms stall that actually dropped the frame.
  **Read hotspots before suspects.**

Every measured span records its **self time** — the span minus the spans it nested — so a wrapper is never
charged for what it wraps (`store:set` nests `reduce:<action>`; `fx:tick` nests `fx:sim` and `fx:render`).
`perfMonitor.begin(label)` / `end()` open a span across two callbacks (the Pixi ticker brackets); `measure()`
is the same thing with a callback. Off, every one of them is a single `running` branch. Every frame over the
long line is charged to the labels that ran inside it (`bucket.longAttrib`) — that is what the live monitor's
top-offenders list is built from.

### What is measured (2026-09-15 — the labels, and where they live)

| label | what | where |
|---|---|---|
| `reduce:<action>` / `reduce:<action>:<cardId>` | one run-logic dispatch, per card where one is named | `store.ts` |
| `store:set` | the Zustand update + every synchronous subscriber (nests the reduce) | `store.ts` |
| `autosave` | the run serialized to localStorage at a phase boundary — on idle time since 2026-09-17 (`idleWork.ts`), never inside the dispatch | `store.ts` |
| `commit:actionRing` / `commit:telemetry` / `commit:derive` / `commit:replayFrame` | the per-action commit steps inside `store:set` (the ring's hash itself runs on idle time) — `store:set`'s self time is what is left | `store.ts` |
| `view:shop` | building the tavern's card views (memoized per offer by signature — `shopViewCache.ts`) | `Recruit.tsx` |
| `render:recruit` / `render:combat` | React render + commit of the shop / combat screen (phase-aware) | `Recruit.tsx` |
| `view:board` / `view:hand` | building the card views | `Recruit.tsx` |
| `layout:flip` → `layout:flip:write` + `layout:flip:read` | the FLIP effect (`RowFlip`, in the commit where a row moves): the capture half (the offsetLeft sweep, outside a drag only) and the animation half (the manual commit tweens). A drag commit does neither: the parting is CSS (R-PHONE-DRAG-02) | `Recruit.tsx` |
| `drag:flushMove`, `layout:handglide`, `odds:deferred`, `recruit:moment cues` | drag / hand / odds / cue paths | `Recruit.tsx` |
| `input:pointermove` / `input:pointerdown` / `input:pointerup` | the raw drag, grab and aim handlers (perf PR 1, 2026-09-17) | `Recruit.tsx` |
| `input:aim-flush` / `input:target-flush` | the hero-power / battlecry aim's rAF-coalesced work | `Recruit.tsx` |
| `input:pointerenter` / `input:pointerleave` / `input:hover-preview` | the card hover-in / hover-out / referenced-card popup placement | `Card.tsx` |
| `layout:handglide:seed` | the hand make-room glide's seeding pass (the offsetLeft read + the delta writes) | `Recruit.tsx` |
| `render:recruit:hud` / `:shop` / `:board` / `:hand` / `:overlays` | `render:recruit` BY CHILD — `React.Profiler` regions, DEV only, recorded with self = 0 (a breakdown, never charged twice) | `perfProfiler.tsx`, `Recruit.tsx` |
| `fx:tick` | the whole Pixi ticker pass of the board FX layer (HIGH → UTILITY priority) | `pixiFx.ts` |
| `fx:sim` | the particle / tendril / aura / shield sim and every def player (`update`) | `pixiFx.ts` |
| `fx:render` | the Pixi render pass — batching, filter passes, the GL submit (LOW+1 → UTILITY) | `pixiFx.ts` |
| `fx:<defId>` | a def's SPAWN cost (shader link, texture upload, allocation) | `fx/playDef.ts` |
| `fx:def:<defId>` | a def's PER-FRAME cost while alive | `fx/playDef.ts` |
| `fx:weldBatch` | the weld batch | `Recruit.tsx` |
| `choreo:step` / `choreo:frame` | the five per-beat cue effects / the event-log fold into the beat's board | `useCombatReplay.ts` |
| `discover fx:…` | the Discover overlay's own controller, same brackets | `pixiFx.ts` |

Counters (levels, peak-sampled at 20 Hz): `fx:particles` (the WHOLE population — the def runtime's
ParticleContainers plus the sprite particles; the older `particles` counter is the sprite pool alone),
`fx:layers` (acquired def layers), `fx:filters` (filters applied across live `FilterStack`s), `fx:culled`
(plays the FX budget has trimmed since load — see below), `sprite pool`, `weld rings`, `spell arrows`.
Rates (per second): `unit renders`, `card renders` (every whole `Card` render, shop and combat: a render that starts
inside the card never showed in `unit renders`), `recruit renders`, `pointermoves`, `fx:culled` (also tallied per bucket).

**Long-task attribution and the input-event ring (perf PR 1, 2026-09-17).** Every `longtask` entry is
intersected against a ring of recently closed spans; the labels that overlapped it are recorded on the bucket
(`longTasks[].labels`). When NONE did — the 2026-09-17 "Mode B" blind spot — the bucket records the **last
DOM input event** dispatched before it (`longTasks[].lastEvent`: type, a selector-ish target such as
`div.card.shop[data-uid=…]`, and how many ms before the task it fired), from a capture-phase, passive
listener ring that costs one store per event and no clock read. The report's *Unlabelled long tasks* table
and the `long-task` verdict print it. **`layout:read-in-move`** is a per-bucket counter of layout reads
(`getBoundingClientRect` / `offsetLeft` / `elementFromPoint`, routed through `layoutRead.ts`) made while an
`input:` span or `drag:flushMove` is open — a read there is the forced-reflow-per-pointer-event pattern; it
must read 0. **`nodesBy`** is the DOM node count per container (`perfDomContainers.ts`: shop, hand, board,
FX roots, body portals, other), once a second, so the *DOM nodes by container* table can say where a leak is. (Since the responsive stage, `#root` sits inside `#stage`: the `portals` selector counts `#stage > :not(#root)`
plus body children outside both; until 2026-09-30 it matched `#stage` and counted the whole game.)

**The FX budget** (`fx/fxBudget.ts`, caps in `fx/fxBudgetConfig.ts`; added 2026-09-16 after a 2002 s capture
peaked at 5,778 live particles / 80 filters with `fx:tick` at 20.2 ms): `playDef` enforces a global
live-particle cap, a per-def concurrent-play cap and a global filter cap at SPAWN time, retiring the OLDEST
play of the same def first (then the oldest of any def) — never the one being spawned, and never a looping /
following / `onDone` play. The defaults sit above any legitimate single moment (a 7-wide fan of the heaviest
def), so under normal play `fx:culled` stays at 0; a non-zero value in a capture says a pile-up was trimmed,
and WHERE it climbed says which second. In DEV, `window.__fx.budget.set('maxParticles', n)` lowers a cap live
to watch it bite.

**The Discover scene cap** (2026-09-17): while the Discover overlay is open (`setFxScene('discover')`, wired in
`Game.tsx` off `run.discover`) the live-particle ceiling is the LOWER of `maxParticles` and
`maxParticlesDiscover` (2,000) — same oldest-first trim, same protections, so the (Both) loops on Discover cards
are never touched. Sized from a manual-ticker measurement (death-dissolve fans at 4.17 ms steps): the def sim +
render costs ≈ 0.66 µs per live particle (0.27 ms at 794 · 0.93 at 1,588 · 1.87 at 2,779 · 2.64 at 3,970,
means), so 2,000 keeps `fx:tick` near 1.3 ms and still clears the largest legitimate Discover moment
(≈ 1,860). Against the 2,673-particle Discover peak in the 2026-09-17 capture it would have retired the oldest
plays down to ≤ 2,000 — never the burst landing now. `window.__fx.budget.scene()` reads the scene in force.

**Pending load, thinning, the shop cap and the sprite cap** (2026-09-30, `docs/devlog/2026-09-30-perf-report.md`):
the owner's 33-minute capture peaked at 8,661 live particles in a SHOP second, because admission read the pool's
REAL live count, which lags a play fired this frame (nothing emitted yet), so a same-frame fan of seven plays all
passed (9,317 live from a 4,000 cap, `fx:culled` 0). Now: a play still ramping (`rampMsOf`) counts at its expected
load and is never a victim; when trimming cannot make room the incoming play is THINNED (`thinDef`: burst `count` /
emitter `rate` only, floor `MIN_PARTICLE_SCALE` 0.35, `fx:thinned` counter), never a loop or follow; the shop has
its own ceiling (`maxParticlesShop` 1,500, scene `'shop'` while `phase === 'recruit'`); and the hand-written sprite
particles are capped at `MAX_SPRITE_PARTICLES` (1,200 per controller, oldest first).

**Shared filter groups** (2026-09-30): a def layer's filters are per layer container, and every particle container
carries a huge `boundsArea`, so **every filter pass is full-screen**. A persistent effect that many units wear at
once must not carry per-play filters: pass `shareFilters` to `playDef` (`fx/sharedFilters.ts`) so all plays of the
def draw through one filter stack. The milestone badges (14 loops, 112 passes, 16-24 ms/frame) went to 4 filters
and ~2.7 ms. Only time-invariant filters can share (flat curves, same params on every layer).

**A play's lifetime ceiling** (2026-09-17): a `playDef` play used to have one backstop against a layer that
never completes — 15 s of wall clock. It is now `playLifetimeMs(def) / speed` (`fx/playLifetime.ts`): the def's
own honest end, i.e. `duration + the longest particle life`, or a layer's authored tail if longer (an emitter
emits for its own `life` window and drains for another — `cia-hp`, `spell-target`, `ruby-target` are authored to
run past their durations and are NOT cut), plus a 500 ms grace, never above the old 15 s. Note that the perf
HUD's `fx:def:<id>` **`n` is the per-frame label's call count summed over every play of that def** — the
handoff's "`dice-land` ticked 3,545 frames" was ≈25 plays × ~145 frames, not one play living 15 s.

**Every static label must be registered in `perfNames.ts`** (`CODE_NAMES`, or a family prefix in
`LABEL_FAMILIES`) — `perfNames.test.ts` scans the source and fails on an unregistered one, because the HUD
speaks in-game names and an address is what the owner asked it to stop showing.

### Warm-up: phase-start spikes are recorded apart, never in the graph

Owner report 2026-09-15: *"Performance always spikes when a game starts, which destroys the graph."* After
any **phase start** — monitor start, run start, shop open, combat start, Runeforge open (`perfWarmup.ts`,
wired in `Game.tsx`) — frames are diverted to a **startup record** until BOTH limits pass: at least 2 s of
wall clock AND at least 120 presented frames (`DEFAULT_WARMUP`; `perfMonitor.setWarmup({ ms, frames })`
persists a different rule in `ascent.perf.warmup`). Two limits, because a frame count alone ends early on a
fast panel and a time limit alone expires in a throttled tab with nothing presented.

The spike is not lost: `perfMonitor.startups()` keeps each one's worst / p95 / long / jank and the spans that
landed inside it (the shader link, the first `layout:flip`); the export, the saved recording, the report and
the analytics screen ("Phase-start spikes") all carry them. Buckets closed during a warm-up carry
`warmup: <frames diverted>`. The HUD header shows `WARM-UP · combat 1.2s` while it runs and the graph shades
the stretch. What the warm-up buys: a capture answers "how does the game PLAY", and `worst` no longer belongs
to the shop opening in every single verdict.

**If the frame is slow but no hotspot is:** the time is not in instrumented JS. Check `task` — a long frame
with `task: 0` means the main thread never blocked, so it went to style/layout/paint/decode/GC, which the
Long Tasks API does not attribute. That combination showed up at phase transitions in the 2026-07-19
captures, alongside the DOM node count roughly doubling as the shop opens.

From the console: `__perf.summary()`, `__perf.exportLog()`, `__perfHud(true)`.

Add a mark anywhere with `perfMonitor.mark('label')` — it's a no-op when the monitor is off, so call sites
don't need a guard.


## The live monitor (reading it while you play — 2026-09-15)

The HUD is a **live monitoring panel** meant to stay open through a game (dev menu 📊, `?perf=1`). Top to
bottom, and how to read each part:

- **The rolling graph** — the last 10 s at *frame* resolution. One pixel column = one time slice, drawn as the
  **worst** frame in it (§0: a dropped frame is never averaged away). The dashed white line is the per-frame
  budget (4.17 ms at 240 Hz), the dotted orange line the long-frame line; a **red tick along the top** is a
  dropped frame in that column; a **shaded** stretch is a warm-up (recorded apart, see above); the strip
  along the bottom is the phase (blue shop, red combat, purple Runeforge). The vertical scale tracks the
  worst frame in view but is clamped at 8× the jank line — a 300 ms stall is clipped and drawn with a white
  cap rather than flattening ten seconds of 6 ms frames into a floor.
- **`10 s · worst · p95 · long · jank`** and **`capture Ns`** — the same four numbers for the rolling window
  and for everything recorded (warm-ups excluded). Read them in that order.
- **Top offenders · self time in dropped frames** — THE list. Labels ranked by their self time inside the
  frames that went over the long line, with their **share** of those frames, **ms per dropped frame**, and
  their single **worst call**. `10 s` / `capture` switches the window. A label with a high share and a
  per-frame cost near the budget is a steady per-frame drain (fix the loop); a label with a low share and a
  big worst call is a stall (fix the one call). "frames dropped, but nothing instrumented ran in them" means
  the cost is render / paint / GC — go to §3.
- **The verdict** — `whatIsSlow` in one sentence: *"FX sim owned 71% of the 120 dropped frames — 3.2 ms per
  frame, worst call 9.8 ms; fx:particles peaked at 2,340 during combat; then beat cues 22% · 1.1 ms"*.
- **Scene** — the live counters (`particles · layers · filters · sprites · welds`), render rates, and the
  last startup spike.
- **Details** — calibration, longest task, the whole-session rule-based finding, heap, DOM, context, marks.

**What the HUD costs:** React renders once a second; the header numbers, the stat rows and the counters are
`textContent` writes at 4 Hz; the graph is a canvas redrawn at ≤ 30 Hz from the monitor's frame ring (4096
frames, three typed-array stores per frame, read in place); the canvas width comes from a `ResizeObserver`,
so nothing in the loop reads layout. To confirm on your machine: note `capture worst / long` over a minute
with the HUD open, close it (✕ — recording continues), play the same minute, and compare in Perf Analytics.

## The Perf Analytics screen (reading a session after the fact)

The HUD answers *is it smooth right now*. **Perf Analytics** (dev menu → 📈) answers the four questions you
have afterwards, and is where a slowdown actually gets diagnosed.

Open it from the dev menu at any time — it reads saved recordings, so it works from the title screen as well
as mid-run. The monitor itself is still **opt-in** (`?perf=1`, `localStorage.ascent.perf`, or the dev menu):
recording is cheap but not free, and a diagnostic that runs unasked is a cost every player pays for a tool
only we use.

### What it tells you

| | |
|---|---|
| **What is slow** | The `whatIsSlow` verdict and the top-offenders table for the whole recording (self time inside dropped frames), then the phase-start spikes the warm-up kept apart. This is the answer; the findings below are its context. |
| **Findings** | Plain English, worst first, each with a next step. `plateGild took 96 ms in its worst call` — not a table of percentiles you have to interpret. |
| **By phase** | Frame health split by shop / combat / End of Turn, compared by dropped frames **per second** so a long shop phase does not out-rank a short combat one on volume. |
| **Timeline** | One column per second, coloured against the budget. Click any second for what fired in it — marks, measured timings, live FX counts. |
| **vs an earlier run** | Pick any saved recording to compare against. Answers "did my change regress this?" directly. |
| **Copy report** | The whole analysis as markdown, ready to paste to Claude. |

### MEASURED vs POSSIBLE LEAD — the distinction the whole tool rests on

Every finding carries its confidence, and they are visually different on purpose:

- **MEASURED** — the milliseconds are on the clock for that named block. A culprit.
- **POSSIBLE LEAD** — it *co-occurs* with the symptom. A bucket is a whole second and several things share
  one, so this ranks what to look at; it never names a cause.

Reading a lead as a fact is how an afternoon gets spent on the wrong thing. If a lead matters, the tool tells
you how to promote it: wrap the suspect in `perfMonitor.time()` and re-record, which converts the guess into
an attribution or clears it.

### Absence is a finding too

**A low "time attributed" percentage is information, not a gap.** If almost nothing we time is slow and frames
are still dropping, the cost is in render, paint, style recalc or GC — and the screen says so, pointing at the
paint-property-in-a-loop trap from §4 rather than reporting "no hotspots" and looking clean.

### It records itself — in every build

The sampler runs **unconditionally, in dev and in the shipped production build alike** (since 2026-08-31;
`Game.tsx`). It started life dev-only, which is why the Shared tab stayed empty: the desktop exe is a
production build, so the client the two devs actually play never sampled anything. The cost is a one-second
tick and a passive pointermove counter — that IS the telemetry, and a sampler that only runs when someone
remembers to open a dev panel is not telemetry.

What the `ascent.perf` toggle (dev menu, the HUD's ✕, `?perf=1` / `?perf=0`) governs is exactly one thing:
whether the **HUD overlay is drawn**. It defaults on in dev clients and off in prod, and an explicit choice is
remembered across reloads. Recording and auto-share do not read it.

### Sharing a recording between machines

Any signed-in client **uploads one row per GAME**, automatically, when a real game ends and at least 45
seconds were recorded — so a row holds one game's whole timeline and can be compared against another game.
The row carries the mode, the hero, the build (`version+sha`), an outcome note and the full per-second
timeline.

**What counts as a real game** (`packages/ui/src/perfCaptureScope.ts`, `isRealPlayRun`):

| Run | Captured? | Why |
|---|---|---|
| **Play** — the title-screen button, an eight-seat **lobby** run | **yes** | the primary player mode; what the analytics are for |
| legacy **ascent** (the pre-lobby scored climb; also what an older save with no mode resolves to) | yes | a full scored game with the same phase mix, and still the `RunState.mode` default |
| **practice** | no | 3× shop timer and unlimited health — not the phase mix players see |
| **tutorial** | no | scripted and short |
| **rift** | no | its own ruleset |
| **Scene Builder sandbox** (a flag on top of any mode) | no | designed to hold pathological boards still; its spikes would dominate every ranking |
| no run — idling on the title | no | menu frames are not a game |
| **an abandoned game** | no | the publish fires only on the transition into `gameover` / `victory`; there is no tab-hide or unmount fallback (owner ask 2026-08-30: completed games only) |

Until 2026-09-11 the predicate admitted only `ascent`, so every Play game was recorded and then dropped at
the end — `perfCaptureScope.test.ts` now pins lobby and every exclusion.

There is also a **Share** button on the analytics screen for doing it on demand; that button and the HUD are
NOT gated by the rule above (deliberately profiling the Scene Builder is a real thing to want). All of it
lands in the **Shared** tab, which every signed-in dev can read. An upload that cannot happen — signed out is
the common case, since the insert-own policy needs a user id — is reported on the console as
`[perf] this game was recorded but NOT shared: …` rather than failing silently.

That cross-machine half is the thing a local tool structurally cannot do: Mike's refresh rate, GPU and
hardware are not Kevin's, and a spike that only reproduces on one of them is exactly the kind that survives
for months.

#### Setting it up (Supabase — one time, owner runs it)

**Until this is done nothing breaks.** Recording, the HUD and the whole local analytics screen work exactly as
they do now; the Shared tab says *"Not set up yet"* instead of erroring.

1. Open the Supabase dashboard → **SQL Editor** → **New query**.
2. Paste the `perf_runs` block from the bottom of [`schema.sql`](../schema.sql) (table + indexes + the three
   RLS policies) and **Run**.
3. Verify from a terminal — this should stop being `404`:
   ```bash
   curl -s -o /dev/null -w "%{http_code}
"      "$VITE_SUPABASE_URL/rest/v1/perf_runs?select=id&limit=1"      -H "apikey: $VITE_SUPABASE_ANON_KEY" -H "Authorization: Bearer $VITE_SUPABASE_ANON_KEY"
   ```
   `404` = the table is still missing. `200` or `401` = it exists (the policies are `to authenticated`, so an
   anon key legitimately sees nothing).
4. In-game: dev menu → 📈 → **Shared**. Press **Share** on a recording and it should appear.

No Edge Function is involved, unlike `bug_reports` — a perf log is our own telemetry from our own dev
clients, so an insert-own / read-all policy pair is the right size and there is nothing to deploy.

### Where recordings live

IndexedDB (`ascent.perf`), on your machine, capped at 25 runs and pruned oldest-first — **not** localStorage,
whose ~5 MB budget is shared with `ascent.save`. Press **save** on the HUD to keep a recording (it prompts for
a label, e.g. "after the sheen change"); the build sha is stamped automatically so a comparison can name which
change moved the number. Nothing is uploaded anywhere.

The reasoning lives in `packages/ui/src/perfDiagnose.ts` and is unit-tested — the sampler is rAF-bound and
cannot run headlessly, which is exactly why the analysis was split out of it.

---

## 1. The two kinds of cost (and who can measure them)

| Cost | Where | Who measures |
|---|---|---|
| **Engine / logic** — `simulate()`, the reducer, the run loop, allocation/GC | pure TS, runs identically headless and in-browser | **I can, headlessly** → `npm run perf` |
| **Render / paint / animation** — CSS repaints, React reconcile, GSAP, layout thrash | browser-only (needs a real compositor + paint) | **We do together** → Chrome DevTools (§3) |

The headless harness can't see a janky box-shadow repaint, and DevTools can't easily diff a reducer
regression across 100 runs. We need both.

---

## 2. Headless harness — `npm run perf`

Times the engine + run-loop hot paths over large, deterministic workloads and prints `ms/op` for each:

- **`simulate()`** across board archetypes, including a **keyword-heavy 7v7 (Divine Shield + Windfury)** —
  the "tons of magnetics" worst case (longest, busiest fights).
- **`reduce()`** per dispatch *with a populated `lastCombat`* — the state where the
  "deep-clone the whole event log every click" regression lived. If this number jumps, the clone crept back.
- **a full greedy-bot run** end to end (combat + economy + the 1000-odds-sim `faceOmen`) — the closest proxy
  for "is a whole session snappy".

Each line has a coarse **regression tripwire** budget (~10–50× the expected value), so the harness exits
non-zero only on an *algorithmic* regression (an accidental O(n²), a megaclone), not on machine variance.

**Workflow:** the budgets are a backstop; the real signal is **comparison on the same machine**. Run it
before and after a change that touches the engine, the reducer, or anything in a render/animation loop:

```
npm run perf        # record the ms/op numbers
# … make the change …
npm run perf        # a 2×+ jump on the same machine is a real regression — investigate
```

The bot behind both checks is `packages/tools/src/perfBot.ts`. When a new choice screen can hold End Turn, teach
`nextAction` to answer it: until then the check stops with "the bot is stuck" and names the hero, seed and round
(R-PERF-CHECK-ALIVE-01).

Add a new archetype/scenario to `packages/tools/src/perf.ts` whenever a feature introduces a new hot path.

### `npm run perf:late` — does the logic slow down as a game gets longer?

`npm run perf` measures fresh, small states. `perf:late` (`packages/tools/src/perf-late-game.ts`) plays a whole
8-seat **lobby** game with a greedy bot (the longest of `--seeds N`, default 12) and prints one row per wave: the
reducer (plus a fixed `freeze` probe so waves compare on the same action), End Turn, the settle/resolve table
step, the store's commit steps (telemetry + derive, the replay frame) and the autosave's serialize + stringify,
next to the sizes they carry (save payload, run state, replay frames). It ends with an early-vs-late ratio per
step (2x or more is flagged) and lists any single call over the 4.17 ms frame budget. Informational: its numbers
never fail it, only a stuck bot does. It cannot see React, paint, GC from the UI or localStorage's own write: for those, record a
game with the Perf HUD.

First reading (2026-10-27, 22-wave game): the logic grows only gently. Autosave grew ~4x (0.2 → ~1 ms, payload
29 → 125 KB, it runs on idle time), the `freeze` probe ~2x (0.08 → 0.18 ms), everything else under 1.5x. The one
call over budget was **settle + resolve combat with all 8 seats alive (~4-5 ms, waves 4-6)**, which shrinks as
seats fall. So late-game choppiness is not the run logic piling up; look at the UI side first.

### Live replay — play a REAL recorded game back through the live UI

`?livereplay=<run_telemetry id>&perf=1` (`packages/ui/src/liveReplay.ts`) rebuilds a recorded lobby game and plays
the player's own actions back through the real game screen at the player's own pace, with the Perf HUD recording.
It is the repeatable "high-APM late game": measure it, fix something, play the same game again, compare in Perf
Analytics. Not the replay viewer: the viewer draws recorded snapshots, this runs the live reducer, store commit
steps, shop, End of Turn, fights and FX.

- **Exact on the build the game was played on** (the row's `patch`). The run is rebuilt from the seed + hero + set,
  the recorded lobby is put back and its seats' runs are fetched from the `boards` pool, so shops and fights come
  out as recorded (game 405: 15 waves, 996 actions, 0 differences headlessly). On another build it plays until the
  first difference and stops: every shop that opens is compared with the recorded one. To replay an older game,
  check its sha out in a worktree, copy `liveReplay.ts` + `liveReplaySchedule.ts` in, and run that build.
- **How it plays:** shop actions go through `dispatch` (the path a click takes); End Turn and End Combat are pressed
  on the real button, so End of Turn and the fight play as they do live; a fight still playing at the player's
  recorded End Combat moment gets Skip, as the player did. Actions the game dispatches itself (settle, combat
  previews, the shop clock) are left to the screen. `&lrspeed=2` halves the player's shop gaps (fights never speed up).
- **Not reproduced:** drags (the drop's action is dispatched, no drag animation), hovers, the autosave (the run is
  `sandbox`, so nothing is saved or uploaded).
- **Run it in a visible, focused tab** of the prod build (`npm run build:web` + preview). A hidden tab throttles
  `requestAnimationFrame`, the fight never finishes, and the replay stops with "timed out waiting for the next shop".
- Console: `__liveReplay.status()`, `__liveReplay.stop()`; progress logs as `[live replay] …`.

---

## 2b. The perf gauntlet — `npm run perf:gauntlet` (desktop frames, blind A/B)

The judge for a perf pass (R-PERF-GAUNTLET-01). `npm run perf` only sees the engine; this one sees **frames**, on the
**production** build, on **your** display, and compares a change against `origin/main` without either side knowing
which is which.

```
npm run perf:gauntlet                         # candidate = this working tree, baseline = origin/main, 1 run each
npm run perf:gauntlet -- --runs 5 --from 11 --to 13  # more runs = a tighter noise band; pick the rounds to measure
npm run perf:gauntlet -- --blind              # the X/Y key goes to <out>/key.json instead of the console
npm run perf:gauntlet -- --games 5 --from 4 --to 5  # THE SOAK: 5 games in one page; per game, after a full GC: heap,
                                              # DOM nodes, listeners, shop frames. A climbing column = buildup
                                              # (found the R-PERF-LUNGE-LEAK-01 leak, 2026-10-27)
npm run perf:gauntlet -- --trace shop-actions    # Chrome trace of one scene: style / layout / paint time, which code FORCED
                                              # each recalc, who dirtied style, the costliest CSS selectors
npm run perf:gauntlet -- --profile shop-actions  # CPU profile of one scene: top functions by self time, named
                                              # through the bench build's hidden source maps (VITE_PERF_BENCH only)
npm run perf:gauntlet -- --round-probe --round-scenes --from 2 --to 14 --headless  # DEGRADATION: ONE game, every scene
                                              # tagged with its round + a probe (heap, DOM, listeners, timers, FX plays, store
                                              # slice sizes) each shop; raw-run*.json for per-round tables. --perf-timings adds
                                              # the in-game monitor's spans per wave, --snap 3,13 heap snapshots, --cpu-throttle 4
                                              # A typical game instead of the Ale engine: --board none --bot --apm 40 --no-topup;
                                              # --mode lobby for a rated-style lobby. raw-run*.json also lists every setTimeout
                                              # callback over 12 ms with the stack that scheduled it (slowTimeouts).
                                              # --action-bench: the SAME inputs every round after the probe (a real-mouse
                                              # hover sweep over every card + [data-tip], then 3x roll/buy/play/sell; the
                                              # run is snapshotted and put back), each its own scene (hover#rN, act-roll#rN)
                                              # --profile-re "<regex>": CPU-profile every matching scene, saved per scene
                                              # (profiles-run*.json), so one input reads round over round
                                              # --gpu: a REAL GPU (ANGLE D3D11), headless too; --gpu-trace "<regex>": GPU
                                              # process / viz / cc trace per matching scene (DrawAndSwap, render passes,
                                              # raster, thread busy) into gpu-run*.json; --layers: compositor layer census
                                              # per probe. Draw calls (all WebGL contexts) are counted at every mark.
                                              # --audio: REAL audio (autoplay allowed, output muted); every probe prints
                                              # the decoded AudioBuffer MB still alive after a full GC, split by what
                                              # fetched it (announcer / sfx / created). Climbing = an audio cache leak.
                                              # Also a MEM row at boot (title, no input), the mode home (a real PLAY
                                              # click, then how long the SFX bank took to land) and every round: the sfx
                                              # bank's own counters (decoded MB, LRU MB, evictions, first-play misses and
                                              # their lag), JS heap after GC, measureUserAgentSpecificMemory (the page is
                                              # served cross-origin isolated) and the renderer process's private MB.
                                              # --url <origin>: drive a running server instead (the DEV server:
                                              # VITE_PERF_BENCH=1 npx vite --port N, never 5173). --allow-net <regex>: let
                                              # matching reads through (GET); --allow-write <regex>: the only writes that pass.
                                              # From Git Bash set MSYS_NO_PATHCONV=1, or a regex starting with "/" is
                                              # rewritten into a Windows path.
                                              # --phone: the page is an iPhone in landscape (852 x 393 @3x, iOS UA, touch,
                                              # coarse pointer, standalone), so the REAL phone path runs (lite art + its
                                              # decoded-image LRU, phone layout) and clicks / drags are touch events. With
                                              # --cpu-throttle 5 --headless it is the phone late-game run (2026-11-08);
                                              # CHROME_PATH=<Playwright chrome-headless-shell.exe>. Probes add `shownMB`:
                                              # the decoded size of the distinct pictures on screen.
node node_modules/tsx/dist/cli.mjs scripts/perf-gauntlet.mjs --init-js "<multi-line code>"  # skip npm for a multi-line
                                              # snippet: npm on Windows cuts it at the first line break
npm run perf:gauntlet -- --base <ref>         # another baseline; --a <dist> --b <dist> skips building; --only <dist>
```

- **Builds.** Both are `VITE_PERF_BENCH=1` prod bundles. The baseline is built once per sha in a throwaway worktree
  with its own `npm install` (so its packages resolve to its own sources) and cached under `.perf-gauntlet/`.
- **The late game is what is measured** (owner 2026-10-27: the slow part is turns 9-14, "when a LOT of cards have been
  played throughout the game"). One Dwarf-only Practice game against level-10 bots at a fixed seed (`--seed`), so both
  builds play the identical game:
  - **Turn 1, the owner's board:** a gilded Edward Keg-hands, two gilded Tapkeepers, Mountainbond and Chef Gary Toast,
    built through the game's own paths (God Mode's print action into the shop, three bought copies triple into the
    gilded card, each played from hand). The walk never sells these five.
  - **Every turn, buy and play as many cards as possible** with the Gold topped up to 999: cast Ales and spells as
    they land, buy (refreshing when the shop runs dry), tier up once. **When the hand is full:** sell every non-key
    unit, play the hand (selling a non-key unit again whenever the board fills), sell the non-key units, carry on.
    **A Discover** (triple reward or anything else) takes the middle option and sells the card it gave; any other
    choice gets the balance bot's pick, and the **Ancient awakening** takes the first of the three offered.
  - **Rounds 1-8 are fast-forwarded** (that turn loop, fights played out, all unmeasured). **Rounds 9-14 are measured**
    (`--from` / `--to`): shop idle, tier up + refresh, mouse drags (sell a filler, buy, play, reorder),
    `shop-actions` (the buy-and-play turn), End Turn, the whole fight, the return. Plus title, hero select and run
    start once per run. Real mouse input through CDP; every request off 127.0.0.1 is blocked.
- **Numbers per scene:** worst / p99 / p95 frame, long (2+ refresh intervals), jank (3+), frames over budget,
  main-thread ms per frame (`Performance.getMetrics`), long-animation-frame blocking, and **WebGL draw calls and passes** per frame (mean and
  p95, every context; a pass is one framebuffer bind: each filter pass binds its own target and switching back counts too, so it runs above the number of filters; a frame drawn straight to the canvas binds none). The
  fast-forward's frames are not recorded, so a long one cannot fill the recorder. Judged in the §0 order: worst,
  then long / jank, then p95.
- **Verdict.** A scene **PASSES** only when its worst frame is within 4.17 ms (20% vsync slack) and no frame went
  over. On a display under 240 Hz, or `--headless`, it says `n/a` instead: an interval can never be shorter than one
  refresh, so a 60 Hz panel cannot show a 4.17 ms miss. Headless frame intervals are not real (§3i); judge a headless
  run on `work` only.
- **Blind A/B.** The two builds are shuffled into X and Y and run alternately (X Y Y X ...). A metric names a winner
  only when **every** run of one build beats **every** run of the other **and** the medians differ by a real margin:
  10% on frame times and work (and at least one refresh step on the quantized p95 / p99), 25% on dropped-frame
  counts. Anything else prints `~` (within noise). The **worst** frame is shown but never decides (`·`).
- **Calibration (2026-10-27).** A null A/B of two builds of the same code: p95 / p99 / work agreed within ~5%,
  dropped-frame counts within ~20%, the worst frame differed 2.5x (67 vs 167 ms). The first rule (no overlap alone)
  made ~12 false calls out of 70 there; the margins above make 0. Re-run a null A/B if the machine changes.
- **One run a build is the default** (owner 2026-10-27: "2 would suffice"): a quick screen, about 20 minutes for
  rounds 9-10. On the same identical-builds data, a single pair made a false call on the buy-and-play scene's
  p95 / p99 / work in 1 of 9 pairings (one odd run). So confirm a win with `--runs 2` before shipping it.
- **Running it.** Headed Chrome windows open at 1920 x 1080 on your screen. Keep them visible and leave the machine
  alone; frames that ran while the page was hidden are dropped and counted in a warning.

**The loop it is built for:** pick the worst failing scene, a builder fixes it in its own worktree, a separate critic
agent runs `perf:gauntlet --blind` and picks X or Y from the numbers alone, then names the biggest remaining gap.
Repeat until the critic picks ours. The exit code never fails on the budget: it is a judge, not a CI gate.

---

## 2c. APM on an engine board — `npm run perf:apm` (frames, input latency, backlog)

The scenario the owner named on 2026-11-18 (R-PERF-APM-01): *"when i have a board with cards like Karwind and im
playing APM the game gets bogged down and nearly impossible to play"*. The gauntlet's turn is driven through the
store, so it cannot see input handling, drag code or what queues behind the input. This one drives the Shop by **real
mouse input** and measures the three things "bogged down" can be, separately. Numbers and method:
`docs/devlog/2026-11-18-perf-apm-engine.md`.

```
npm run perf:apm                          # build this tree (VITE_PERF_BENCH=1), 1 run, the report
npm run perf:apm -- --runs 3              # medians and ranges (the machine is usually shared)
npm run perf:apm -- --dist <dir>          # an existing bench dist, no build
npm run perf:apm -- --rate 4 --secs 30    # actions a second (8 by default), burst length (25 s)
npm run perf:apm -- --scene dragons-max   # the same board with Orivax (Shouts trigger 2 more times)
npm run perf:apm -- --guard               # the regression guard: exit 3 when the backlog is not bounded
npm run perf:apm -- --rapid '{"snapStats":false,"dropStale":false,"dedupe":false,"maxSpeed":1,"minIntensity":1}' --roll-step 0
                                          # the same bundle with the rapid-input presentation off (A/B without a rebuild)
npm run perf:apm -- --toggle nofx         # one cost class off: nofx | nofilter | nocardfilter | noanim (what is left without it)
npm run perf:apm -- --profile             # CPU profile: top self time, and WHO called getBoundingClientRect & co
npm run perf:apm -- --release-trace       # from letting go of a card to the next frame: the handler, the rest, the GPU process, by kind
npm run perf:apm -- --trace               # GPU / raster trace summary;  --trace-style: who forced and who dirtied style
npm run perf:apm -- --screencast <dir>    # JPEG frames of five seconds of the burst (to look at, not to measure)
```

- **The scene** (built through the store with the game's own actions, in a seeded Practice game with no clock): a
  gilded Karwind, Firebird, Scalechanter, Embermouth, Herzog, Transcendence, five held cards, Tier 6, the Ancient of
  Bonds awake. **The burst**: buy a Shout minion, play it, cast what it gave, sell it, refresh when the shop is empty,
  by CDP mouse events, at `--rate` for `--secs`; then six seconds with no input.
- **The driver is closed-loop, like a player**: it reads the run before each action and waits for Chrome to take
  each mouse event. A slower page is driven more slowly, so **accepted actions a second is a result**, and at a target
  the page cannot keep up with, every build's main thread is saturated. Compare builds on `ms per accepted action`,
  `actions a second` and `release -> the first frame`; compare frames at a rate both builds hold (`--rate 4`).
- **What it reports**: (a) frame intervals in the burst and the tail; (b) input: press to handler, release to the
  store, release to when the first frame after it really ran (from 2027-01-02; older numbers used its scheduled time and read wrong), Event Timing's slow interactions, and any action the game did not
  accept; (c) backlog, sampled every 100 ms: stat badges whose printed number is behind the run's real number, live
  effects and particles, paced steps waiting (`fx/shopFxQueue.ts`), live timeouts, DOM nodes; peak against idle,
  growth across the burst, and how long after the LAST input each goes back to idle; (d) main-thread time from CDP
  per second and per accepted action, plus the in-game monitor's spans.
- **Run builds round-robin when the machine is shared** (one run of each, then the next round), and read the
  "whole-machine CPU busy" line: a run made while another builder was compiling drives half the actions.
- **The guard** (`--guard`): 97% of actions accepted; no stat badge behind the real number for more than 1.5 s; every
  backlog counter back at idle within 3.5 s of the last input; no counter growing more than 60% across the burst.
  `fx/shopFxQueue.test.ts` is the same contract without a browser.

Baseline, 2026-11-18, RTX 4080 SUPER at 240 Hz, target 8 actions a second, median of three round-robin runs:

| | main (58c8a5256) | this PR |
|---|---|---|
| target 8 a second: accepted actions a second | 5.2 | 5.6 |
| mean frame / p95 / p99, ms | 18.6 / 41.7 / 54.2 | 15.4 / 39.6 / 46.6 |
| frames over 6.25 ms | 94% | 76% |
| release to the first frame, p50 / p95 | 41 / 55 ms | 39 / 53 ms |
| main-thread ms per accepted action (script) | 163 (70) | 142 (56) |
| effects alive, mean / peak | 22 / 33 | 14 / 19 |
| stat badges behind the real number | 97% of the time, up to 8.3 s in a row | never |
| target 4 a second (both hold it): mean frame / frames over 6.25 ms | 14.8 ms / 72% | 11.1 ms / 49% |
| ... release to the first frame, p50 | 37 ms | 27 ms |
| ... main-thread ms a second | 759 | 645 |
| 1.5 a second (normal play): effects alive / badges behind | 11 / 35% of the time | 11 / 35% (unchanged) |

On top of the eight perf PRs of 2026-11-18 (two rounds, a quieter machine): a target of 8 a second went from 6.9 to
7.5 accepted actions a second, a mean frame from 10.2 to 5.9 ms and frames over 6.25 ms from 70% to 24%; at 4 a
second from 5.9 to 5.0 ms and from 25% to 10%.

All of it was measured with the machine's sixteen threads fully busy with other builders' work (the bench's Chrome and
driver at High priority). On a quieter hour the same main was 16.1 ms a frame at 5.1 actions a second and an earlier
build of the PR 10.6 ms at 6.7: the order holds, the sizes move. Re-take the baseline round-robin before judging a
change against it.

What the first pass taught (keep these):

- **"Bogged down" was never lost input.** Nothing in the Shop holds a pointerdown for an effect. It was a saturated
  main thread (a 35 to 50 ms frame for every action) and a board whose numbers were seconds behind the run.
- **Presentation that is right for one action is a queue at eight a second.** A roll that restarts on every action
  never ends; a wave paced 150 ms apart is still firing three actions later. Anything paced in the Shop goes through
  `shopFxLater`, and anything that withholds a number goes through `holdStat`, so the rapid-input rule reaches it.
- **Faster input makes a stale number staler, and a faster build takes faster input.** A roll that every action
  restarts falls further behind the more actions land: behind for up to 1.3 s at four a second, 6 to 12 s at five.
  Frame work alone cannot fix that. Measure the backlog, not only the frames.
- **Do not step a visual counter faster than anyone can read it.** The stat roll stepped on every display frame;
  capping it at 60 a second is invisible and a quarter of the work on a 240 Hz display (R-PERF-APM-02).
- **A read after `body.dragging` comes off is a whole-page restyle inside the handler** (the 2026-10-09 note, hit
  again in `applyDrop`). Read everything the drop needs before the class changes (R-PERF-APM-03).
- **Find the second render.** `render:recruit` calls against accepted actions showed 1.6 renders per action: a state
  setter handed a fresh `Set` with the same contents, and a timer unmounted a number that had already faded. Count
  renders per action whenever a per-action cost looks high.

---

## 3. Render profiling in the browser (we do this together)

The harness can't catch frame drops — those come from the browser painting/compositing. When the game feels
janky (e.g. "frame dropping with tons of magnetics"), here's the routine. You drive; I read the trace and
pinpoint the fix.

**First, always test the packed/prod build, not the dev server.** `npm run dev` runs unminified through Vite
with HMR *and* React **StrictMode**, which double-invokes every render and effect. The packed zip
(`npm run package:desktop`, or `npm run build:web && npm run preview -w apps/web`) is dramatically smoother and
is what players actually run. Always confirm a "slow" report against the prod build before chasing it — it's
often partly the dev overhead.

**Driving a PROD bundle into a measured scene:** every FX / store console handle is DEV-only, so build with
`VITE_PERF_BENCH=1 npm run build:web` and serve with `npx vite preview --port <yours>`: `window.__bench` then holds
the store, the FX overlay and `playDef` (`packages/ui/src/perfBench.ts`; player builds never set the variable). The
2026-09-30 before/after numbers were taken this way, with `origin/main` + `perfBench.ts` as the baseline build.

**Chrome DevTools → Performance panel** (the main tool):
1. Open DevTools (F12) → **Performance**. Set CPU throttling to **4×** to amplify jank (or leave at none for a
   true read). Click record (●), do the janky thing (e.g. run a combat with a full Mech board, or drag a card
   around), stop.
2. Read the **Frames** track: red-cornered/long frames = dropped (>16.6ms). Click one.
3. In the flame chart, look at what dominates the long frame:
   - **Purple "Paint" / "Composite Layers"** = a paint-cost problem. Usually an animated paint property
     (`box-shadow`, `filter`, `drop-shadow`, `background`, `border-radius`). **Fix:** animate `transform`/
     `opacity` instead (compositor-only), or move the effect to a static layer.
   - **Green "Rendering" / "Recalculate Style" / "Layout"** = layout thrash, often a `getBoundingClientRect`
     read interleaved with style writes in a loop/per frame. **Fix:** cache the reads (see §4).
   - **Yellow "Scripting"** with React in the stack = excessive re-render/reconcile. **Fix:** memoize, narrow
     selectors, stabilize props.

**Paint flashing** (fastest way to spot the box-shadow class of bug): DevTools → ⋮ → More tools → **Rendering**
→ tick **Paint flashing**. Green rectangles flash on every repaint. If a *resting* card flashes green every
frame, something on it is animating a paint property — that's the bug. (After the glow→opacity fix, shielded
cards should NOT flash green at rest.)

**Layers panel** (DevTools → ⋮ → More tools → Layers): shows compositor layers. `will-change`/transform
animations should each be their own layer (cheap to move). Too many layers = memory; zero layers on something
that animates = it's repainting instead of compositing.

**FPS meter:** Rendering tab → **Frame Rendering Stats** — a live FPS overlay while you play.

When you hit jank: record a Performance trace of the exact interaction, tell me what you did, and I'll read
the long frames and point at the line. The more specific the repro ("dragging the 4th card", "wave 12 combat
with 5 shielded Mechs"), the faster the pinpoint.

---

## 3b. WebGL FX: shader compiles are the hidden per-frame cost

Everything in §3 is about CSS paint and React reconcile. The Pixi FX overlay has a completely separate — and
much sharper — failure mode, discovered 2026-07-30 and worth its own section because DevTools' flame chart
attributes it to a single unlabelled `getProgramParameter` call and nothing else.

### The defect: a 160 ms freeze on every combat collision

The data-driven FX runtime (`packages/ui/src/fx/`) fires a def per combat moment. Each def LAYER used to
build its own `Shader` in its primitive's constructor and free it in `destroy()` with
`shader.destroy(true)` — `destroyPrograms = true`, which reads as scrupulous cleanup. It was a full GLSL
recompile per fire. The chain:

1. `Shader.from({ gl })` resolves its program via `GlProgram.from(src)`, memoised by raw source in Pixi's
   module-global `programCache`. Fine on its own.
2. `shader.destroy(true)` calls `glProgram.destroy()`, which **nulls that `programCache` entry**. The next
   fire misses and constructs a fresh `GlProgram`.
3. Constructing one runs Pixi's preprocessor chain, and `setProgramName` injects
   `#define SHADER_NAME pixi-program-fragment-<N>` with a globally incrementing N — so the *preprocessed*
   source, and therefore `GlProgram._key`, differs every time.
4. `GlShaderSystem._programDataHash` is keyed by `_key`, so it misses too: `createProgram` +
   `compileShader` ×2 + `linkProgram`, then a **blocking `getProgramParameter(LINK_STATUS)`** while the
   driver compiles. Measured at **68.7 ms** for the posterized-cel particle fragment.
5. Nothing evicts the abandoned `_programDataHash` entries. It was observed growing by one per fire,
   unbounded, for the whole session — a GL program leak on top of the freeze.

A collision fires `strike-impact` + `damage-burst` + `impact-dust` + `self-buff-gold` together, spanning two
distinct shader sources, so it paid ~2 × 68 ms ≈ **160 ms — a ten-frame freeze, every single collision.**

| Measurement (worst frame of a collision) | Before | After |
|---|---|---|
| 4-def collision bundle, first frame | 158–171 ms | **0.3–1.7 ms** |
| One `impact-dust` (1 burst layer) | ~68 ms | < 1 ms |
| One `strike-impact` (4 burst + 1 shockwave) | ~160 ms | < 1 ms |
| GL programs compiled over 10 collisions | 20 | **0** (3 linked once, at load) |

### The rules

- **Never pass `true` to `Shader.destroy()` for an FX shader.** Every FX shader's GLSL is a module constant.
  There is exactly one GL program per source for the life of the page, and holding it is `programCache`'s
  entire job. Freeing it is not tidiness — it discards the most expensive artifact the effect owns.
- **Pool the GPU-backed objects, don't construct-and-destroy them per fire.**
  `particleLayerPool.ts` pools `(Shader, ParticleContainer)` PAIRS for burst/emitter/smoke (they must be
  pooled together — `ParticleContainer.destroy()` destroys the shader it was built with).
  `shaderPool.ts` pools just the shader for the two mesh primitives (ribbon/shockwave), whose geometry is
  genuinely per-fire.
- **Reset pooled state on ACQUIRE, never on release**, and reset it TOTALLY — every uniform and every piece
  of container render state, not a diff, including fields no current caller touches. An early return on the
  release path silently hands out a dirty object, and the resulting bug is intermittent and load-dependent.
  Both pools take the reset as a required argument so a caller cannot forget it, and
  `particleLayerPool.test.ts` / `poolDeterminism.test.ts` assert that a recycled instance wears none of the
  previous tenant's state and is byte-identical to a fresh one for the same seed (burst, emitter and smoke).
- **Make release idempotent, and refuse destroyed objects.** A double release files the same object into the
  pool twice, after which two live effects share it and overwrite each other every frame; at cap the second
  release *destroys* something already queued for reuse. Both pools guard with a `WeakSet` keyed on the
  pooled object itself — not a flag on the wrapper, since callers hand back a fresh object literal. "Only
  one caller calls this" is not a guarantee worth resting on when effects start and stop at arbitrary
  moments.
- **A teardown that kills instances must also stop the transport.** `FxPlayer.destroy()` used to be
  `killAllLive()` alone, leaving `playing === true` — so the next `update()` respawned the layer and
  acquired a pooled pair into an already-orphaned container that nothing would ever release. Pool starvation
  by way of a missing flag.
- **Module-global pools must be cleared when the renderer goes.** `pixiFx.detach()` destroys the stage with
  `{ children: true }`, so a live effect's container dies as a descendant; the pools outlive it. `detach()`
  clears them through the `fxRuntime.ts` registry — a registry rather than a direct import, because
  importing the pool from `pixiFx.ts` would drag the primitives' ~134 kB of GLSL out of its lazily-fetched
  chunk and into the entry chunk.
- **Pre-warm the link at load.** The compile is paid once per source per session either way; the only
  question is when. `ensureDefsReady()` schedules `prewarmFxMaterials()`, which builds one shader per source
  and forces the link with `renderer.shader.bind(shader, true)` (`skipSync` resolves only the program). Note
  it has to WAIT for `pixiFx.renderer` — the primitives' dynamic import usually resolves before the overlay
  finishes `init()`, and a straight-line call there silently no-ops.

### How to re-measure this (it needs a browser, but not DevTools)

`requestAnimationFrame` is unreliable in a background or hidden tab, so drive the ticker by hand and time
each frame synchronously. Paste into the console of a DEV build:

```js
await window.__fx.ready();
await new Promise(r => setTimeout(r, 1500));          // let the pre-warm land
const app = window.__pixiFx.app, A = { source:{x:300,y:300}, target:{x:500,y:300} };
const DEFS = ['strike-impact','damage-burst','impact-dust','self-buff-gold'];
app.ticker.stop();
let clock = performance.now();
const step = () => { clock += 16.67; const t = performance.now(); app.ticker.update(clock); return performance.now() - t; };
for (let i = 0; i < 8; i++) step();                    // settle
const out = [];
for (let c = 0; c < 10; c++) {
  DEFS.forEach(id => window.__fx.play(id, A));
  const f = []; for (let i = 0; i < 75; i++) f.push(step());
  out.push(+Math.max(...f).toFixed(2));                // worst frame of this collision
}
app.ticker.start();
console.log(out, 'programs:', Object.keys(app.renderer.shader._programDataHash).length);
```

Worst-frame values should be **≈ 1 ms** and the program count must **not grow** across the ten collisions.
`window.__fx.poolSize()` reports the particle-layer pool depth (DEV only).

To attribute a suspected freeze to shader compilation specifically, wrap the GL context before firing:

```js
const gl = window.__pixiFx.app.renderer.gl, orig = gl.getProgramParameter; let ms = 0, n = 0;
gl.getProgramParameter = function (...a) { const t = performance.now(); const r = orig.apply(gl, a); ms += performance.now() - t; n++; return r; };
// … fire an effect, tick a few frames …
console.log({ n, ms }); gl.getProgramParameter = orig;
```

---

## 3c. A full-viewport canvas is a compositing layer — create it lazily

The FX overlay is now up to THREE full-viewport WebGL canvases: `.pixifx` (over the cards), `.pixifx-under`
(the dormant shield-bubble canvas) and `.pixifx-below` (the `slot: 'under'` canvas, inside `.app`). Each one
is a GL context, a compositing layer the browser has to blend every frame, and a per-frame clear-and-present
even when it draws nothing.

Two rules came out of adding the third:

- **Create it lazily, and only if something will use it.** `.pixifx-below` is built on the first
  `slot: 'under'` mount, and the pre-warm brings it up early *only* when a committed def actually declares
  that slot. A page whose defs are all `over` never pays for a second context at all. (The same reasoning
  already had `shieldApp`'s ticker stopped: an idle canvas that clears and presents an empty stage at native
  fullscreen resolution, forever, is not free.)
- **Drive extra canvases off the MAIN ticker, not their own.** `.pixifx-below` renders from a listener on
  the main app's ticker and skips the render entirely while nothing is mounted on it. One clock means the
  over and under halves of the same effect can never tear apart by a frame, and an idle under canvas costs
  one array-length read per frame rather than a full clear + present.

### The crate opening's canvas (2026-09-28)

The Collection's crate theatre (`packages/ui/src/progression/crateFx/`) follows both rules: its own Application
exists only while the theatre is open (created on open, `destroy({ removeView, releaseGlobalResources })` on
close), its ticker runs only while the scene has work and stops the frame it settles, sprites are pooled
(cap 260), and the renderer resolution folds in `stageScale()`. The DEV tuner's practice crates are stripped
from production, so to profile the opening on a PROD bundle, build with `VITE_CRATE_PREVIEW=1` (it bakes the
practice-crate listener in; player builds never set it), serve with `vite preview`, and fire
`window.dispatchEvent(new CustomEvent('ascent:cratefx-play', { detail: { mode: 'legendary' } }))`.

## 3d. Shop-phase audit, 2026-08-01 (A/B-measured)

An idle-shop audit against the 240 Hz budget, in a live lobby shop (dev build — magnitudes shift in prod, the
mechanisms don't):

- **The main FX app's ticker presents an empty full-viewport WebGL frame ~240×/s through the whole shop.**
  A/B over identical 8 s windows: ticker running → worst frame 8.5 ms, 3 frames over the 8.33 ms long
  threshold; ticker stopped → worst 4.3 ms, ZERO over. That was the entire residual idle-shop jank on the
  measuring machine. **SHIPPED same day** (`pixiFx.enableAutoIdle()` + a central `wake()`, respecting the
  Skip-combat freeze, called from all 14 audited work-adding sites incl. under-slot mounts). Verified live:
  idle shop self-stops (worst 4.3 ms, zero dropped, unassisted); every channel wakes on fire; the def system
  idles again when a burst ends.
- **The End Turn click no longer runs the 200-sim odds probe** (owner call, same day): `faceOmen` stashes
  `CombatResult.oddsInput` and the UI computes `computeCombatOdds` in idle time after the combat mounts (also
  self-healing a mid-combat resume — the input serializes with the save). ~10 ms off the click; the headless
  full-run benchmark dropped 164 → 136 ms/op. Same `TAG.ODDS` streams → identical numbers.
- The median idle frame sits AT the 4.17 ms budget (4.2 ms) — there is no headroom; anything added per-frame
  drops frames immediately.
- The charge glyph runs two rAF loops (incl. a 980×980 2D motes canvas) for the final `CHARGE_SECONDS` (20 s)
  of every turn — round 1's timer is 21 s, so effectively the whole first turn. Measured harmless on a good
  GPU (the clean ticker-off window had it running); re-check on weak hardware after the ticker fix.
- Healthy and holding: engine 0.03 ms/dispatch; view-building memoized; autosave phase-boundary-only; the
  turn clock externalized; ~450 DOM nodes in shop.

## 3e. Art delivery: never show undecoded art, preload the run's set (2026-09-29)

Owner report: *"seeing a lot of pop in when i watch my friends play when they roll into a fresh shop"*. Remote
players see it worst, but it also happens on localhost (a few blank frames per session: art the old warm-up never
covered, and `no-cache` revalidation of new `<img>` elements). **Measure both**: the prod build throttled
(a bandwidth-capped, latency-adding server with Netlify's default headers; a cold fresh-profile run and a warm
second visit) AND unthrottled on `vite preview` / the dev server. The numbers and the harness are in
`docs/devlog/2026-09-29-art-pop-in.md`.

The rules:

- **Order the pipe; never fire everything at once.** A connection is one pipe. Every art URL (and the SFX bank)
  goes through ONE queue, `assetQueue.ts`, 6 in flight, in lanes: `now` (on screen) → `chrome` (title, board,
  card frames, shop buttons) → `early` (the live set's tier 1-2 cards, heroes) → `set` (the run's pinned pool,
  `poolOf(run)`) → `audio` → `idle` (cards and runes only an unplayable set owns; since 2026-09-30 decoded and
  held like the rest, behind the boot gate below). The old
  warm-up fired ~650 images plus ~430 audio fetches together in alphabetical order, so the card in the shop
  waited behind the whole bundle (6.9 s at 10 Mbps).
- **Never show an undecoded image.** A card's art, frame and hand plate use `useArtFade` (`artPreload.ts`), and
  its small chrome images, portraits and tiles use `FadeImg`: not ready = invisible over a static dark stand-in,
  then a one-shot 180 ms opacity fade. Ready art gets no class and renders exactly as before. "Ready" is checked
  twice: the URL (decoded by the pipe) AND the element (`img.complete` at commit, before paint), because a NEW
  `<img>` for an already-loaded URL can still load asynchronously: on a `no-cache` server (the Vite dev server,
  `vite preview`, Netlify before `_headers`) it revalidates first. That is the local pop-in Mike and Kevin saw
  with no network in play. A new art surface uses `FadeImg` (or `useArtFade`), not a bare `<img>`.
- **A new art family must enter the plan.** New bundled art = a glob in `art.ts` + a lane in
  `preloadPlan.ts`. New public-folder art is picked up automatically (`__PUBLIC_ART__`, derived at build time
  from the files the UI source names, `apps/web/publicArt.ts`); a first-shop public image also needs its
  pattern in `PUBLIC_CHROME_ORDER`.
- **Cache headers are part of the fix** (public art rules revised 2026-11-04, see §3n). `apps/web/public/_headers` makes `/assets/*` (hashed)
  `immutable` for a year and `index.html` `no-cache`. Without it Netlify sends `max-age=0, must-revalidate`, so a
  returning player's browser re-asks the server about every image (722 revalidations in one measured warm
  visit) before it may use its own copy.
- **The boot splash is a LOADING GATE (2026-09-30).** Owner: *"i think id rather load everything. i dont want
  blurry images, i wanna stop pop in."* `Boot` holds the splash until everything a session on the live set can
  show is fetched AND decoded (`preloadBootArt` returns the list, `whenArtReady` waits on it), and the splash bar
  is real progress (`scaleX` on the fill, written at most once a frame, plus a count). While it is up the pipe runs
  16 wide (nothing on screen to protect); it drops back to 6 when the menu opens. Every lane now decodes and holds
  its Image (the `idle` lane used to fetch only, to save ~250 MB): the owner chose zero pop-in over that memory,
  and the cost is measured in `docs/devlog/2026-09-30-art-loading-gate.md`. A new art family MUST join
  `preloadBootArt`'s gate, or it can pop in (only the placeholder safety net stands between it and a blank frame).
- **Since 2027-01-02 the gate leaves out what only OTHER players need** (R-PERF-GAME-ART-HOLD-01): their minion skins
  and the backdrops not on the table, 747 of 3,161 pictures. They load in `idle`, and what shows them waits instead:
  a game does not mount its board until its own seats' pictures have settled (`gameArt.ts`), and a menu surface uses
  `useArtHeld` (all at once) or `FadeImg` (a small face). A new surface that shows another player's minion skin, or a
  new door into a game, needs one of these. A picture every player can meet still belongs in the gate.

## 3f. Menus and Social: lists of real cards, list reads, caches (2026-10-09)

Owner report: *"our social tab takes forever to load and is also laggy"*. Numbers and the measuring rig are in
`docs/devlog/2026-10-09-menus-social-perf.md`. The rules that came out of it:

- **Never read a fact out of a replay jsonb in a LIST read.** `replay->v2->frames->-1->>tMs` over 90 rows made Postgres
  decompress and parse every replay whole (0.6-5 s, statement timeouts). List reads select the stored generated `tp_*`
  columns (`supabase/migrations/2026-10-09-replay-facts.sql`); a new fact a list needs gets a new `tp_*` column, not a
  new JSON path. The full replay is fetched by id, one row, only on Watch.
- **A best-effort read never blocks a page's paint.** The Career paints from `run_history` and joins the telemetry
  probe behind it (`fetchMyRuns({ onHistory })`). Anything that only adds buttons or a chart line streams in.
- **Menu pages are stale-while-revalidate.** A reopen or sidebar hop paints the last answer at once
  (`socialCache.ts`, the Career's `careerLoad.ts`); one request per key in flight; an empty answer never blanks a list;
  the title prefetches on idle. Never `setRows(null)` on open.
- **A list of real `Card`s is lazy and pauses offscreen.** Each card carries looping keyword FX; 25 banners of 7 cards
  was 752 running animations and a 24 ms idle frame. Use `lazyRows.tsx` (`LazyRowsProvider` + `LazyRow`): rows mount
  near the view, one per frame, and far rows get `.is-far` (animations paused). Do NOT use `content-visibility` for
  far rows that come back: un-skipping a row of cards measured a ~290 ms frame.
- **No `getComputedStyle` on a freshly mounted page.** It forces the whole recalc the next frame would have done
  (25-46 ms on the Career open). Read after the first paint (rAF then a timeout), when styles are clean.
- **Memo list rows with stable callbacks and a memoised context value.** A context provider value built inline
  re-renders every consumer through `memo`.

## 3f. Gameplay pass, 2026-10-09/10: the GPU compositor, the style engine and three hidden full restyles

Measured on PROD bench builds (`VITE_PERF_BENCH=1`) in headful Chrome on the 240 Hz panel, driven over CDP. The full
numbers and the method are in `docs/devlog/2026-10-10-gameplay-perf-recruit.md`. What it taught:

- **Count render passes, not just main-thread time.** An idle shop can sit at 240 fps on the main thread and still
  have the GPU process 85% busy. The trace's `SkiaOutputSurfaceImplOnGpu::FinishPaintRenderPass` per frame and
  `Display::DrawAndSwap` duration are the numbers: a heavy board drew **48 render passes per frame** at idle (113 with
  every keyword on screen, which dropped the idle shop to 148 fps). Hide classes one at a time
  (`.x { display: none !important }`) and watch the pass count to find the owner.
- **A `filter`, `mask` or `mix-blend-mode` on a COMPOSITED, ANIMATING element runs on the GPU every frame.** The
  compositor re-applies it as a render pass per frame for the life of the animation. Put the static paint (gradient,
  mask, blur, opacity) on a plain, non-composited CHILD and keep only the motion on the animated element: the paint
  is rasterised once into the layer's texture and the compositor just moves it. CSS applies an element's filter,
  mask and opacity in its local space before its transform, so the picture is identical (Flurry rings, Execute
  arcs/blobs/shards and Rise wisps: 2x crops match to within 15/255). A blend mode has to stay on the moving layer.
- **Pixi's EventSystem forces a layout on every mouse move.** Every `Application` hooks a capture `pointermove` on
  `document` that reads the canvas rect, plus a ticker that dispatches a synthetic `pointermove` while the mouse is
  still. Our canvases are not interactive, so each one is detached right after `init` (`pixiNoDomEvents.ts`). A new
  Pixi Application must do the same.
- **Long `calc()` chains in plain custom properties are re-parsed per element.** `var(--ccw)` substituted the whole
  nested text (`calc(calc(calc(calc(384px * 0.75 * 1) * .75) * .752) * .85)`) into every declaration on every
  element, ~1,700 times per shop restyle. Registering the size chain with `@property` (a `<length-percentage>`
  computes once where declared and inherits as `138.07px`) took a full restyle from 20.7 to 13.5 ms. Do not register
  a variable that can hold a non-length, or that something transitions with `transition: all`.
- **Style cost per element is the recruit ceiling.** Even after that, a full restyle is ~13 ms for ~1,100 elements,
  and a play or sell restyles 300-400 of them (~25-30 us each). Deleting only the ~280 matched rules that use `var()`
  takes the full restyle to ~2 ms. (Superseded by §3h: deletion also removes what renders. Rewriting the values
  halves a cache-miss restyle, and container-query units made it slower, not faster.)
- **Three hidden whole-document restyles, now gone.** (1) A universal, inherited rule on a body class
  (`body.dragging * { cursor }`) restyles everything when the class flips: the cursor is now a veil element
  (`dragCursorVeil.ts`). (2) GSAP `Flip.from` writes `width` / `overflow-y` onto `<body>` and removes them again on
  every call when the body is as wide as the window (always, full screen): `withoutFlipBodyLock` (`stageFlip.ts`).
  (3) A layout read right after toggling a body class forces that restyle inside the handler: read first, toggle
  after.
- **`Flip.from` takes its expensive path on a 0.03 px difference.** Any recorded-vs-current size difference sends a
  card through `getGlobalMatrix` (temp elements + forced layouts); `snapSubpixelSizes` treats sub-half-pixel
  differences as the same box.
- **Filters link their programs on first use too.** `fx/filterPrewarm.ts` pre-links every filter kind the committed
  defs switch on, alongside the primitive warm-up (a Bloom's first play was a 97-132 ms freeze).
- **A picture's first draw uploads it, and an idle minute drops it** (R-PERF-FX-IMAGE-HELD-01). `texImage2D` on an
  `<img>` decodes the PNG again on the main thread (12-18 ms for a detailed 1024 px sheet), and Pixi's GCSystem frees an
  `<img>` texture unused for 60 s, so the hitch comes back. `fx/imagePrewarm.ts` uploads every committed def's pictures in
  the same warm-up and holds them (`autoGarbageCollect = false`), desktop only. Art drawn outside a def needs its own.
- **Tried and reverted:** holding the hover glow (`.cglow`) on its own layer permanently. It halved the hover
  re-raster but added ~10 render passes per frame at idle (a filtered layer costs a pass even at opacity 0).

## 3g. Gameplay pass 2, 2026-10-10: the run-start freeze, and costs that hide outside JS labels

From the owner's 2026-10-10 in-game report: 75-150 ms long tasks with no label, which the monitor blamed on the
last pointermove.

- **Never tear down a GL context the next run will need.** `<PixiFxLayer/>` used to unmount on every return to the
  title. Its `detach()` destroyed the contexts and every linked program, so EACH run rebuilt them in its first shop
  (`getContext` ~760 ms, `getProgramParameter` ~860 ms, as 75-800 ms long tasks). It is now mounted for the whole
  session (the canvas is inert until something fires). The wipe canvas warms on idle at the title, like Discover's.
  A new Pixi `Application` must follow the same pattern: create it once, at boot or title idle, never per run.
- **Every warm-up step is labelled** (`fx:prewarm:<slot>`), so a link that still lands somewhere is attributed.
- **The monitor reads Long Animation Frames.** On Chromium, a frame over 50 ms yields `loaf:<invoker>:<function>`
  breakdown spans and `loaf:style-layout-paint`, recorded at their real times. So a slow frame with no JS label
  still names its script, or says it was the browser's own style/layout/paint. Read `loaf:*` in the hotspots and
  startup records before guessing.
- **Setting `ConvolverNode.buffer` is main-thread work** (~6 ms for a 1.8 s impulse at 96 kHz). Reverb'd FX sound
  layers take a pooled convolver (`acquireConvolver` / `releaseConvolver` in `fx/audioFilters.ts`), returned once
  the tail has decayed, and pre-built on idle once the AudioContext exists.
- **Pixi's `Particle.tint` setter parses colour every call** (`Color.shared.setValue().toBgrNumber()`). Per-frame
  grey tints go through `setParticleGreyTint`, which writes the packed colour directly (pinned against the real
  setter by `particleTintFastPath.test.ts`).
- **`getImageData` on a default 2D canvas is a GPU readback** (a synchronous flush; ~74 ms for the charge glyph's
  300x118 sample). Use `{ willReadFrequently: true }` for a canvas you read, and cache what you derive from it.

## 3h. Restyle pass, 2026-10-11: what a restyle actually costs, and two whole-tree restyles

Measured on PROD bench builds (heavy shop scenario, and a 7-Demon Rad Rachel fight), driven over CDP. Numbers and
method: `docs/devlog/2026-10-11-restyle-pass.md`.

- **A restyle costs per element, and it depends on the style cache.** Blink's matched-properties cache lets an
  element that matches the same rules as one it already styled copy that result (~3 us an element). A new card
  usually misses it (its own inline art/colour values), and a miss costs ~15 us an element on our card rules. A
  roll or a play restyles 200-400 elements, so 3-8 ms.
- **`var()` costs per reference, whatever the variable.** Replacing every `var()` with its literal value halves a
  cache-miss restyle (15 -> 8 us an element). A registered size variable (`--ccw`) costs about the same as a colour
  or a tuner knob, so a size-only rewrite buys a sixth of that.
- **Container query units do NOT make it cheaper.** With `container-type` on each card and its geometry in `cqw`, a
  card remount went from 8.1 to 13.9 ms: Blink restyles a container's descendants during LAYOUT, after sizing the
  container. `container-type` alone made a cache-miss restyle cost ~20 us an element instead of 15. Keep
  container units for genuinely container-sized layouts (Hall warbands), not as a way around `var()`.
- **Deleting rules is not a measurement.** "Delete the matched `var()` rules" read as 13.4 -> 1.9 ms, but it also
  deletes what renders. Rewrite the values instead (freeze each `var()` to its computed value) when you want to
  know what a rule shape costs.
- **Never write a custom property on `<html>` per frame.** The combat auto-ramp wrote `--combat-speed` and every
  float var onto the root each frame for up to ~20 s of a long fight. Every root custom-property write restyles
  the whole document (~1,000 elements, ~19 ms). A Rad Rachel fight sat at 30-40 fps. Now it holds 205-240. The
  ramp records the live speed in memory, and the elements that animate at that speed stamp it on themselves when
  they start (`speedVars`, floatConfig.ts). Re-setting an UNCHANGED value still invalidates, so root writers skip
  equal values.
- **A JS write of a custom property on a card restyles the card's whole subtree** if the property inherits. When
  only the card's own rule reads it (`--hand-glide`), register it `inherits: false`: a write then restyles one
  element instead of ~45.
- **Read every position, then write.** The hand-glide seed read `offsetLeft` after writing the previous card's
  seed: ~16 forced restyles inside one play. Reading first and writing after cut a play's long task from ~30 to
  ~20 ms.
- **A running CSS animation costs a main-thread restyle of its element every frame**, even a composited
  transform/opacity one (Chrome ticks it on the main thread). A heavy board's 43 idle animations cost ~0.15 ms a
  frame. It grows with the count, so do not add a looping animation per card where one shared element would do.
- **Decoding a picture in script does not make it ready to DRAW** (2026-10-25, the return trip's vista, R-PRESENT-36).
  `new Image()` + `img.decode()` fills Blink's cache; the compositor draws from its own, which it fills only when a
  picture is first drawn (big ones, over ~512 KB decoded, are drawn WITHOUT the picture first and filled in later)
  and empties again over time (a warm-up at load had decayed a minute later). Two traps follow. (1) A picture used
  as a CSS `mask` hides everything it applies to until the compositor has decoded it: draw a shape with geometry
  (an SVG `clipPath`, `clip-path: url(#id)`) instead. (2) Big CSS background layers shown for the first time pop in
  late: warm them shortly before they are needed by drawing them once out of sight (behind the game, it still draws
  covered content). `<img decoding="sync">` did not fix (2) for this scene. Measure with a real-GPU Chrome screencast,
  first trip vs second (`docs/devlog/2026-10-25-vista-cold-start.md` has the method).
- **Decoding art ahead does not fix a roll.** Pre-decoding the next roll's art removed all ~60 ms of decode work
  but not one frame over budget: a roll's long frames are its React commit and the GPU upload of full-size art.
  Card-size art would fix the upload, and it is an owner decision (it changes how art is delivered).

## 3i. Mobile pass, 2026-10-18: a renderer without the particle pipe, and what headless phone numbers mean

Measured on PROD bench builds in headless Chromium with iPhone landscape emulation (844x390 at 3x, touch, 4x CPU
throttle) and at 1920x1080 with no throttle. Numbers and method: `docs/devlog/2026-10-18-mobile-perf-pass.md`.

- **Every Pixi renderer must exist AFTER the scene pipes it draws with are registered.** Pixi v8 registers a scene
  type's pipe when that type's module evaluates, and a renderer builds its pipe table once, at `init`. Our
  ParticleContainer and NineSliceSprite users live in the lazy FX primitives chunk, so in a race the board renderer
  came up without `particle`: every particle effect was invisible for the session and render threw
  (`reading 'updateRenderable'`). `pixiScenePipes.ts` imports `pixi.js/particle-container` and
  `pixi.js/sprite-nine-slice` at entry, and `checkScenePipes` reports a renderer that still lacks them. A NEW Pixi
  scene type used only from a lazy chunk (Text, TilingSprite, ...) must join that module. Referencing the class
  is not enough: its module is side-effect-free, so Rollup drops an unused reference.
- **An uninterruptible idle-time step is sized by measured cost, not a fixed count.** The odds probe's 10-sim step
  was a 59 ms task on the throttled phone late-game (`oddsStepper.ts` now aims each step at ~2 ms).
- **Background combat simulation runs in the sim worker, never on the main thread (R-PERF-SIM-WORKER-01,
  2026-11-18).** The odds probe (200 sims a fight) and the board-strength scorer (160 fights a board) were 100 ms a
  round early and 450-600 ms by rounds 10-15, all during the combat replay, with single strength steps of 7-21 ms.
  Both now run in one module worker (`packages/ui/src/simWorker/`): the page posts plain data (`oddsInput`, a
  `BoardSnapshot`), the worker imports the card index and the reference itself and runs the same pure probes with
  the same seeds, so results are byte-identical (`simWorker/handler.test.ts`). Any NEW batch of `simulate()` calls
  the UI wants (a preview, a what-if, a backfill) goes through that worker: add a message to `protocol.ts` and a
  case to `handler.ts`. The main-thread path is a fallback only (no Worker, or it failed): steps sized by measured
  cost, and never in a slice the browser had to force while a fight plays. Triage switch:
  `localStorage['ascent:simWorker'] = 'off'` keeps the work on the page.
- **A drag re-layerizes every frame (Chromium; measured 2026-10-29, cheap).** `Layerize` runs on every drag frame.
  It is the dragged card (hiding `.dragcard` removes it) and mostly its 3D tilt, not `zoom` (forcing `zoom: 1` changed
  nothing). It is ~0.1 ms a frame unthrottled, so it was left alone. The real drag costs were the pickup, the drop and
  the slot crossings (next bullet).
- **Pickup, drop and slot crossings (2026-10-29, R-PHONE-DRAG-02; `docs/devlog/2026-10-29-mobile-drag-smooth.md`).**
  `.roundrail-wrap.dragging *` shared its class with `body.dragging`, so every pickup and every drop restyled the whole
  document (476 elements). And every slot crossing ran `Flip.from` + `Flip.getState`, two forced style + layout passes
  for a flip the capture completed in the same task (the `!important` CSS transition was always the visible glide).
  Both are gone; `bodyClassRestyle.test.ts` and `dragSession.test.ts` pin them.
- **The phone diagnostics are on in every phone session, so they get the frame budget too (R-PHONE-DIAG-COST-01,
  2026-11-04).** A crash-log step that repeats every round is a `crumbTick` (memory + animation count, no style or rect
  read); the full `crumb` scan (up to 6,000 `getComputedStyle`) is for one-off steps only. The perf log measures its
  payload once per store and stores at most once a minute.
- **Phone-only budgets go through `deviceClass.ts` (`isPhone`).** Phones get 60% FX particle and filter ceilings
  (`fxBudgetConfig.ts`); desktop, laptops and tablets keep theirs.
- **Reading headless phone numbers:** SwiftShader draws everything in software, so multi-second frame gaps with
  an idle main thread (`GLContextEGL::MakeCurrent` blocked on the GPU thread, DOM raster flushes of 400+ ms) are a
  software-GPU artifact. Main-thread numbers (busy %, long tasks, script/style time) are reliable; GPU-side frame
  spikes need a real device (Safari Web Inspector timeline on an iPhone).
- **Chromium emulation is not WebKit (2026-10-25, R-PHONE-PAGESCALE-01).** A phone layout that looks right in every
  Chromium capture broke on a real iPhone: WebKit lays out CSS `zoom` differently (registered `@property` lengths zoomed
  twice, small text lifted to 9 screen px). Phones now scale the page instead of the stage. Check any phone change in
  WebKit too: `npm run build:web && npm run phone:webkit` (Playwright WebKit as an iPhone, Home Screen app and Safari
  sizes, with layout checks; `npx playwright-core install webkit` once).

## 3j. Desktop jank pass, 2026-10-21: featureless `:has()` subjects and body-class rules

Numbers and method: `docs/devlog/2026-10-21-desktop-jank.md` (five interleaved full games per build, recruit frames
over 6.25 ms down 39%, combat 18%).

- **A `:has()` rule with a featureless subject restyles a whole subtree.** `.cardref:has(.plate-frosted) .cardref-inner
  > :not(.card)` made Blink restyle every descendant of any element whose `:has()` state changed, and `.app` /
  `<body>` change on nearly every commit: 700-1,000 elements, 5-21 ms on every buy, sell, play, hover and combat
  entry. Name the subject (`.kwdefs`). `featureSubjects.test.ts` enforces it.
- **An attribute guard does not keep a `:has()` rule off desktop.** Selectors match right to left; a touch-only rule
  goes inside `@media (hover: none) and (pointer: coarse)`.
- **A body-class cursor rule is a whole-page restyle** (the aim cursor, like the drag cursor before it). Hide the
  cursor on the element under the pointer (`aimCursorHide.ts`).
- **Warm GPU layers behind the boot splash on desktop** (`bootWarm.ts`), keep the ranked gate layer for the session;
  phones stay lazy.
- **Harness trap:** a CDP `Runtime.evaluate` appears as `EvaluateScript` with no URL. Check for a
  `blink.mojom.DevToolsSession` parent before blaming the page.

## 3k. Hand-buff pile-up, 2026-10-22: a JS-driven card pop re-rasters the card every frame

Numbers and method: `docs/devlog/2026-10-22-hand-buff-pileup.md` (R-PERF-HANDBUFF-01).

- **A `react` FX layer's pop is not on the compositor.** Its playhead is written from JS each frame, and a scale set
  from the main thread makes Chrome re-raster the element at the new scale every frame. Eight hand cards popping
  together: 1.3 s of GPU raster in 2.8 s, the WebGL overlay blocked behind it (the HUD shows it as `fx:render`).
  While 2+ whole cards pop, each now gets `will-change: transform` for its pop (`PROMOTE_AT` in `react.ts`).
- **Count the DOM before the particles.** The same eight plays without the pop were 3-5 frames over 6.25 ms; with it,
  78-83. Particle budgets alone would have moved the HUD's particle counter and not the frames.
- **Per-def budgets now exist across calls.** `DEF_PARTICLE_BUDGETS` (fxBudgetConfig.ts) caps one def's live particles
  (thin, then shorten, then trim); `PlayDefOptions.dedupeKey` keeps one live play per key. Use them for any cue that
  several watchers or a chain can fire on the same target.

## 3l. Network egress, 2026-10-26: measure bytes, not just frames

Supabase bills egress (REST responses with their headers, Edge Function answers, Realtime frames). Measure it with a
measurement build (`VITE_EGRESS_METER=1 npm run build:web`, then `window.__egress.table()` in the console) or the
headless probe (`node scripts/egress-probe.mjs --scenario menus|versus|duos|spectate|idle --name ClaudebotN --profile
<dir>`), which counts wire bytes per account and endpoint. The rules that came out of it: every timer that asks the
server backs off when nothing changes and stops when it no longer applies (`net/backoff.ts`, R-NET-BACKOFF-01); never
subscribe to a row that a heartbeat rewrites (R-NET-REALTIME-01); read a round only once it is committed
(R-NET-ROUNDS-01); a launch read of an append-only table keeps its last answer and asks for newer rows
(R-NET-CACHE-01). Numbers: `docs/devlog/2026-10-26-supabase-egress.md`.

## 3m. Image memory over a game, 2026-10-30: never put a `url()` in an inline custom property

Owner, via the lead: performance degrades over a game, worse on phones. Numbers and method:
`docs/devlog/2026-10-30-image-redecode-creep.md`.

- **A `url()` that reaches a property through `var()` from an INLINE style is a new image value on every element.**
  The medallion tint overlay set `--cgem-artsrc: url("…")` per card and the stylesheet masked with
  `var(--cgem-artsrc)`. Every medallion that mounted (and a trigger pulse remounts one) asked the network stack for
  the picture again: ~300 requests a round for the same 10 medallions, each fetched and decoded again. A literal
  `url()` in a stylesheet rule is one value shared by every element it matches and is loaded once. Pick the image
  with a class or data attribute (`.cgem-tint[data-art=…]`, `mechMedallionMaskCss`), never an inline url var.
  (`--plate-frost-mask` on the frosted plate still uses the old pattern; it is rare and was not seen in the census.)
- **Count the requests, not the bytes.** `performance.getEntriesByType('resource')` only sees loads that missed
  Blink's memory cache, so a climbing `decodedBodySize` sum with a flat distinct-URL count is a re-fetch loop.
  `npm run perf:gauntlet -- --round-probe --img-census` prints it per round with the URLs, the renderer's image
  decode tasks (a light trace) and process memory, and FAILS (exit 3) when a round from 3 on asks for more than 25
  images (150 with `--lite-art`, the phone art path, whose LRU drops art on purpose). `--mem-infra` adds Chrome's
  own allocator dump per probe, which is how to split renderer memory into images (`web_cache`, `discardable`,
  `cc`), audio (`partition_alloc/partitions/array_buffer`), Blink (`blink_gc`, `partition_alloc/partitions/buffer`)
  and WebGL before guessing.
- **Never decode() art the pipe already decoded** (R-PERF-ART-DECODE-ONCE-01, 2026-10-30). `useArtFade` used to call
  `img.decode()` on every art image's load event: ~1,300 compositor decode requests a round (the trace's
  `LayerTreeHost::QueueImageDecode`) and 200-700 ms of decode-worker time, for pictures the boot gate already held. A
  ready URL now settles at once (the element paints with `decoding="sync"`, so never blank); only art the pipe has not
  decoded waits on decode(). `--img-census` fails a round over 100 script decodes.
- **Desktop renderer growth that is left (#2462) is not images.** After the fix, `web_cache` (156 MB), `discardable`, the
  `cc` tile memory and the GPU process's shared images are flat or bounded; the renderer still grows (~34 MB a round
  headless, seed 424242), in `partition_alloc/partitions/buffer` (in steps), the SFX cache filling to its cap
  (`array_buffer`, R-AUDIO-MEMORY-02) and `blink_gc`. See the devlog for the per-allocator table.
- **A Web Audio ConvolverNode is ~60 MB of renderer memory at a 96 kHz context** (R-PERF-SHARED-TAIL-REVERB-01,
  2026-10-30; `docs/devlog/2026-10-30-reverb-convolver-memory.md`). Its partitioned impulse and FFT buffers live in
  Blink's `partition_alloc/partitions/buffer`, and building one costs ~6 ms of main thread. That was the whole
  "buffer grows in 60 MB steps" mystery: stubbing `createConvolver` kept the partition at ~60 MB all game. Never build
  one per play. A voice whose tail is linear after the send (the soft-tail voice) shares ONE convolver per (bus, tail
  length), built when audio starts: the falling gate's four reverb crank layers used to build four on every fight (a
  155 MB allocate-and-free and ~25 ms of main thread as the gate lifted). The effect-layer pool keeps at most 2 idle
  nodes per impulse (it kept up to 8, so its high-water mark stayed resident). To find this kind of thing: a
  memory-infra dump every second beside the game state (the watcher in the devlog), then A/B a stubbed API with
  `perf:gauntlet --init-js`.

## 3n. Art pop-in, 2026-11-04: measure a RETURNING visit, not a fresh one

Owner: *"i am seeing a ton of art pop in"*. Numbers and method: `docs/devlog/2026-11-04-art-pop-in-probe.md`.

- **Measure pop-in with the probe, on a prod build.** `?popin=1` (works on Netlify; or the Dev menu) logs each image not ready
  at mount, by cause: `not-in-plan`, `pipe-pending`, `network`, `revalidate`, `disk`, `redecode`. `npm run perf:popin` walks a
  `VITE_PERF_BENCH=1` build headless. `--headers expire:<s>` is a returning player, `--gpu --trace --no-probe` the compositor's
  own decode counts. It cannot see a blank tile on a moving layer: that needs a real GPU and a screen recording.
- **An expired copy pops in on every mount.** A new `<img>` reuses the in-memory copy only while it is fresh. Never put
  `stale-while-revalidate` on art: it lets a whole session run on expired copies (R-PERF-ART-STAYS-FRESH-01). A fresh-profile
  test cannot see this, so always run `expire:` too.
- **Playwright `page.route` turns the HTTP cache off.** Block hosts with `--host-resolver-rules` when cache behaviour matters.
- **A CSS mask loads in CORS mode, and there is one memory-cache entry per URL** (R-PERF-ART-MASKS-HELD-01). A URL used as a mask
  and as an `<img>` evicts itself, and holding both under one URL makes it worse. Write every mask `url('/x.webp?mask')` and add
  it to `PUBLIC_MASK_ART`; a test checks both.
- **Benchmark alone.** A test suite running beside a walk tripled decode counts and looked like a regression. Throw such runs away.
- **The plan is checked against the disk** (R-PERF-ART-PLAN-COMPLETE-01). A new image must be planned, or exempt with a reason
  in `artPlanCoverage.test.ts`. Names built from a constant are invisible to `publicArt.ts`: that is how 249 plate files hid.
- **Holding an Image holds the bytes, not the pixels.** The compositor's decode cache is far smaller than the art set, so the
  gate's decodes do not last. `decoding="sync"` turns a re-decode into a late frame instead of a blank one.

## 3o. Duos audit follow-up, 2026-11-10: "compositor-only" loops still cost the main thread, and where clicks hid work

Numbers and method: `docs/devlog/2026-11-10-duos-perf-wins.md`.

- **A frame loop on the page makes every CSS animation tick on the main thread.** Two `requestAnimationFrame` loops run
  on every frame of an idle shop (the always-on `perfMonitor` sampler and a Pixi ticker). A main frame is therefore
  produced on every display frame, and on each one the browser also updates every running CSS animation: a style pass
  for each animated element, even when the animation is opacity / transform only. With both loops parked (a probe, not
  a change) an idle shop with the next-foe ring breathing did 13 to 38 ms of main-thread work a second, against 200 to
  345 with them. So "opacity and transform only" keeps a loop off PAINT, not off the main thread: count the looping
  elements, and judge a loop by a trace of an idle screen, never by the property list.
- **A scale animation over a CSS filter that sits on an `<svg>` root re-layerizes the page every frame.** The next-foe
  ring (`.lrv-foering`) carried two drop-shadows on the svg root and breathed in scale: 81 to 115 ms of `Layerize` a
  second. The same two drop-shadows on the `<polygon>` inside (painted within the svg, no compositing effect of its
  own) cost 0, and the picture is the same. An opacity-only breath over the root filter also cost 0: it is the SCALE
  over the filter that does it.
- **One slice costs more to restyle than the rest of the rail.** An animated element inside the next-foe slice
  (`.lobbyseat.foe`) costs about 45 ms of style a second; the same element in another slice 6 to 9, in `<body>` 3. The
  `.foe` class alone moves it. Not explained yet (ruled out: the slice's `z-index`, its filter, its transitions, the
  ring, the swords).
- **Do not measure inside a commit.** `ClampedName` fitted every rail name in its layout effect and
  `useBottomLeftAnchor` re-measured on a run swap, so the Duos teammate swap forced the new screen's style and layout
  inside its own task. Write in the effect; read in a `ResizeObserver` callback (after the frame's own layout).
- **The first click of a session must not build things.** The AudioContext and its graph (48 ms) and the hero
  ceremony's WebGL context and shader link (67 ms) were created inside the click that first needed them. Build on idle
  time while the screen before it is up (`warmAudioGraph`, `prewarmHeroCeremonyFx`); desktop only, phones keep the
  lazy path.
- **A CPU profile's self time is a sum, not a moment.** "`drawImage` 30 ms" in the pass's profile was 0.5 ms on each
  of some hundred frames of the plate dissolve, not one 30 ms call. Bucket the samples by time before naming a frame.

## 3p. Keyword auras, 2026-11-18: count layers and animations PER CARD, and bake a loop that cannot be made cheap

Numbers and method: `docs/devlog/2026-11-18-perf-keyword-loops.md`. Rule: R-PERF-KEYWORD-AURA-01.

- **A per-card loop is multiplied by the board.** Rise (27 wisps and a dome), Execute (3 rings and 12 shards of 3
  pieces), Flurry (7 rings) and Rebirth's crown each followed every rule above (transform and opacity only, static
  paint on a child) and still cost 20 to 37 compositor layers and 9 to 46 running animations per minion. Every keyword
  on 14 cards: about 1,500 layers, 1,225 animations, 37 to 65 ms a frame in an idle shop on an RTX 4080. A loop that is
  cheap once is not cheap fourteen times: budget an always-on card effect at ONE layer and ZERO CSS animations.
- **The fix is a capture, not a cut.** `scripts/kwfx/capture.mjs` plays the authored aura in headless Chrome, seeks it
  frame by frame and packs one loop into an animated AVIF (`apps/web/public/kwfx/`). The card shows that picture on one
  `will-change` element (`.kwfx`, `kwfx/kwfx.ts`). Chrome advances an animated image on the compositor and decodes a
  frame once for every element showing it, so 14 cards cost what one does and the main thread does nothing. The same
  scene after: 200 layers, 35 animations, 4.2 ms.
- **An aura's `mix-blend-mode` was blending with nothing but itself.** Every aura root has a transform, so it is a
  stacking context and its screen-blended children never saw the card under them: 28 blend passes per Rise card for a
  picture that is a plain RGBA group. That is also why a transparent capture of the group is exact. Before adding a
  blend mode to a layer, check what its nearest stacking context is.
- **AV1, not WebP, for a soft moving picture.** The same 299 Rise frames: 2.7 MB as an animated WebP (every frame is
  nearly a key frame), 0.18 MB as an animated AVIF (each frame predicted from the last).
- **An animated image plays at up to about 90 pictures a second in Chromium, and no faster** (measured 2026-11-19 with
  a frame-numbered probe on a 240 Hz clock, `docs/devlog/2026-11-19-kwfx-60fps.md`). A frame of 10 ms or less is held
  for 100 ms (an old Blink rule for broken GIFs), so 100, 120 or 240 a second all play at 10. 90 plays, but each
  picture is held for an uneven 1 to 4 refreshes of a 240 Hz display. The auras ship at **60**: it divides 60, 120 and
  240 Hz evenly; doubling from 30 cost about +1.2 MB of desktop download and +90 to +180 ms/s of off-main-thread decode
  with every aura on 14 cards, and no measurable frame time. `capture.mjs --fps N` re-bakes at another rate and
  refuses above 90. Interpolating per display frame on a shared canvas worked but cost about 4x the GPU time of the
  images; keeping Flurry live (even without its blend mode) cost 7.5 ms a frame on 14 cards. Neither ships.
- **An animated image cannot be paused or offset.** Where the live loops were paused (`body.modalup`, far menu rows) the
  element swaps to a still of frame 0. Every card showing one picture is in phase; cards that mount together already
  were.
- **Retuning.** The live DOM aura still renders in DEV whenever a tuner has moved a value, with
  `localStorage['ascent.kwfx'] = 'live'`, on phones, and until the pictures have loaded. After a retune run the capture
  again; `kwfx.test.ts` fails while the manifest's signature does not match the aura sources.
  `scripts/kwfx/compare.mjs` differences live against baked on the card, frame for frame, and
  `scripts/kwfx/measure.mjs` / `measure-combat.mjs` are the keyword scenes.

## 3q. Phase transitions, 2026-11-18: the compositor drops the big pictures a phase is not showing

Numbers and method: `docs/devlog/2026-11-18-perf-phase-transitions.md`.

- **A big picture that is off screen for a phase is decoded again when it comes back.** The compositor draws CSS
  backgrounds and `<img>` from its own decode cache, which has a budget. The game's full-screen pictures are a lot to
  hold in it: backdrop, both boards and their shadows, the gate, the return trip's five 2560 x 1440 layers. The ones
  not drawn right now are the first to go. (Which budget is not established: raising Chrome's discardable GPU limit to
  1 GB did not stop it.) Holding an `Image`, or
  `img.decode()` at boot, does not keep them: that fills the same cache. The decode runs on a worker, but the frame that
  needs the picture cannot be shown without it, so the main thread sits in `WaitForCommitCompletion` for the whole
  decode (25 to 110 ms for these).
- **Find them with a trace, by URL.** Categories `devtools.timeline` + `disabled-by-default-devtools.timeline`: every
  `Decode LazyPixelRef` carries a `LazyPixelRef` id, and the `PaintImage` event before each `Draw LazyPixelRef` with
  the same id carries the URL and the source size. `performance.mark()` calls (category `blink.user_timing`) put the
  phase flips on the same clock.
- **A picture that must be ready every time goes on a canvas the page keeps** (`heldArt.ts`): decoded once off the main
  thread (`createImageBitmap`), drawn in on an idle slot, shown as a texture with nothing to decode or raster. Size
  the canvas to what is drawn, not to the file. Count the bytes you hold (`heldArtStats()`).
- **A picture that stays a CSS background can be asked for early** (`decodeAhead.ts`): `img.decode()` on hover or on
  the press runs the decode without holding a frame. It still has to be uploaded and rastered when drawn (measured: a
  14 ms upload and a 25 ms raster for the 3840 px combat board), so this halves the hitch, it does not remove it.
- **A layer inside a big zoom is drawn again at the zoomed size unless it says `will-change: transform`.** The dive
  through the Shop door scales its stage 18x. The door's three small pictures had `will-change: opacity` only, so the
  compositor re-rastered them at up to 8x in the dive's first frames (30 to 60 ms on the GPU main thread, which also
  presents frames, so the dive itself stalled). A 201 px picture has no more detail at 8x.
- **Dissolving a stacking context re-rasters everything inside it.** `.app.combat { z-index: auto }` switched the
  combat z-ladder on at the End Turn press, with the whole Shop still on screen behind the falling gate: every layer of
  it was repainted and rastered again (20 to 30 ms of GPU work in the press frame; the worst frame at the flip fell from
  about 50 ms to about 30 with the switch moved under the gate, `.app.combat.staged`). The same switch still happens on
  every hand-card hover (`body:not(.dragging) .app:has(.row.hand .card:hover) { z-index: auto }`) and under
  `body.modalup`: not measured here, a lead for the recruit phase.
- **A warm-up that plays a transition invisibly is itself a hitch.** The fight-end warm-up decoded and rastered the
  whole return trip behind the game while the fight's last hits were on screen. Prefer making the art impossible to
  drop (above) over drawing it early.
- **Card frames are 1086 x 1448 files drawn about 150 px wide.** Each one that falls out of the cache costs a 17 to
  54 ms decode in the middle of a turn or a fight. Not fixed here (it needs right-sized copies from the art pipeline);
  see the devlog's follow-ups.

## 3r. Card raster, 2026-11-18: static filters are free until the tile is painted again, so stop painting the tile

Numbers and method: `docs/devlog/2026-11-18-perf-card-raster.md` (R-PERF-CARD-LAYER-01). Bench:
`scripts/perf-card-raster.mjs` (one late-game state, buy / refresh / tick / sell / play, stylesheet variants run in
turns in the same page, `--trace` for GPU raster time, `--shots` + `perf-card-raster-diff.mjs` for the pixel proof).

- **Ask "what gets painted again", before "what is expensive to paint".** With GPU raster a tile is about as wide as
  the window, so a row of cards shares its tiles. One card changing repaints the row, every static filter in it and
  its art. Removing filters one at a time moved a late buy by a few points each; giving each card its own layer
  (`will-change: transform`) with nothing removed did as well as removing all of them, halved GPU raster time and
  left the page with fewer layers.
- **Then the filters stop mattering.** With the cards isolated, every filter, shadow and text shadow on every card is
  under 10% of the remaining raster. Do not bake card shadows into images for speed: it buys almost nothing, and their
  radii are fixed px on a card that scales with the window, so a baked copy is a different picture at every other size.
- **A layer hint is not free of side effects. Measure the picture, not just the frames.**
  - A layer under a ROTATED or fractionally placed transform is drawn through a second resample: a hand card on a
    1:1 layer is 24 to 34% softer. **Supersample the layer instead of giving it up** (R-PERF-HAND-LAYER-01,
    `docs/devlog/2026-11-19-perf-card-raster-2.md`): an outer wrapper with `will-change: transform` drawn at
    `scale(1 / k)` and an inner one scaling the content back by `k`. Chrome never rasters a `will-change: transform`
    layer below 1:1 in its own space, so the texture holds the content at `k` and the tilt is drawn down from it.
    `k` = 1.35 matched a direct paint (edge energy -8% to +5% per card); 1.25 is softer, 1.5 and 2 crisper. Drop both scales in the state the
    player reads up close (the hover pop), so that one is rastered natively. Keep every moving transform on the
    element OUTSIDE the layer, so nothing that animates it can repaint it.
  - **Do not spread a mount over several small commits to save a frame.** Every commit pays a fixed 2.5 to 3 ms of
    style and about 2 ms of paint and layer update in this app, however few elements it adds: six one-card commits
    measured no better than one six-card commit on a Shop refresh.
  - A layer on an element with a fractional LAYOUT position snaps to whole pixels (up to half a pixel, sharpness
    unchanged). `will-change: opacity` avoids the snap by keeping the sub-pixel position, and repaints the layer on
    every move for it: no gain.
  - The element becomes a stacking context. Check what its children used to sort against.
  - More layers is not better: badge and number layers under the card layer made every scene slower (195 vs 112).
- **`Page.captureScreenshot` hangs in headless Chrome on a full late-game screen** (more than about 20 cards, or
  anything at DPR 2 at 1080p). Capture a row at a time, with a timeout. The page holds about 180 MB of GPU image cache
  in that state, and the hang tracks content, not any one element.

## 3s. The Shop's per-action commit, 2026-11-19: keep the layer list still

Numbers and method: `docs/devlog/2026-11-19-perf-commit-floor.md` (R-PERF-ROW-SLIDE-01, R-PERF-BADGE-POP-01,
R-PERF-HOVER-SUBJECT-01).

- **`Layerize` is a per-frame cost you can cause from script.** A script write of `transform` on a layer (a GSAP
  tween) and an ADDITIVE Web Animation (`composite: 'add'`, which never runs on the compositor) both make Blink rebuild
  the page's layer list on every frame they run. It was the largest single slice of a Shop action. Slide with a Web
  Animation of `translate` (`rowSlide.ts`); pop in the replace mode unless another pop must multiply with it.
- **`:hover` in front of a featureless subject restyles every hovered element's subtree**, in every screen, because
  the invalidation set is per pseudo-class for the whole stylesheet. Name the subject, or use an attribute the page
  sets (`pointedBoard.ts`). `hoverSubjects.test.ts` enforces it for `:hover`, `:active` and the focus pseudos.
- **Split one action before optimising it**: `npm run perf:apm -- --per-action --per-action-trace` gives each action's
  script / style / layout / paint, elements restyled and renders.

## 3t. The Tier badge glow, 2026-12-16: an effect on every high Tier card has to hold still

Numbers: `docs/devlog/2026-12-16-static-tier-glow.md` (R-TIER-AURA-01).

- **"Only opacity and transform" did not make it free.** Up to 24 motes per card, two animations and one layer each, plus
  two breathing glows, took the late-game Shop from 12.2% late frames to 18.9%. Holding the light still gave nearly all of it back.
- **Count animations times cards on screen.** One moving copy (the Summary gem) is fine; a copy per card is not (§3p).
- `tierAura.test.tsx` fails if a card's glow rule gets an `animation` or `will-change`.

## 3u. Code review pass, 2027-01-01: loops, root classes, idle canvases

- **The `filter` on a looping element hides in plain sight** (§3f says why it costs). The lit Tier pips (two shadows and a mask, one copy per
  pip, all Shop phase long), the triple arrows and the Versus Ready gem each animated the element that held their paint. Loop a plain
  wrapper, keep the paint on a still child, and give the wrapper the SAME box as the child: a wrapper without the child's padding moved
  the pips' halo by a fraction of a pixel (up to 21/255). R-PERF-LOOP-STATIC-PAINT-01.
- **`:where()` and `:not()` do not hide a class from the style engine.** `:where(.app:not(.combat) .row) > *` has no weight, but `.combat`
  on `.app` still restyled all 160 elements of a test page (5 after). Same for `.app.staged .lobbyrail *`. Put the class on the subject's own
  parent, or drop it. R-PERF-APP-CLASS-01; `bodyClassRestyle.test.ts` reads inside the functions.
- **An equal custom-property write costs nothing in Chromium.** `setProperty('--x', sameValue)` on `<html>` restyled 0 elements (a changed
  value: all of them), so a guard in front of it saves only the string.
- **An empty box on an extra canvas is a full-screen clear and present every frame.** R-PERF-FX-UNDER-IDLE-01.

## 4. Established anti-patterns (don't reintroduce these)

These are the rules the audits surfaced; the codebase already follows them — keep it that way.

- **Never animate `box-shadow`, `filter`, `drop-shadow`, `background`, or `border-radius` in a REPEATING /
  looping animation.** They repaint every frame, so a loop repaints forever. Animate `transform`/`opacity`
  only in loops (compositor-only). For a breathing glow, put a *static* box-shadow on a `::before` layer and
  animate its **opacity** (see `.card.compact.dscard::before` + `@keyframes kwglow` in `styles.css`). A
  **one-shot** transition or non-looping animation (a single fade/pop that runs once and stops) MAY animate a
  paint property when it reads better — profile it first to confirm the single repaint is cheap.
- **An always-on card effect gets ONE layer and NO CSS animation per card** (§3p). A loop of many moving pieces is
  baked into a looping picture from its authored DOM (`scripts/kwfx/capture.mjs`), never shipped as the pieces.
- **Don't read layout (`getBoundingClientRect`, `elementFromPoint`) per frame**, especially after a style
  write — that forces a synchronous reflow (layout thrash). Cache rects once per drag in a ref (see
  `targetRectsRef` / `insertRectsRef` in `Recruit.tsx`).
  The legitimate alternative for event-driven visuals is **one read at spawn, then never again**: FX anchors
  (`fx/playDef.ts`) and combat floats (`choreo/channels/float.ts`) each take a single `layoutRectOf` reading
  when they fire and hold it for their whole (sub-second) life. Measured cost of a burst's worth: 8 reads is
  0.00 ms median / 0.10 ms p95. Something that must genuinely *track* a moving unit wants an attached
  primitive, not a per-frame re-read.
- **Memoize list items rendered every beat/frame.** `Unit` is `React.memo`'d with a *value* comparator (the
  combat frame rebuilds fresh objects each beat, so reference compare misses). Keep props referentially stable
  so the memo can actually skip. Better still, keep short-lived transient DOM *out* of the memoized item
  entirely: combat floats used to be children of `Unit`, which forced a per-uid bucketing `Map` (rebuilt on
  every spawn AND expiry) purely so the comparator had a stable array to compare. Moving them to a
  board-level overlay deleted the Map and stopped units re-rendering for a number at all.
- **Don't put high-frequency state (a ticking clock) in a component that renders a large tree.** The recruit
  timer's `seconds` used to live in `useState` inside `Recruit`, so it re-rendered all ~17 cards once per
  second. It now lives in an external store (`turnClock.ts`); only the tiny ring/rope subscribe to live seconds,
  while the big tree subscribes to the derived `timeUp` boolean (changes once per turn). Pattern: isolate a
  frequently-changing value into its own store/subscriber so only what *displays* it re-renders.
- **Don't render the whole shop screen from one component's return.** `Recruit` subscribes to the whole
  `run` and holds ~40 pieces of local state; until 2026-09-16 every one of them changing (a drag decision,
  an aim target, a loss-tally tick, an overlay toggle) reconciled the ENTIRE screen — measured at
  `render:recruit` 106 ms worst in the owner's 240 Hz capture. The rows (`TavernRow` / `WarbandRow` /
  `HandRow`), the controls (`ShopControls`) and each overlay are now `React.memo` components at the bottom
  of `Recruit.tsx`, fed only the slices they render from. Keep it that way: a NEW piece of JSX in `Recruit`
  goes into the subtree it belongs to (or a new memo'd one), its handlers are `useCallback`s (or a stable
  wrapper over a ref for closures that must see the latest render — see `endTurnStable`), and a prop that
  is an object or array is memoized or derived from the view caches. Before/after in
  `docs/devlog/2026-09-16-perf-recruit-split.md`.
- **Don't put the pointer's state in the component that renders the screen.** The live drag, its drop-gap
  decision, the aim target and the zone glows lived as `Recruit` `useState` until 2026-09-17, so every slot
  crossing reconciled the shop (28 `recruit renders` per 100-move drag). They live in `dragStore.ts` now — an
  external store the rows, `DragOverlay` and `RowFlip` subscribe to by SLICE (`useDragSlice`), while `Recruit`
  subscribes to none of it. A new piece of pointer-driven state goes there, and the component that draws it
  subscribes; the drag session (`startDragSession`) publishes decisions, never `setState`. `dragSession.test.ts`
  is the source contract: the move flush reads no layout and calls no React setter.
- **A class toggled on `<body>` must never sit in front of a featureless subject** (`.dragging *`, `.x > *`), in ANY
  rule, even one meant for another element (R-PHONE-DRAG-02). The browser keys that invalidation on the class name
  alone, so the replay rail's `.roundrail-wrap.dragging *` restyled the whole page every time `body.dragging` flipped.
  Give a component's state class its own name. `bodyClassRestyle.test.ts` fails on it.
- **Don't run a GSAP Flip on a drag crossing.** The parting cards glide on their own CSS transition
  (`body.dragging … .card { transition: transform … !important }`); a Flip there only adds forced layouts.
- **Pass `simple: true` to `Flip.from` / `Flip.to`, not only to `Flip.getState`.** The animation call builds its
  own "to" state; without the flag GSAP resolves a global matrix per element by appending a temp node and
  reading it — a forced layout per card, ~9 ms per slot crossing on a 13-card shop. Only the Choose One
  coalesce (`absolute: true`, cross-container) keeps the full path.
- **Read before you write inside a layout effect, and skip the write when nothing moved.** The FLIP's
  offsetLeft sweep used to follow the tween seeds (a third forced layout per drop); read on the flush React's
  commit already dirtied, then write, and a commit that moved no card (a roll) touches no style at all.
- **Don't read layout in a no-deps `useLayoutEffect`.** An effect with no dependency array runs on EVERY
  commit, and an `offsetLeft` / `getBoundingClientRect` read after that commit's style writes is a forced
  layout every time — the `layout:handglide` cache was 39.8 ms in one of the owner's worst frames for a
  value that only changes when the hand's order/count, the grant previews or compact mode change. Key such
  a read on the thing that can move the elements (plus `resize` when the viewport can), never on "every
  render".
- **Don't fight a stacking context with a bigger z-index — find out which context you are in.** Combat
  damage numbers spent a long time buried under the Pixi FX canvas because of TWO nested traps: `.unit` is
  its own stacking context in combat (`.attacking` z8 / `.struck` z12 / `.reborn` z14), so a child's z25 only
  ordered it against its own card; and `.app` is `position: relative; z-index: 1`, a *sibling* of `.pixifx`
  (z110) under `#root`, so nothing anywhere inside `.app` can outrank the canvas at any value. Anything that
  must sit above the FX overlay has to be **portalled to `<body>`** (see the float overlay + `Card`'s hover
  reveal). Verify it, don't reason about it: make both elements hit-testable and check
  `document.elementFromPoint` at the pixel — the browser's own answer *is* paint order.
- **Don't deep-clone large read-only state.** The reducer shares `lastCombat` (the whole event log) by
  reference instead of `structuredClone`-ing it every dispatch.
- **We do NOT gate on `prefers-reduced-motion`.** ASCENT's animations carry essential gameplay info (damage
  numbers, death pops, the Fodder swirl, buff flashes), so the old global near-instant rule made the game
  unreadable for anyone with that OS setting on. Perf for low-power machines comes from being compositor-only
  (transform/opacity, no paint-property loops), not from disabling motion. If reduced-motion is ever
  revisited, calm the *motion* (lunges, perpetual loops) without suppressing the informational floats.
- **Don't construct-and-destroy GPU-backed objects per effect fire, and never free a shader's compiled GL
  program** (`Shader.destroy(true)`). Pool the shader (and, for `ParticleContainer`, the container it was
  built with), reset it totally on acquire, and pre-warm the link at load. See §3b — this cost a 160 ms
  freeze on every combat collision.
- **Don't allocate a full-viewport `<canvas>` (or any full-screen compositing layer) before the beat that
  draws on it, and don't clear one that has nothing on it.** A fixed, full-viewport canvas is a compositor
  layer the moment it is in the document, and a per-frame `clearRect`/`fillRect` over it is a couple of
  million pixels of work whether or not anything was drawn. `plateGild` built both of its canvases in its
  first line and cleared them every frame, though the motes don't start until ~260ms in and the flourish
  until ~330ms — so all of that cost landed in the ~120ms window where the gild *opens*, which is exactly
  where the owner felt it hitch. Create the layer on first draw (`needFx()` / `needFl()`), and let the
  "clear" be conditional on having painted. Measured: mean frame in the first 120ms after the buy went from
  6.48ms to 5.82ms against a 3.85ms no-gild control — a 24% cut of the gild's share. **That is a mean, and
  a mean is not a verdict** (§0): the worst frame in that window was still ~16.7 ms, 4× the 240 Hz budget.
  The fix was real; the window is not closed.
- **Never write a fixed millisecond threshold for "a slow frame".** A ms constant silently encodes an
  assumed refresh rate — `LONG_FRAME_MS = 33` is "2 frames at 60 Hz" wearing a neutral costume, and on a
  360 Hz display it only fired after eight dropped frames, so the HUD read clean while the game stuttered.
  Express the threshold in **frame intervals** and derive the milliseconds from the measured refresh
  (`refreshRate.ts`). Same rule for anything else timed against "a frame": don't hardcode 16.7.
- **Hoist `getComputedStyle` out of a loop that clones the same element repeatedly, and append clones through
  one `DocumentFragment`.** `plateGild` resolved the *same* source card's computed style once per clone (3×
  `getComputedStyle` + 72 `getPropertyValue`) and appended the three clones one at a time. One read + one
  append: synchronous setup 1.7ms → 1.3–1.5ms (medians of 31).
- **Never render art before it is decoded, and never warm art all at once.** A card that paints before its image
  is decoded shows a blank (or white) window and then snaps: that is the pop-in friends saw on the Netlify build.
  Route art through the asset queue (`requestArt` / `preloadPlan.ts`), render it with `useArtFade` / `FadeImg`,
  and keep `_headers` shipping. See §3e.
- **Never hit-test with `elementFromPoint` inside a pointer handler.** A hit test is a layout read. Measure the
  candidates once per gesture and hit-test numbers (`targetRectsRef` / `insertRectsRef` for drags, `aimRectCache.ts`
  for aims, which re-measures on a timer and on resize, outside any `input:` span). `layout:read-in-move` must read 0.
- **Don't give a many-instance persistent effect per-play filters.** Each filter is a full-screen render-to-texture
  pass per play per draining loop cycle (see the shared filter groups in the FX budget section).
- **A frame that spans a hidden tab is not a frame.** rAF stops in the background, so the first interval back is the
  whole absence; the warm-up reports it as `hiddenMs` rather than `worst`. Read a startup's `hiddenMs` before
  chasing a multi-second "phase-start spike".
- **`Math.random` is banned in `core`/`content`/`sim`** (determinism + replay). Tools (`perf.ts`) may use
  `performance.now()` for timing.

- **Never put a `filter` / `mask` on an element that animates a transform or opacity, or on its composited
  parent.** It becomes a GPU render pass every frame. Static paint goes on a non-composited child (§3f).
- **Never write a custom property on `<html>` (or `<body>`) per frame or per beat.** It restyles the whole document.
  Stamp the value on the elements that use it when they start (§3h, `speedVars`), and skip a write whose value did
  not change.
- **No `calc()` chains on custom properties in per-element card styles, and no container units as a substitute.**
  Each `var()` reference costs on every cache-miss restyle (§3h). Prefer a literal; when a value must scale, register
  the variable (`@property`) so it is computed once where it is declared. A JS-written per-card variable that only
  the card's own rule reads is registered `inherits: false`.
- **Never toggle a universal or inherited rule on `<body>` / `:root` in a hot path** (`body.x * {…}`, a body cursor,
  a root custom property). Each flip restyles the whole document (~13 ms). Scope the rule to the elements it
  styles, or carry it on a dedicated element (the drag cursor veil).
- **Detach Pixi's DOM events on every new `Application`** (`detachPixiDomEvents`), and wrap new `Flip.from` /
  `Flip.to` calls in `withoutFlipBodyLock`.
- **A `:has()` rule's subject (its last compound) must name a class, id, tag or attribute** (§3j). `X:has(.y) > :not(.z)`
  makes Blink restyle every descendant of `X` whenever `X`'s `:has()` state flips, and `.app` / `<body>` flip on nearly
  every commit. `featureSubjects.test.ts` fails on a featureless subject.
- **Guard a touch-only `:has()` rule with a media query, not only an attribute.** Selectors match right to left, so
  `html[data-touch-ui] #stage:has(...)` is still evaluated on a mouse device (§3j).
- **Read every rect, then write** in any loop over cards or rows (FLIP, rail floats, gild sources). A per-target GSAP
  tween reads its target's computed transform at init, so tween a target ARRAY, not one tween per card.

- **Don't move a card between containers; keep it mounted and move its transform** (the Versus room,
  R-VERSUS-ROOM-MOUNTED-01, `docs/devlog/2026-10-21-versus-seat-mounted.md`). Re-parenting a card in React is an
  unmount plus a mount plus a layout of the whole Card. Give each card one element in one layer for its whole life,
  keep that list in arrival order (a keyed reorder is a DOM move, which is also a remount for the browser), and place
  it with one `transform` read from still slot anchors (computed styles, so a transform or entrance on a slot never
  leaks in). The same goes for a drag ghost that holds a Card: hide it between drags, don't unmount it on the drop.
- **A card scaled by a transform is not the card laid out at that size when something inside it is fixed px.** The
  room's stat pills scale about a px origin with px art inside a card-sized box, so a scaled seat card seated its
  pills about 8 x 14 px off where the hand-sized card drew them. Measure the parts (not the boxes: a pill's visible
  frame is a child of `.badge`) on both builds, then correct the offset in CSS.
- **Don't flip an inherited property on a card's root in a hot path** (`pointer-events`, `visibility`, a custom
  property): every element of the Card restyles. Put it on a leaf, or let an element that is already there take the
  pointer.

When in doubt: a property that changes the *pixels* of an element is expensive to animate; a property that
only *moves or fades* an already-painted layer is cheap.
