---
name: ascent-gameplay
description: Implement or review ASCENT gameplay — cards, effects, keywords, hero powers, runes, quests, reducer actions, combat events, simulation bugs — and especially EFFECT WIRING, where one effect triggers another (trigger a Rally from a rune, proc an Echo without a death, replay Start of Combat at End of Turn, copy an ability). Use when gameplay behaviour is wrong, missing, or must fire through a new path. Not for balance-only ideation or presentation-only FX work.
---

# ASCENT Gameplay & Effect Wiring

Read the live definition and every consumer before editing. Remembered card text and archived docs are not
evidence — names and designs change weekly here.

## Where behaviour lives

- **Recruit / shop**: `packages/sim/src/recruit.ts`, `packages/sim/src/reducer.ts`, run state in
  `packages/sim/src/state.ts`.
- **Combat**: `packages/core/src/combat/simulate.ts`, `packages/core/src/effects/factories.ts`, the
  `CombatEvent` union in `packages/core/src/types.ts`.
- **Both phases**: `packages/core/src/effects/arena.ts` — the shared `ARENA_EFFECTS` bodies. **This is where a
  cross-phase effect belongs.**
- **Content declaration**: `packages/content/src/`.
- **Presentation timing**: Choreographer / Beat Lab — never a source of gameplay truth.

Establish ONE authoritative state transition and present its consequences elsewhere. Never implement the same
mechanic separately in recruit, combat, and UI.

## Invariants

- Seeded RNG only. `Math.random` is ESLint-banned in `core` / `content` / `sim`. Use the run cursor pattern:
  `const rng = makeRng(state.rngCursor); … state.rngCursor = rng.state();`
- Preserve deterministic array order and target selection — pools, offers, pairings depend on it.
- Never mutate shared `CardDef`s; clone into run/combat instances.
- Resolve a lobby encounter **once** and apply both sides' damage from that single result.
- **Combat is 1:1 symmetric** (owner 2026-10-13, R-SYMMETRY-01). Never gate a combat rule, live read, event or
  carry-back on `side === 'player'`: read the side's own context through `stateOf(side)` / `modsFor(side)` and emit
  side-tagged events (the UI filters by side). Iterate both sides through `SIDES` (the `firstSide` tie-break), never
  a literal `['player', 'enemy']`. A new per-side input belongs on `CombatSideState` AND the snapshot
  (`snapshotBoard` / `sideFromSnapshot`). `sideSymmetry.test.ts` (the mirror test) fails any new asymmetry.
- Guard recursive triggers (Echo → Rally → Shout → Echo), repeated summons, copies and immediate attacks
  against unbounded loops. Test the actual boundary, not just the happy path.
- **Dynamic card text is a hard rule**: if a value scales from live state, print the CURRENT value on BOTH
  chains — `liveCardText`/`instView` (shop/board/hand/Discover/end screen) and `Unit.tsx` (combat). A static
  base value for a live-scaled effect is a defect. Run `npm run text:audit`.

## Effect wiring — the class of bug that keeps recurring

When an ability must fire through something other than its native trigger, the goal is **one authoritative
implementation with multiple safe invocation paths**. Never duplicate a minion's rules inside the card, rune,
or quest that triggers it, and never branch on a card id to repair one interaction.

Real failures this codebase has shipped, all the same shape:

- A rune paid out only on a *real death* because forced Echo triggers called the `onDeath` factories directly
  and bypassed the shared `asEcho` chokepoint.
- A minion's Echo buffed its allies but not itself in the shop, because the recruit side was a hand-written
  copy of the combat body with a different membership rule.
- A hero power silently produced nothing for an off-set tribe, because its pool filter hand-rolled
  `c.tribe === t || c.tribe2 === t` instead of using the shared helper that knows about All-types cards.

**Before editing, trace the whole route:** which content declares it · which trigger family · which phase owns
it · which shared resolver runs it · what context (source, owner, target, phase, RNG) is threaded · which
multipliers apply and at which single boundary · permanent vs combat-only state · which events/beats are
emitted · which text paths describe it · which replay/telemetry/bot consumers read it.

**Then check the interaction matrix** — native activation, external activation, plain vs Gilded, one
multiplier, stacked multipliers, copied/transformed body, source removed before resolution, no legal target,
full board/hand/shop, random target reproducing from the same seed, recursive chain bounded, correct state
scope, event log complete, and identical final state at normal / accelerated / skipped playback.

