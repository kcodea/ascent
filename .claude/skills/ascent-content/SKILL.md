---
name: ascent-content
description: Add, modify, archive, reprice, retribe or audit ASCENT content — cards, spells, runes, quests, heroes, tokens, set manifests — and wire card/rune art. Use when changing content data or its art/text. Not for engine primitives (use ascent-gameplay) or meta analysis without edits.
---

# ASCENT Content Authoring

Source of truth is live code under `packages/content/src/` and `packages/sim/src/heroes.ts`. Search by **id
and by displayed name** — either may have changed. Never trust a count in a document; generate it
(see `docs/CONTENT.md`).

## Before adding anything: check it does not already exist

Three separate batches have arrived containing cards or runes that already shipped under the same name doing
something different. A name collision is rejected by the validator, and a *duplicate effect* is worse — it
ships. Grep the rune/card arrays for the name AND for the effect's distinctive phrase before building.
Surface collisions to the owner instead of guessing which one wins.

## Adding a HERO: ask whether its power joins the discoverable pool

Standing owner instruction (2026-08-22). Three systems Discover hero powers — **Mimic** (a new one every
turn), **Void** (two, kept for the run) and the **Power Shifter** spell (T5) — and all three read one
function: `powerDiscoverPool` in `packages/sim/src/heroes.ts`.

Those pools are **deny-lists**, so a new hero is offerable the moment it ships unless you name it. That
default is often right, but never automatic — ask the owner. Powers that usually want excluding:

- ones that only act at **run creation** (a start-of-game grant is a strange thing to adopt on turn 9),
- ones tied to a **schedule** (a turn-N forge or quest that has already passed),
- ones that would be degenerate or dead on **Mimic's one-turn** disguise.

Excluding is one id in `MIMIC_EXCLUDED` / `VOID_EXCLUDED`; the shared kind-level bans live in
`UNDISCOVERABLE_KINDS`. If a power IS adoptable but has a creation-time gift, wire that gift into
`seedAdoptedPower` (reducer.ts) so an adopter actually receives it.

## Authoring rules

- Drawable cards go in the correct set directory (`cards/set1|set2|set3|set4|set5/`) and must be included by the set
  manifest in `sets.ts`. Set 5 is Cascades (not live): it starts from Set 2's pool and follows Set 2's rules
  (`docs/card-sets.md`).
- **Pool membership is ARRAY membership.** A rune is Basic because it lives in `RUNES` and Epic because it
  lives in `EPIC_RUNES`; `epic: true` is only the card's kicker. Moving a rune between pools means moving the
  def, not flipping the flag.
- **`sets: [...]` gates a rune/quest to particular sets — and set 1 is disabled.** A def gated to a disabled
  set silently never appears; omit the field for "every set". A gate is READ only through `gatedIn` /
  `runeOfferedIn` (`sets.ts`), never an inline `sets.includes(setId)`: a set that follows another set's rules
  (`SetDef.rulesLike`, Cascades follows Set 2) is offered what that set is. This is the difference between "archived" and
  "invisible", and it has fooled us before.
- **Archiving a hero = `wip: true`** on its def (`isArchivedHero`). Every picker (Play, Practice, lobby seats,
  Practice bots, Compendium, Mimic / Void / Power Shifter) filters it; `getHero` still resolves it; only the Scene
  Builder lists it, marked "(archived)". Rule R-HERO-01; pinned by `heroArchive.test.ts`.
- `token: true` = resolves but is never drawable (reward-only, generated, forge-only minions). `CARD_INDEX` is
  global, so an out-of-set granted card still resolves — that is why a rune may safely hand out a card the
  current set does not sell.
- Preserve ids when changing balance or text unless the owner asks for a migration.
- Every Gilded effect must be explicit and mechanically sensible — doubling is not always right.
- Prefer existing effect primitives; a new one belongs to `ascent-gameplay`.
- **Card text says what the card does now.** A live-scaling value must print its current number on every
  surface. A clause describing a mechanic the card no longer has — or one that cannot happen in the active set
  — is a defect, not flavour.
- **All-types cards** (`universalTribe: true`) must NOT restate "counts as all tribes" in their text; the ALL
  pill says it. They print `tribe: 'neutral'` in data and count as every tribe via the shared tribe helpers.

