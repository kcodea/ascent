---
name: ascent-choreography
description: Work on ASCENT's beats, Choreographer, Beat Lab, Pixi FX, audio cues and consequence timing — adding a missing beat, binding FX, changing when a consequence plays, or fixing an effect that resolves invisibly. Use for presentation timing. Not for changing gameplay order or balance.
---

# ASCENT Choreography & FX

The engine decides **what happened and in what order**. Choreography decides **how that truth is presented over
time**. It must never become a second gameplay engine.

## Protect authored FX

Mike's custom FX, bindings, offsets, durations, easing, sound cues and target mappings are authored work.

- Inspect existing bindings before adding a fallback.
- Never swap a bespoke effect for a generic one during unrelated work.
- Never reset tuned values to defaults. Publishing tuner values is explicit — `npm run fx:publish` — and never
  a side effect of opening or testing a tuner.

## Beats

Every perceptible trigger needs a **stable, source-attributed beat**, and each fired effect needs its OWN beat
so the choreographer allots it a real animation window. Batching several effects into one beat is the bug that
makes a rune "work but show nothing": the consequences land in a single frame with no source to pulse.

Two failures worth knowing because both shipped here:

- **No nested identity.** Effects dispatched bare inside an outer trigger collapse under it with no per-effect
  identity, so authored FX and watcher pulses have nothing to bind to. Wrap each (source × effect) dispatch in
  its own nested trigger carrying the same `factory:<do>:<trigger>` identity the other phase uses. Use the
  collector's `discardIfEmpty` so an effect whose own guard filters it out leaves no empty beat pulsing an
  innocent bystander.
- **Consequences without position.** A summon consequence that carries no board index makes the projection
  append the arrival, which then visibly snaps to its real slot at commit. Stamp the committed index.

- **A repeated trigger must be COUNTED at the signal.** A multiplier (Drakko, a gild, Sylus) that repeats an
  effect is only visible if the engine logs one event PER FIRE inside the repeat loop — `rally` and `shout`
  both do — and the presentation scans per event, not per moment (`channels/rallyFired.ts`,
  `channels/shoutFired.ts`). Narration lines (`sc`) are NOT a signal: they are absorbed silently, pulse a unit
  at most once per beat, and float on one pixel — which is exactly how a gilded Drakko's three fires read as
  one (2026-09-01). And a repeated effect whose CONSEQUENCES must read one at a time (stats rolling per fire)
  needs one MOMENT per fire with its own frame commit, not cues staggered inside one beat — the swing that
  caused them parks (the Echohorn hold) and strikes on its own damage beat. Staggered cues inside a stretched
  wind-up were tried for Shout re-fires and rejected: every effect committed at once, then a frozen pause.

- **Every Start of Turn source is its own beat, after the return wipe, and the turn waits for them** (R-SOT-BEAT-01,
  R-SOT-TIMER-01). Start of Turn resolves inside `resolveCombat`, which the Shop dispatches while the exit curtain fully
  covers the scene, so anything played then plays under the blue. In `advanceCombat` every source runs through
  `recordSotBeat` (`packages/sim/src/sotBeat.ts`): a READ-ONLY diff around the source (gains, new hand/board/shop cards,
  gilds, Gold, Discovers, rune procs, the buff-FX and equip cues it stamped) pushed as ONE beat on `RunState.sotBeatFx`
  (seq `sotBeatFxSeq`), in sim order. A NEW Start of Turn source only needs wrapping in `recordSotBeat` with its
  source (hero / minion / rune / quest / equipment / gift); the UI needs nothing. The Shop (`sotBeats.ts` +
  `Recruit.tsx`) derives the holds DURING RENDER (stats as a delta, new cards out of their rows), waits for the wipe to
  rest + 300 ms, then per beat pulses the source, lands each gain, then each arrival; a rune's badge burst is held via
  `RunState.sotRuneProcs` / `sotRuneHold.ts`. The per-action buff wave and the equip cue pass skip the records a beat owns (same
  objects). `sotPlaying` gates the Shop's overlays (NOT the turn timer, owner 2026-09-27; the clock waits only for the wipe) until the last tail; a turn
  with no beats starts the clock at the wipe's rest. Input is not blocked while they play.

