# Card sets

A **set** is the pool of cards a run draws from. Sets are built in parallel and flipped live, the same way
[`RIFTS`](../packages/sim/src/config.ts) are: add an entry, flip `enabled`, ship.

Registry: [`packages/content/src/sets.ts`](../packages/content/src/sets.ts).

## The two rules

1. **Several sets can be live at once.** Season 1 runs three places (`set7`, `set8`, `set9`), all `enabled`, and a new
   run's place comes from its seed: `liveSetFor(seed)` in `packages/sim/src/runTribes.ts` (R-SEASON-02).
2. **A run pins its set at creation** (`RunState.setId`) and reads it back through `poolOf(state)` forever
   after. Flipping the global switch never changes what an in-flight or replayed run rolls. This is the same
   "pin what actually happened" rule as rifts and pinned opponents — and here it's load-bearing, because shop
   draws are `rng.int(pool.length)`: a run that changed pools mid-flight would diverge on its very next roll.

**Do not use `activeSet()` to ask about a game.** It returns only the FIRST live set. A new run uses `liveSetFor(seed)`;
everything after that uses `poolOf(state)`.

## Adding a set

> **Set 3 already exists as an empty scaffold** (`enabled: false`, `own: []`, `cards/set3/index.ts`) so it can
> be selected in the Scene Builder and filled in later — owner ask 2026-08-03. So for set 3 specifically, steps
> 1–2 below are done: add sibling files under `cards/set3/` and opt them into `SETS.set3.own`. Do **not** flip
> its `enabled` while it's empty — `activeSet()` is first-enabled-wins in declaration order, so an enabled empty
> set ahead of a real one would put every new run on an empty pool.