## Duos-only cards

Cards that exist only in Versus Duos / Ranked Duos live in `cards/duos/<tribe>.ts`, carry `duos: true`, and are
APPENDED to `DUOS_CARDS` (never in a set manifest). `duosPoolFor` adds them to any set whose tribes include theirs
(neutrals and spells: every set). Team effects use the primitives in `recruit.ts` / `ARENA_EFFECTS` (`giftTeammate`,
`teamGainMaxGold`, `effectPassCard`, the `passedCard` / `teamPassedCard` / `teammateSold` triggers). Only the manual
drag pass costs Gold; an effect pass is free. No card pass (drag or effect) is ever refused for a full hand (it waits on the teammate's run,
`duos.waiting`), and takes a Golden card only with `effectPassCard(..., { allowGolden: true })`. A Discover can carry a
Duos rider (`DiscoverSpec.duos`: `'rest'` gifts the options not taken, `'pass'` passes the pick). A Duos Whisper goes in
`cards/duos/whispers.ts` (`DUOS_WHISPERS`), never in `DUOS_CARDS`. Recipe and the list of primitives:
`docs/devlog/2026-10-30-duos-cards-foundation.md` and `docs/devlog/2026-10-30-duos-cards-discover-pass.md`.
Batch A (`docs/devlog/2026-10-30-duos-cards-batch-a.md`) added: per-turn caps (`oncePerTurn` / `perTurn: N`, live
"N left this turn"), the own-trigger guard (`guard: 'self' | 'rally'`, `selfObtain` for "when you buy or Discover this"),
and a `buffLeftmost` team effect. A Shop Rally and a buy are BROADCAST to the board, so an own-trigger team card needs the guard.
Duos-only RUNES carry `duos: true` (only a Duos forge offers them; engines in `sim/duosRunes.ts`). A combat team effect is
real time by construction: call `sendTeam` and the `teamSend` event + outbox hold do the rest (`docs/devlog/2026-10-30-duos-runes.md`).

## Art

Masters live outside the repo (`C:/Game Assets/Ascent Art/…`). Copy a master to
`packages/ui/src/art/<minions|spells|runes|…>/<id>.png` and run `npm run optimize-art` — it converts to WebP
and deletes the PNG. **Only wire art whose filename matches the card id or name.** Never guess from an
unattributed file; flag the ambiguity instead. Art is keyed by id, so a retribe or rename needs no rewiring.

## Patch notes

A gameplay change is not shipped until it is in the PLAYER changelog. When you add or change a card, rune,
hero, or an in-game UI/information behaviour, add a plain-English, spoiler-light
note as its own file in `packages/ui/src/patch-notes/` (`YYYY-MM-DD-slug.ts`; see its README; never the archive in
`patchNotes.ts`) for the title-screen Patch Notes, in the SAME PR, tagged with the
right category. There are TWO (owner 2026-09-21): `Balance` for any card, spell, hero or rune change or
addition and for every ranked-ladder change (medals, seasons, rating / placement points, promotion and
demotion rules, the rank screen); `Systems` for mostly everything else (screens, menus, effects, sounds,
tooltips, fixes). Skip build/test/tooling/refactor work; that is not player-facing (owner ask 2026-08-24).

## Verification

- Plain and Gilded text agree with the implementation.
- A gameplay change added a `patch-notes/` file (or you confirmed it is not player-facing).
- A BUG FIX added its rule to the oracle in the same PR — an approved rule appended to its domain file
  `packages/rules/src/registry/approved/<domain>.ts` with the owner's words as evidence and the new
  regression test as its `enforcement.refs`, so Doc Bot catches the regression (owner ask 2026-09-22; recipe
  in CLAUDE.md). The report's rule counts are generated placeholders — do not edit `final-report.md`.
- Tier, stats, tribe(s), keywords, token status, set membership are right.
- Discover/random pools can actually produce what the text promises.
- Named granted cards exist in the global index.
- The effect has a beat hook if the player must perceive it.
- Archived content is excluded without breaking saves/replays that resolve ids globally.

Run focused vitest plus `npm run audit`, `npm run text:audit`, `npm run typecheck`. Roster-count assertions in
the set tests will need updating when you add a card — that is expected, not a failure to route around.