- **Every withheld number needs a deliverer on its own beat** (R-REALTIME-STATS-01). The replay holds each buffed
  unit's pre-beat number for the FX to roll in; a cue that plays an effect but carries no number (the Ruby gem) left it
  snapping in on the NEXT beat. `choreo/buffDelivery.ts` rolls whatever no cue delivers, and
  `realtimeStatsAudit.test.ts` sweeps every set through a `simulate` probe so the screen always equals the engine after
  each step. A replay reorder that slides a buff past an event carrying ABSOLUTE stats (a `dmg`'s `remainingHp`, a
  `summon` snapshot) must tag it (`prefoldedShareOf`) or the gain prints twice.

- **A repeat tick that EATS keeps its full beat** (R-SHOPMADNESS-REALTIME-01). End-of-Turn repeat ticks accelerate
  (R-REPEAT-04), but a tick carrying a `fodderEaten` is never paced (`repeatPaceKeyOf`): a 530 ms consume pull cannot
  fit a Kringle-speed tick, and Hydraskus's seven bites overlapped into the last half second. A Shop offer that ENTERS
  the row inside a trigger (Shop Madness's refill) is its own `shopChanged: refilled` consequence (`replaces` = the
  slot it took, `consume.refill` marker), folded into the row by `choreographer/shopRefillRow.ts`.
- **A hold is the wait BEFORE its beat, not the time the beat stays up** (R-DUOS-HANDOFF-BEAT-01). `holdMs(next, shown)`
  in `choreo/clock.ts` is keyed on NEXT's event type, so a kind's number in `choreoConfig.ts` is its lead-in. The time a
  beat's own presentation gets is the hold of whatever FOLLOWS it. The Duos `tagIn: 640` was sized for its 0.88 s
  fly-in but sat before it as dead air, while the fly-in got the next swing's 360 ms: the new board fought while still
  flying in, at every speed. To reserve time for what a beat SHOWS, put a floor under the beat after it (`clock.ts`,
  the `tagIn` / `flyIn` branch) and take the same time off the lead-in, so no fight is longer. Measure the on-screen
  time live (how long the entrance class stays) rather than reading it off the config.
- **An Ancient that fires from an event plays the rune-trigger burst on the hero-power button** (R-FX-ANCIENT-PROC-01,
  `ancientProcFx.ts`). Shop: `procAncient(state)` at the payout. Combat: `ancientProc(side)` in `simulate` (a
  `questTrigger` of `ANCIENT_PROC_FLAG`, or an alias in `sim/src/ancientProcs.ts` when the pairing already pulses a
  per-fire flag). Start / End of Turn: a hero-sourced beat named for an Ancient bursts itself. A new event-fired
  pairing adds its row to `ANCIENT_PROC_PHASES` and a case to `ancientProcs.test.ts`'s table.
