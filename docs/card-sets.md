# Card sets

A **set** is the pool of cards a run draws from. Sets are built in parallel and flipped live, the same way
[`RIFTS`](../packages/sim/src/config.ts) are: add an entry, flip `enabled`, ship.

Registry: [`packages/content/src/sets.ts`](../packages/content/src/sets.ts).

## The two rules

1. **At most one set is active** — the first `enabled` entry in declaration order. Leaving two on isn't an
   error, it just silently ignores the later one, so `sets.test.ts` asserts against it.
2. **A run pins its set at creation** (`RunState.setId`) and reads it back through `poolOf(state)` forever
   after. Flipping the global switch never changes what an in-flight or replayed run rolls. This is the same
   "pin what actually happened" rule as rifts and pinned opponents — and here it's load-bearing, because shop
   draws are `rng.int(pool.length)`: a run that changed pools mid-flight would diverge on its very next roll.

**Never call `activeSet()` outside `createRun`.** It answers "what's switched on right now", which is only
the right question when starting a new run. Everything else wants `poolOf(state)`.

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

## What is NOT set-scoped yet

Quests, runes and heroes. They have their own on/off switches (`CONFIG.questsEnabled`,
`CONFIG.runeforgeEnabled`, the Runeforge registries) and are shared across sets. `SetDef` has room to grow
those fields when a set wants its own — the seam is there, the wiring isn't.

## Where the seams are

| Concern | Seam |
|---|---|
| Which set is live | `activeSet()` — `createRun` only |
| Which set a run plays | `RunState.setId` → `poolOf(state)` / `setIdOf(state)` |
| Drawing cards | `poolOf(state).buyable` / `.spells` — ~20 sites in `shop.ts`, `recruit.ts`, `reducer.ts` |
| Resolving an id → def | `CARD_INDEX` — **global on purpose**, no set awareness needed (~500 sites) |
| A card that LEFT a set | `SET_INDEX_CARDS` (`sets.ts`) — what the sets feed the global index. A leaver stays in it, so its id keeps resolving; it is filtered out of the set's `own` (set 2's `SET2_LEFT_1129`) |
| Opponent boards | `BoardSnapshot.setId`, filtered in `pickOpponent` |
| Synthetic boards | `CurveSynthOptions.setId`, via `SET=… npm run pool` |
| Broken save | `missingCardIds(state)` — refuse Continue instead of crashing on a dangling id |
| Generated seats on a non-live set | `LobbySeatState.setId` (stamped by `setScopedBots`) → `hybridSeat` / `botSeat` / `autoplayRun` |
| Practice on another set (DEV) | `PracticeConfig.setId` → `practiceSetOf` → `createLobbyRun` (bots only, writes nothing) |