> **Set 4 is a scaffold too** (owner 2026-10-13): `enabled: false`, `cards/set4/index.ts`, tribes `['beast',
> 'celestial']`: the self-damage Beasts, then the Celestials + the Starform token, then Set 3's generic neutral Shop
> spells by reference, then the Celestials' own two spells (Star Crash, Black Hole). Same rules as set 3: append to
> `cards/set4/`, never flip `enabled` until it is ready to ship, play it in the Scene Builder.
>
> **The 2026-10-14 swap** (owner: "move celestials to set 4 along with their runes etc. remove them from set 3. move
> our current set 4 dragons to set 3."): the Celestial files MOVED from `cards/set3/` to `cards/set4/`
> (`celestials.ts`, and Star Crash + Black Hole into `set4/spells.ts`), the Whisper Dragons' files MOVED the other way
> (`set3/dragons.ts`, `set3/whispers.ts`), and Set 3's tribes are now `['kobold', 'dwarf', 'undead', 'spirit',
> 'dragon']`. **Convention: a card's source file lives in its home set's directory, so a set move is a `git mv`;
> ids never change** (the `ce3_` / `d4_` / `w4_` prefixes now record where a card was first authored). A rune or
> quest follows its tribe through its `sets` field. The Whispers (Tome, Runebind) are granted spells and stay OUT of
> every manifest, like every Gift.

> **Set 5 is Cascades** (owner 2026-11-29): `enabled: false`, `location: 'Cascades'`, `cards/set5/`. It was built as an
> expansion of Set 2's roster and then moved to a location of its own the same day (owner: "fix it so the outskirts remains
> as is and this is for a location called cascades"), so it is the first set that STARTS FROM another: `inherits: 'set2'`,
> `excludes` the fifteen Set 2 minions it does not have, and its `own` is fifteen shared minions from other sets (Brill is
> buyable here) followed by the cards built new for it. It also follows Set 2's rules (`rulesLike`, below). Set 2 itself
> is what `main` has, id for id: `packages/content/src/setsUnchangedFromMain.test.ts` compares Sets 1 to 4 against a
> fingerprint taken on a clean `origin/main` (`fixtures/originMainPools.json`, written by
> `packages/tools/src/set-pool-fixture.ts`). Cascades' own pins are in `packages/content/src/cascadesRoster.test.ts`.

> **Set 6 is Season 1** (owner 2026-12-21): `enabled: false`, `cards/set6/`, `inherits: 'set5'`. It is the first set whose
> CHANGED cards are forks: `fork(base, patch)` copies a shipped card under `s6_<base id>`, the set excludes the base and owns
> the fork, and `forkedCardId(setId, id)` sends a grant that names the base to the fork. Rune forks live in
> `runes.set6.ts`. Never compare a card id with `===` where a fork can appear: use `isCardOrFork` (core) or
> `season1ForkBase` (content). Status and what is left: [`season-1.md`](season-1.md).

1. Put its cards in `packages/content/src/cards/set3/*.ts`. **Its own directory** — that's what keeps two
   people authoring different sets out of the same file. (Before sets, everyone appended to the tail of the
   same tribe array, which is the worst possible shape for git.)
2. Add a registry entry:

```ts
set3: {
  id: 'set3', name: 'Set 3', blurb: '…',
  enabled: false,
  own: [...SET3_BEASTS, ...SET3_MECHS],   // opt cards IN — this is how set 2 is configured
  // …or start from another set and trim, if the overlap is large:
  // inherits: 'set2',
  // excludes: ['oldcard', 'retired'],
},
```

Both styles compose, and `own` always appends last. **Set 2 currently starts empty and opts in**, because it's
being authored externally and dropped in — an explicit `own` list is the manifest.

3. Flip `enabled: true` (and `false` on the outgoing set) when it goes live.

Resolution is `inherits − excludes + own`, **in that order**. `own` appends at the end, so adding cards to a
set never disturbs the prefix it inherited. With no `inherits`, the set is just `own`.

An **empty** set is legal to define but not to ship: `sets.test.ts` fails if the *active* set has no buyable
minions, and the pool bake refuses with a message naming the set rather than crashing deep in the synth loop.

## Determinism — the part to internalise

A set's pool **order and size are load-bearing**. Editing a set's own cards changes that set's seeds. That
was already true of the flat pool before sets existed and is unavoidable while content is in flux.

What sets buy you is **isolation**: building set 2 cannot perturb set 1's seeds, because set 2's cards are
appended after set 1's rather than interleaved into the same tribe files. That is the whole reason for the
directory split.

## Flipping a set live — the operational checklist

Flipping `enabled` is one line, but two things follow from it:

- **Bake the opponent pool for the new set:** `SET=set2 npm run pool`. Boards are stamped with the set they
  were built under, and a run is only served boards from its own set — a set-2 board is made of set-2 cards.
  **Until you bake, a set-2 run has no captured opponents** and falls back to procedural threat boards. It
  degrades, it doesn't crash, but the matchmaking is gone until the bake exists.

  The bake writes one committed file and **preserves boards from other sets**, replacing only the set being
  baked — so `SET=set2 npm run pool` will not wipe set 1's pool. Note that re-baking a set also regenerates
  *its* boards from current card data, which changes who you fight; that's a deliberate gameplay change, so
  do it in its own commit rather than as a side effect.

  The boards committed before sets existed carry no `setId` and are treated as set 1, which is what they
  are. They don't need re-stamping.
- **In-progress runs keep playing set 1.** They pinned it. Saves written before sets existed heal to `set1`
  explicitly (*not* to whatever is live), so the flip can't re-home someone mid-run.

Supabase boards, runs and leaderboard rows are already partitioned by `patch`; the set rides alongside as
`BoardSnapshot.setId`.

### Several sets live at once (Season 1, R-SEASON-02)

`liveSets()` lists them and `liveSetFor(seed)` (sim) rolls the one a game is played on. `activeSet()` is the FIRST live set: right
for a menu default, wrong for "where is this game played". A game already created reads its pinned set, as always. A set with
`tribeGated` drops every card and rune whose tribes it lacks, so several sets can share one list.

## What else is gated by set, and how a set follows another set's rules

A set is a card pool. Other things are gated by set id too: a rune and a run-level quest carry `sets: [...]` (absent =
every set), Ancients are offered in some sets only, and so on. **Every such gate is read in one place**, in
`packages/content/src/sets.ts`:

| Helper | Answers |
|---|---|
| `rulesSetOf(setId)` | the set whose set-gated rules this set follows: itself, unless its def names another (`SetDef.rulesLike`) |
| `gatedIn(sets, setId)` | does a `sets` gate admit this set? Absent = yes; else the set, or the set it follows, must be listed |
| `runeOfferedIn(rune, setId)` | can this set's forge offer the rune? `gatedIn` on the rune's `sets`, then the set's own `runes.include` / `runes.exclude` |

**Never write `r.sets.includes(setId)` or `setId === 'set2'` at a call site.** Use the helpers, so a set that is
"another set's rules with a different roster" needs one field and no sweep.

Cascades is that set: `rulesLike: 'set2'`. It is offered every rune and run-level quest Set 2 is, and Ancients as
Set 2 is, without one def listing `'set5'`. Its own corrections are two short lists on its def: `runes.exclude` (the
Zoo: Beardsley is not there) and `runes.include` (Efficient Tooling, Overcharge, Empty Hands, which are otherwise Set 3
runes: Cascades has Equip minions). A rune built for Cascades alone carries `sets: ['set5']`; Set 2 does not follow
Set 5, so it never reaches Set 2.

**Not inherited** (each keeps the set's OWN id, on purpose):

- **Recorded opponents.** A board is stamped with the set it was built under and served only to that set, with one
  exception a set opts into: `SetDef.snapshotFallback` (R-LOBBY-FALLBACK-01, owner 2026-12-12). Cascades names The
  Outskirts at Bronze, so a Cascades table seats every recorded Cascades game first, then Bronze Outskirts games, then
  generated seats that play Cascades' pool (`packages/sim/src/lobby/snapshotFallback.test.ts`,
  `cascadesLobby.test.ts`). The Outskirts is never served a Cascades game. Delete the line when Cascades has enough
  games of its own.
- **What records which set a game was played in**: `RunState.setId`, snapshots, replays, the balance report's set
  column, achievements with a `setId` (the "Set 2" category is earned in Set 2 runs only).
  Owner ruling (session of 2026-11-29 and 2026-11-30): Cascades gets "its own achievements that are location specific",
  and "General achievements are location agnostic". None is designed for Cascades yet, and a Cascades run never counts
  toward the "Set 2" category.
- **Guides.** A guide lists the sets it was written for and names cards; Set 2's guides name minions Cascades does
  not have, so Cascades shows none until one is written for it.
- **The location** (`SetDef.location`, and its art in `packages/ui/src/locationReveal/locations.ts`).
- **The strength reference** (`set2-v2`) and the committed balance models: built from Set 2 boards.
- **The tutorials** (`setId: 'set2'` in their scripts) and the tools' `'set2'` defaults: they name The Outskirts, the
  set they were written for. It is no longer the live set (Cascades, `set5`, is, since the Cascades release).

Heroes are not gated by set at all (a hero is offered when its tribes are in the game).

## Playing a set that is not live

`activeSet()` decides what Play, Ranked and Versus use, and only a set with `enabled: true` can be it. To play any
other set on a dev build:

- **Practice, the "Locations" row** (dev builds only; it is compiled out of a player build). Menu, Practice, Sandbox:
  the row lists every set that has a location, by its name. Pick one and press Start. A location that is not the live
  one plays a full eight-seat game against generated bots on that set, and writes nothing (no Practice row, no XP).
  Seam: `PracticeConfig.setId` → `practiceSetOf` → `createLobbyRun`.
- **The Scene Builder's set picker**, for a staged board rather than a whole game.

Neither changes what `activeSet()` returns.

## Where the seams are

| Concern | Seam |
|---|---|
| Which set is live | `activeSet()` — `createRun` only |
| Which set a run plays | `RunState.setId` → `poolOf(state)` / `setIdOf(state)` |
| Drawing cards | `poolOf(state).buyable` / `.spells` — ~20 sites in `shop.ts`, `recruit.ts`, `reducer.ts` |
| Resolving an id → def | `CARD_INDEX` — **global on purpose**, no set awareness needed (~500 sites) |
| Opponent boards | `BoardSnapshot.setId`, filtered in `pickOpponent` |
| Synthetic boards | `CurveSynthOptions.setId`, via `SET=… npm run pool` |
| Broken save | `missingCardIds(state)` — refuse Continue instead of crashing on a dangling id |
| Generated seats on a non-live set | `LobbySeatState.setId` (stamped by `setScopedBots`) → `hybridSeat` / `botSeat` / `autoplayRun` |
| Practice on another set (DEV) | `PracticeConfig.setId` → `practiceSetOf` → `createLobbyRun` (bots only, writes nothing) |
| A `sets` gate (runes, run-level quests) | `gatedIn` / `runeOfferedIn` (`sets.ts`), never an inline `includes` |
| A set that follows another set's rules | `SetDef.rulesLike` → `rulesSetOf` (Cascades follows Set 2) |