- **A minion Quest completing is its own beat, and so is its evolve** (`choreo/questBeats.ts`, `questFx/`). In the raw
  log `minionQuestComplete` is a silent rider; `replayOrder` lifts a COPY of it to the next clean boundary (right before
  that minion's `ascend` when the reward is an evolve, else before the next swing), where it compiles to the
  `minionQuestComplete` kind. The evolve is the `ascend` beat that follows, routed off `ascendFx` to `onQuestEvolve`;
  the card shows its new form at the flip's EDGE-ON instant, not when the frame fold lands (`Unit` holds the old face,
  `questFx/evolveHold.ts`; the Shop holds it in `displayBoard`). ONE table, `questFx/questFxConfig.ts` (`QUEST_FX`,
  `EVOLVE_AT`, `QUEST_SFX_AT`), times the clock (`clock.ts` `questHoldMs`: each beat is held for its whole length),
  the Pixi scene (`questFxScene.ts`, hand-built in the hero-attack style, not a def), the card's motion (`evolvePose`,
  sampled into ONE paused additive Web Animation whose playhead is written from the FX clock: transform only, no
  inline style, so cancelling it is the restore), the seven sounds, and the Shop's sequence. Everything rides
  `pixiFx.addUpdater`, so a Skip races it together and a stepped clock gives every frame (the capture rig). An evolve
  earned at End of Turn plays on the Shop board before the turn commits (`Recruit.tsx` `playEotQuestEvolves`).
  `warmQuestFx` (boot) loads the font, uploads the textures, decodes the sounds and BUILDS one scene of each kind:
  scenes are pooled (`place` / `reset`), never built per play. Nothing in a scene may tint or cover card art or the
  stat medallions: lingering light goes on the under canvas. Reduced motion plays the quiet scenes (a fade, no particles).
  The evolve lifts by SCALE and shadow, not travel (`LIFT`), so it never covers the row above, and is never exactly
  edge-on. At End of Turn the order is tally, exclamation, evolve: `eotQuestPaid` (Recruit) ticks the counter full first (the tally pops on the tick; the emblem lands 8 frames later). EVERY REWARD WAITS for the Quest complete beat to end (owner 2026-11-30): the scene's burst is gone by `QUEST_FX.completeMs`; the Shop holds the reward's presentation by deriving it during render (`questFx/questRewardHold.ts`: hand / board cards held out, Shop offer numbers via `holdStat`, the Shop-wide aura delayed, the Gold pill forecast, a Discover via `questFxBusy`); a Start of Turn beat that pays a Quest gets a long lead (`planSotBeats(beats, leadOf)`); in a fight the clock holds the Quest beat before the evolve. A new reward kind needs its line in `questRewardHold` and its case in `questRewardHold.test.ts`. The emblem stands on the card's rim, fitted to the room above it (`questFx.ts` `markRoom`, measured once). The light wears the minion's tribe colour (`questPalette.ts`, `QuestScene.setPalette`, per play: a sprite authored in a palette role takes that role in the tribe's light; mark emblem material with `markLast('material')`, dust with `'dust'`); an evolve's charge is built as phase `from` (old form), the rest `to` (new form). ROUND 8 (owner 2026-11-30, rapid play): a play FOLLOWS its minion (one `getBoundingClientRect` of its `[data-uid]` element per frame while live, first in the updater, its own recoil / lift taken back out; `__questFollowOff` is the bench A/B switch), ends with a `LEAVE_MS` fade when the minion leaves (removed, `dragsrc`), re-binds the evolve's card animations if React replaces the element, and reads combat speed live. Recruit keeps ONE live entry per Shop stamp (`QuestStamp`: its own hold, swaps, end) and never clears an earlier stamp's timers; Quests are exempt from rapid-input shortening (`holdStat keepUnderRapidInput`). No Quest sound is ever stopped by the effect; the same cue within `PILE_MS` is softened and capped at `PILE_MAX`; `window.__questAudio` logs every cue. Tara's ascension is untouched.
- **A summon from the hand is its own beat** (R-HANDSUMMON-BEAT-01, `handSummonFx.ts` + `handSummonScene.ts`). A `summon`
  carrying `fromHandUid` compiles to the `handSummon` kind; `clock.ts` gives it a lead in (`HAND_SUMMON_LEAD_MS`) and
  holds the next beat for the whole effect (`handSummonBeatMs`). The effect launches when the body is DRAWN (a layout
  effect in `useCombatReplay.ts`), and its scene, the hand card lift and the minion forming all ride
  `pixiFx.addUpdater`, so a stepped clock gives every frame. The engine stamps `fromHandLeft` when the card has uses left
  (Griff's Nest), and the hand card greys only on its last. Scenes are pooled and built at boot (`warmHandSummonFx`).
- **Defs are parsed again once the primitives load** (`fx/playDef.ts` `ensureDefsReady` calls `refreshDefs`). A def
  read before the primitives registered caches with zero layers; without the re-parse a slow first load left every
  authored effect dark for the session (`playDef` outcome `empty`).
- **A CSS animation that must keep pace needs the LIVE speed stamped on its element** (`floatConfig.isSpeedTimedAnim`,
  `Unit.tsx`): `:root` only holds the base slider speed, never the auto-ramp or a Skip.

Other rules:

- Separate trigger presentation from consequences: a source may pulse first, with buffs/summons/casts landing
  at deliberate offsets.
- Left-to-right ordering and repeated triggers must stay inspectable in the timeline.
- Skipping or accelerating playback must reach the **same final state**.
- **A card effect moves with its card** (R-FX-CARD-FOLLOW-01). Never draw at a place read once. Take `CardFollow.of(el)` (`cardFollow.ts`),
  call `update()` each frame, and hand its offset to the drawing: `buf.on(card)` for what is on a card, `buf.along(row)` or `span` for what joins
  cards, `buf.free()` for what belongs to the board. An effect that moves its own card passes that animation to `follow.own(...)`. No layout read per frame.
- A missing FX after adding a beat hook is acceptable. A missing gameplay consequence is not.
- Clean up Pixi tickers, filters, containers, listeners, particles and transient textures.

## Rapid input in the Shop

While the player lands three or more Shop actions inside a second, only the newest action is presented in full
(R-PERF-APM-01, `fx/actionPressure.ts`, dials in `fx/rapidConfig.ts`). Two rules for anything new you add to the Shop:

- **A paced step goes through `shopFxLater`** (`fx/shopFxQueue.ts`), never a bare `setTimeout`: a later buff wave, a
  chain link, a buffer waiting its turn. A new action under rapid input drops the earlier actions' steps that have not
  started; at up to two actions a second it is `setTimeout`.
- **A withheld number goes through `holdStat`**. Under rapid input it does not hold (the badge shows the truth and
  pops once), so never keep your own copy of "the number to reveal later".

`playDef` handles the rest on its own (one live copy of an effect per recipient, paced with the input), except for a
play you sequence on with `onDone`, a loop or a follow: those are yours. Check a new Shop effect with
`npm run perf:apm -- --guard`.

## Perf rules that bite here

Never animate paint properties (`box-shadow`, `filter`, `drop-shadow`, `background`, `border-radius`) in a
**looping** animation — animate `transform`/`opacity` only. For a breathing glow, animate the opacity of a
`::before` with a *static* shadow (see `kwglow` in `styles.css`). A short **one-shot** transition may touch
paint properties if profiled.

The combat replay's per-beat work is CONTINUED, never rebuilt (R-PERF-COMBAT-FOLD-01, R-PERF-COMBAT-PREVIEW-01,
R-PERF-STAT-ROLL-01):

- **The frame fold** (`useCombatReplay.ts`: `stepFrameFold` / `frameOf` / `makeFrameFolder`) applies only the new
  events each beat and hands React SHALLOW copies of its bodies. So inside `stepFrameFold` a body's nested value
  (`keywords`, `buffs`, `permaGain`, `impBank`) is REPLACED, never edited in place: a `push` would change the frame
  still on screen and the unit would not re-render. `frameFold.test.ts` fails on it. A new running readout goes
  through `choreo/prefixFold.ts` (a `PrefixFoldSpec`), not a fresh loop over the log from event 0.
- **A new per-instance field the combat text reads** must be added to `Unit`'s memo comparator (`Unit.tsx`). A unit no
  longer re-renders on every run change, so a field that is not compared stays stale.
- **A display-only readout** published mid-fight goes through the shallow preview path (`reduceCombatPreview`) and is
  read through its own primitive selector. Never subscribe a per-unit component to the whole `run`.
- **Nothing that only the FX layer draws goes in the replay's React state** (R-PERF-COMBAT-RENDERS-01): every `setState` in
  `useCombatReplay` re-renders the whole `Recruit` screen. Damage numbers and the board shake live in `combatFxStore.ts`
  and re-render `CombatFloats` / `CombatShake` alone. In a per-beat effect, a setter that would change nothing must not be
  CALLED (a no-op updater still costs a render). The beat's layout effect ends with `fx.beat()`: a tiny state update that
  makes React run the beat's passive effects (sounds, numbers, pulses) before the paint. Do not remove it.
- **A rolling number** belongs to `StatBadge` (`Card.tsx`). Nothing that changes per frame may be read by `Card` itself.

Pixi filters on particle layers are TIGHT (R-PERF-FX-FILTER-AREA-01, `fx/filterStack.ts` + `fx/particleLayerPool.ts`):

- A burst / emitter / smoke layer reports the box its live particles occupy (`fitParticleBounds`, called at the end of
  `update`), so a filter above it covers that box, not the viewport. **A new particle primitive must build its
  `FilterStack` with `tight = true` and call `fitParticleBounds` after its `pc.update()`.**
- **A new filter in `filterRegistry.ts` keeps the whole viewport until it is added to `TIGHT_FILTERS`.** Add it only if
  its picture does not depend on where its area starts or how big it is, and give it a reach function if it does not set
  its own `padding` (Bloom did not). A filter that warps, tiles or lights by position must stay off the list.
- `fx/blurPassClear.ts` replaces one Pixi 8.19 method (the blur pass never cleared its pooled scratch texture on WebGL).
  A Pixi upgrade fails `filterAreaTight.test.ts` on purpose: re-read `BlurFilterPass._applyOptimized` before bumping it.
- Prove a filter change with a same-frame diff: a `VITE_PERF_BENCH=1` build honours `globalThis.__fxTightOff = true`, so
  one frozen frame can be drawn both ways and compared (method in `docs/devlog/2026-11-18-perf-pixi-fx.md`).
- An emitter mote past the point where its size or alpha curve is 0 for good is dropped (R-PERF-FX-DEAD-TAIL-01). Author
  a fade-out as a curve that reaches 0 and stays there, and the tail is free.

## Verify

`npm run beats:audit`, focused Choreographer/Beat Lab tests, and live playback at normal, accelerated and
skipped speeds. When a beat's job is to *reserve time*, assert the compiled timeline's duration grows with the
number of effects — counting beats does not prove they got room.