A mechanic that can run in both phases must be tested in both. Passing one proves nothing about the other.

**Cross-phase is the DEFAULT** (owner 2026-09-24, oracle rule `R-PHASE-01`): An effect, mechanic, trigger, tally or FX is wired to work in EVERY phase it can occur in (recruit / Shop, End of Turn, combat) and from EVERY source (player, rune, minion, hero, quest) by default; a phase-limited behaviour needs an explicit owner ruling; when unsure, ask the owner. That includes FX: a spell's own cast effect is its card-level `spellCast` row in `bindings.json`, played on every cast by `packages/ui/src/fx/spellCastFx.ts` (shop records, End-of-Turn beats, the combat `spellCastFx` cue); every combat cast must announce itself (`sc` + `spellId`) and run under `withCastingSpell`, and every shop cast by a rune or minion must reach `recordActorCast`.

## Multipliers follow the trigger

An "extra trigger" effect applies wherever its trigger fires, not only in the phase it was written for. Fold
every multiplier through the same shared function so combat and shop cannot drift. Apply it at exactly ONE
boundary — if both the caller and the resolver multiply, the effect fires twice as often as printed.

Twilight (`socTwilightExtraFires`) multiplies BOTH halves of combat's Start of Combat: the minion pass
and the rune pass (`runRuneStartOfCombat` in `simulate.ts`, owner ruling 2026-09-21). Membership of the rune
pass is by PRINTED TEXT — a rune whose text begins "Start of Combat:" repeats, and so does a rune whose GRANTED
minion ability is printed "Start of Combat:" (Sylus, review call 2026-09-21 pending owner confirmation); a block
that merely runs at Start of Combat (Warden, Dawnclaw, quest and hero grants, spell marks) fires once. A new SoC
rune gets a `twilightPulse(rside, pass)` call after its `nextStep()`; a new non-SoC block goes behind `base`.
The shop's Combat Prowess replay folds Twilight into its MINION replays only, never its rune replays
(`socRuneReplaysOf`; stated in GAME-RULES, an open owner balance question).

## Workflow

1. Find the live definition, the effect primitive, the reducer/simulator path, the text path, and the tests.
2. State which phase owns the behaviour and whether the state is permanent or combat-only.
3. Reuse an existing primitive when it expresses the rule. Add one only for genuinely new behaviour — and put
   it in `ARENA_EFFECTS` if either phase could ever need it.
4. Register a new factory in three places or it will not load: the `EffectFactoryId` union
   (`packages/core/src/types.ts`), the schema whitelist (`packages/content/src/schema.ts`), and the
   presentation policy registry (`packages/core/src/presentation/policies.ts`) — a tripwire test fails otherwise.
5. If the change is PLAYER-FACING (a hero/card/rune add-or-change, or an in-game UI/info behaviour),
   add a plain-English note as its own file in `packages/ui/src/patch-notes/` (`YYYY-MM-DD-slug.ts`, see its
   README; never the closed archive in `patchNotes.ts`) for the title-screen Patch Notes, in this
   same PR (owner ask 2026-08-24), tagged `Balance` (card / spell / hero / rune changes and additions, and
   every ranked-ladder change) or `Systems` (mostly everything else; owner 2026-09-21). Skip pure
   engine/tooling/test work.
6. Add focused tests from the matrix above. **Verify they fail without your fix** — a green test that was
   always green proves nothing.
7. **If this was a BUG FIX, write the rule into the oracle in the same PR** — a new approved rule appended
   to its domain file `packages/rules/src/registry/approved/<domain>.ts` (stable `R-<TOPIC>-<NN>` id, the
   owner's words as evidence, the new regression test as `enforcement.refs`), so Doc Bot catches the
   regression. Every fix, every size (owner ask 2026-09-22). Recipe: CLAUDE.md, "Bug fixes become rules".
   Do not edit `docs/docbot2/final-report.md` — its rule counts are generated placeholders.
8. Run focused vitest, `npm run typecheck`, `npm run lint` (it carries a wiring audit that fails a granted-but-
   unread flag), `npm run text:audit` on text changes, `npm run beats:audit` on trigger changes, and
   `npm run harness` for combat determinism.

For lobby rules use `ascent-lobby`; for content data use `ascent-content`; for timing/FX use
`ascent-choreography`.
