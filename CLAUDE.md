# ASCENT

Deterministic, **asynchronous auto-battler**. Battlegrounds-style loop: a shop phase (recruit + build a
7-slot board) alternating with auto-resolved combats — inside an **eight-seat elimination lobby**. Seat 0 is
the live player; the other seats are independently developed runs (recorded player snapshots, generated
hybrids, bots, or authored tutorial seats). Surviving seats are paired each round, **one authoritative
`simulate()` resolves each encounter and supplies BOTH sides' damage**, Armor absorbs before Resolve, and a
seat at zero is eliminated. **Final placement drives the ladder Rating.** Asynchronous by design: it never
requires two players online at once.

> ⚠️ **The 17-round course and the Line/Oath success contract are RETIRED.** `CONFIG.courseRounds`,
> `defaultLine`, `calibrationRounds`, `metLine` and friends still exist and are still read by tools, older
> replays and non-lobby modes — but the lobby has no course clock (`advanceCombat`'s victory branch excludes
> lobby mode) and no Line verdict. **Never infer current behaviour from a legacy symbol alone.** The lobby's
> `maxRounds: 60` is a stalemate backstop, not a course length.

> **This file is the engineering + agent-workflow contract only.** The game's *rules* (lobby structure,
> placement/rating, Resolve, quests, runes, matchmaking, terminology) live in
> [`docs/GAME-RULES.md`](docs/GAME-RULES.md); current content counts in [`docs/CONTENT.md`](docs/CONTENT.md);
> the forward queue in [`docs/roadmap.md`](docs/roadmap.md); the detailed history in
> [`docs/devlog.md`](docs/devlog.md). Keep game-design facts *out* of this file so it can't go stale.

## Performance is the north star

**The game must feel snappy at ALL times — this is fundamental to the feel of play, above all else.**
Treat a frame drop, a shop hitch, or drag stutter as a *defect*, not a polish item. When a change could
cost performance, **measure it before shipping** (`npm run perf` for engine/logic; Chrome DevTools for
render/paint). The full playbook — the headless harness, the manual render-profiling routine we run
together, and the established anti-patterns — lives in [`docs/performance.md`](docs/performance.md). The
load-bearing rules:

- **Don't animate paint properties in a *looping* animation** (`box-shadow`, `filter`, `drop-shadow`,
  `background`, `border-radius`) — they repaint every frame. Animate `transform`/`opacity` only
  (compositor-only). For a breathing glow, animate the **opacity** of a `::before` with a *static* shadow
  (see `kwglow` in `styles.css`). A short **one-shot** transition/animation may touch paint properties if
  profiled (e.g. the `cardbuff` / `questbounce` pops).
- **Don't read layout (`getBoundingClientRect`) per frame** — cache it once per drag (see `insertRectsRef`).
- **Memoize per-beat/per-frame list items** (`Unit` is `React.memo`'d with a value comparator) and keep their
  props referentially stable.
- **Don't deep-clone large read-only state** (the reducer shares `lastCombat` by reference).
- Always confirm a "slow" report against the **prod build**, not `npm run dev` (StrictMode + Vite dev are
  much slower than what players run).

## UI conventions

**The game paints a custom cursor** (the gauntlet SVGs in `public/cursors/`), wired in `styles.css`: `body`
sets the default, and one rule gives `.card, .btn, button, [role="button"]` the "open" gauntlet pointer. So
**never put a bare `cursor: pointer` (or any plain keyword cursor) on an interactive element** — a class
selector out-specifies the global `button` rule and swaps the game cursor back to the OS arrow, which reads as
the cursor "breaking" on that control (owner report 2026-08-24, hit on the Patch Notes ✕). Let the global rule
paint it, or, when an element genuinely needs its own cursor, use the shared cursor variable
(`cursor: var(--cursor-open), pointer` — or `--cursor-default` / `--cursor-closed`; never a raw cursor `url()`, which
would escape the Reactive Cursor setting, R-CURSOR-REACTIVE-01). Check any new button/overlay for this before
shipping.

**HUD controls take the pointer only through their drawn shape** (R-HIT-SHAPE-01): a board/HUD control whose art is not
its CSS box (a gem, an orb, a pill with a chip) gets a static shaped hit layer in `packages/ui/src/hitShapes.css` (box
and art `pointer-events: none`, one `::after` / child with a traced `clip-path: polygon()` or a `border-radius`). Trace
art with `node scripts/trace-hit-shape.mjs`; `hitShapes.test.ts` checks every polygon still fits its art file.

**The game is one scaled stage** (`packages/ui/src/stage.ts`, 2026-09-26). Below 1920×1080 it lays out AT
1920×1080 inside `#stage` and one `transform: scale(s)` fits it to the window; at or above that `s === 1` and
nothing changes. So: **portal / append into `stageHost()`, never `document.body`**; **no raw `vw`/`vh` or viewport
`@media` in CSS** (use `var(--lvw)` / `calc(N * var(--vw))`, or a `[data-lv~=…]` breakpoint); and **the coordinate
rule: measure in screen space (`getBoundingClientRect`, `clientX`), convert with `toStage` / `rectToStage` /
`stageViewport()` only where a measured value is written into a DOM CSS length.** Pixi stays in screen space (feed
it rects raw). `stageTripwire.test.ts` enforces the mechanical parts. Touch: a tap is a parked hover
(`touchInput.ts` + the `.tt-on` mirrors in styles.css), so a new hover-only tip needs its `.tt-on` twin.

**Never a `title=` attribute (or an SVG `<title>`, or `el.title = …`) on rendered DOM**: the native browser tooltip
breaks immersion (owner 2026-09-24). Use `aria-label` / `aria-description` for screen readers and the game's own
`.gtip[data-tip]` bubble for hover text; ESLint (`banTitleTooltips`) fails the build on it.

**Touch is a separate, opt-in layer; desktop must stay pixel-identical** (owner 2026-10-18). Touch-only styling lives
in `packages/ui/src/touchUi.css`, and every selector there starts with `html[data-touch-ui]` (written by `touchUi.ts`
only for a touch device on a scaled stage; `touchUi.test.ts` fails on an unkeyed rule). Hover rules need no manual
guard: `apps/web/hoverGuardPlugin.ts` moves them into `@media (hover: hover)` at build time so they never stick after
a tap. A hover REVEAL a finger must also reach needs a `.tt-on` twin in the same rule (touchInput.ts).

## Working with the user

**Ask clarifying questions whenever a direction is confusing or you're unsure what's wanted for a
specific ask** — don't guess at ambiguous UI/UX or design intent and build the wrong thing. Use the
question tool for genuine forks (the user's call); for the rest, state your assumption and proceed.
When you do make a judgement call on a fuzzy ask, flag it in your summary so the user can correct it.

## Architecture (non-negotiable)

The game is a **deterministic simulation, fully decoupled from the UI.**

- **Combat is a pure function** → event log → replay: `simulate(playerSide, enemySide, rng, cards)` returns
  `{ events, result, playerDamage, initial }` (each side is a `CombatSideState`). The UI animates the event
  log on its own clock; it **never computes outcomes**.
- **Cross-phase by default** (owner 2026-09-24, oracle rule `R-PHASE-01`): an effect, mechanic, trigger, tally or FX
  is wired to work in EVERY phase it can occur in (recruit / Shop, End of Turn, combat) and from EVERY source
  (player, rune, minion, hero, quest) by default. A phase-limited behaviour needs an explicit owner ruling; when
  unsure, ask the owner.
- **One seeded RNG** (mulberry32) threaded through everything via `fork()`. **`Math.random` is banned** in
  `core`/`content`/`sim` (ESLint-enforced). This buys replays, shareable seeds, daily runs, and cheap exact
  balance sims.
- **Cards live in SETS.** A set is the pool a run draws from, flipped live like rifts
  (`packages/content/src/sets.ts`); a run PINS its set at creation and reads it via `poolOf(state)` forever
  after, so flipping the switch never changes an in-flight or replayed run. Several sets can be live at once (Season 1
  has three places): a new run's set comes from `liveSetFor(seed)`, never from `activeSet()`, which is only the first live one; `CARD_INDEX` stays global (id→def needs no set). New cards go in that set's
  own `cards/<set>/` directory. See [`docs/card-sets.md`](docs/card-sets.md).
- **Cards are data + effect subscriptions**, never bespoke classes. New cards = data only unless they need a
  genuinely new effect primitive (add it to the factories + whitelist it in the content schema + the
  `EffectFactoryId` union).
- **Card text ALWAYS shows the CURRENT value of what the card is doing — a hard default, not a special case**
  (owner rulings 2026-07-02, reaffirmed 2026-07-08). Whenever a card's magnitude depends on live run/combat
  state (quests, tallies, auras, per-N improvements, spell power, Gold spent this turn, a per-spell / per-summon
  scaler, an escalating cast count, per-instance spell progress, …), the printed text must fold in the **actual
  number it will produce right now** — plus the countdown to the next step when there is one — never a static
  placeholder or the base rate alone. Wire it via the `cardText.ts` helpers into BOTH chains: `liveCardText`
  (shop / board / hand / Discover / end screen) and `Unit.tsx` (combat). A stale or base-only printed number
  is a **defect** — add the helper in the same PR that adds the scaling effect. When the live value simply
  equals a stat already shown in a corner badge (e.g. "deals its Attack"), referencing that stat by name is
  an acceptable way to stay current. (A sanctioned exception: a minion that *casts a named spell* may name the
  spell and let the spell's hover-preview show its live value, instead of restating it — owner ruling 2026-07-15.)
- **Never mutate shared `CardDef`s** — clone into combat `Minion` instances.
- Recruit-phase effects (Battlecry/Shout, buff-on-summon, consume) bake into stats before combat; the combat
  simulator runs combat-time effects (Start-of-Combat, Deathrattle/Echo, on-shield-break, on-kill) and emits
  log events. Combat event vocabulary lives in the `CombatEvent` union in `packages/core/src/types.ts` — that
  union is the source of truth for the event count (don't hardcode a number in docs).
- **Opponents are pinned.** Each run records the exact board it fought every wave (`servedBoards`) so a
  restored/replayed run serves those verbatim; matchmaking is wave-first + source-prioritized (see
  `docs/GAME-RULES.md` / `packages/sim/src/opponents.ts`).

## Monorepo

```
packages/core/     @game/core     pure engine: rng, types, event bus, effects, simulate()
packages/content/  @game/content  data-driven cards + threats + quests + runes, zod-validated   → core
packages/sim/      @game/sim      run loop: economy, shop, tiers, triples, scoring, quests/runes  → core+content
packages/ui/       @game/ui       React + Zustand: recruit screen + combat arena                  → all
packages/tools/    @game/tools    headless balance runner + combat harness                        → core+content
packages/progression/ @game/progression  account XP/level/crate rules + cosmetic catalog (dependency-free; Deno copy generated by
                                     `npm run progression:shared`, never hand-edit supabase/functions/_shared/progression*)
packages/guides/   @game/guides   guide wire types, limits, validation, word filter, write handler (dependency-free; Deno copy generated by
                                     `npm run guides:shared`, never hand-edit supabase/functions/_shared/guides*)
packages/rules/    @game/rules    the rules registry (the oracle) and content contracts Doc Bot checks
apps/web/          Vite app wiring ui + sim
apps/desktop, apps/mobile, apps/site, apps/dash   launcher + Windows app, phone app, website, owner dashboard
workers/versus/    the Cloudflare Versus Worker (every Versus mode + live games)
```
`ui` depends on the others **through public package entrypoints only** — importing an internal means the
boundary leaked.

### Repo skills (`.claude/skills/ascent-*`)

Nine skills carry the depth this file deliberately leaves out — they load only when the work matches, so this
file stays short:

- **`ascent-gameplay`** — effects, keywords, hero powers, reducer/simulator paths, and especially **effect
  wiring** (one ability fired through another's trigger), with the interaction matrix.
- **`ascent-content`** — authoring cards/runes/quests/heroes, pool + set membership, art wiring.
- **`ascent-lobby`** — the 8-seat lobby, pairing, placement/Rating, snapshots, and replay v2.
- **`ascent-locations`** — the gate reveal, living hero select, hero ripple, parchments, quick Compendium and Good Luck;
  how to add a location ([`docs/locations.md`](docs/locations.md)).
- **`ascent-choreography`** — beats, the Choreographer, Pixi FX, and consequence timing.
- **`ascent-fx-concepts`** — moving concept sheets for a new effect (4 or 5 playable ideas to pick from), before it is built.
- **`ascent-art`** — prompts and generation for card art in the locked art direction.
- **`ascent-patch-onepager`** — the one-page patch notes image/PDF for Discord.
- **`ascent-gift-aether`** — gifting a player Aether: ask the owner what it is for, then write the one
  `aether_gift(...)` line for the Supabase SQL Editor (the player sees the reason in a pop-up on next login).

They are **source, tracked in git**, unlike installed skill packages (which `.gitignore` still excludes). When
a rule in a skill stops being true, fix it in the same PR as the behaviour change.

## Commands

- `npm install` — install workspace deps
- `npm run typecheck` — `tsc --noEmit` across all packages: `typecheck:pkgs` (engine: core/content/sim/tools)
  then `typecheck:web` (presentation: `@game/ui` + `apps/web`, which need the DOM/JSX lib). Both are gated in
  CI as separate steps. `build:web` is a Vite/esbuild transpile and does **not** typecheck — this is the gate.
- `npm test` — Vitest (determinism + golden + effect tests)
- `npm run test:slow` — the NIGHTLY-ONLY vitest suites (`NIGHTLY_ONLY` in `vitest.config.ts`; today the
  strategist benchmark). `npm test` and PR CI skip them; `.github/workflows/nightly-slow-tests.yml` runs them nightly +
  on manual dispatch (a failed run = a regression). CI gives each `HEAVY_GROUPS` suite its own runner (`--mode heavy-<i>`).
- `npm run harness` — headless combat: prints a narrated event log + proves determinism
- `npm run lint` — ESLint (incl. the `Math.random` ban)
- `npm run docbot` — Doc Bot's correctness report (phase gaps, live-text + tribe-predicate + derivation tripwires) — see [`docs/docbot.md`](docs/docbot.md)
- `npm run build:web` — production build (the CI gate + what players actually run)
- `npm run dev` — live dev server

## Releasing: Ship Ascent (`npm run ship`)

**Only the exact phrase "Ship Ascent" from Mike or Kevin runs `npm run ship`. Nothing else publishes a GitHub release** (not
"release", "deploy" or "cut a build"; ask what they mean). It ships the desktop app that friends' installed copies update
from: it needs `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`, takes the tip of `origin/main`, builds the installer
in CI beside that commit's tests, and publishes the GitHub release only when `verify` AND the build's smoke test are green
(R-SHIP-PARALLEL-01: so start it right after the last merge, without waiting for `verify`; red tests publish nothing). Details: `scripts/ship.mjs`, `docs/superpowers/specs/2026-11-04-desktop-auto-update-design.md`.

**Every ship brings the launcher's two update pictures** (R-LAUNCHER-11, owner 2026-12-09: "whenever we ship ascent, this
should be baked in going forward. if none are provided, you should make the judgement calls, and generate them
yourself"). The launcher's Latest column has a wide Patch notes tile and a small Cosmetics tile; each release gets a new
picture for each. So on "Ship Ascent", BEFORE `npm run ship`:

1. `git log <latest release tag>..origin/main` and the new files in `packages/ui/src/patch-notes/`: pick the one note
   each tile should read from (the update's headline change; the newest cosmetics note, an older one when the update
   has no new cosmetics).
2. Edit `scripts/launcher-art.json`: a new `label` (today's date), each tile's `note`, and its picture. If Mike or
   Kevin handed over an image, use it (`"layout": "image"`, any size, it is cropped to the tile). If not, do not ask:
   compose one from the game's own art (`"panels"` for heroes, skins and packs; `"minions"` for minions in their real
   frames), and look at the result before you commit it.
3. `npm run launcher:art`, then PR and merge (ship waits for `verify` itself). A PR with only these files skips the game
   tests (R-CI-LAUNCHER-PICTURES-01), so keep anything else out of it. It can merge at any time: on `main` it waits for the tests of the commit before. Show both pictures in the same
   message as the ship result.

`npm run ship` refuses a commit whose pictures are the previous release's; `--keep-launcher-art` ships with the old ones
and is only for when Mike or Kevin says to.

**A ship takes the tip of `main`.** When the tip is red, or a change is still being tested, `npm run ship -- --green` ships the newest
commit that passed, and `--commit <id>` a chosen one (R-SHIP-COMMIT-01). Both leave out what merged later, so use them only when
Mike or Kevin says to: offer it, and name what would be left out.

**Exit code 3 means PAUSED for the SQL step:** the database does not know a new Worker's key yet. Relay
the printed SQL line(s) to the developer, and run `npm run ship -- --resume` only after they confirm it ran. Never run a
ship (or `--resume`) on your own initiative; `npm run ship -- --dry-run` is safe and only prints the plan. The build keeps
going during a pause. `npm run versus:key`, run once per shipping computer (it saves a standing key in the untracked root
`.env` and prints one SQL line), ends these pauses (R-SHIP-KEY-01). Never print or commit that key.

**After a ship comes the pool re-score, a job of its own** (R-STRENGTH-RESCORE-01, owner 2026-12-01). A recorded board's strength score is
saved at upload, so a release that changes combat ends with `NEXT: ... npm run ship:rescore`. The ship is done and reported at that
point: then run that command in the background as part of the same "Ship Ascent" (nothing waits for it). It fights every live recorded board again (its strength
score AND its round score, which the medal limits read) and writes the scores that moved, plus a full re-rating, to `supabase/backfill/rescore-v<version>.sql`. It can take half an
hour. If it stops, run it again; one left undone is carried on to the next release. **If the output ends with `ONE STEP LEFT`, relay its
`npm run db:apply -- ... --yes` line to the developer: an owner applies it, never Claude.** No file means nothing moved.
`--no-rescore` on the ship skips it; `npm run strength -- rescore` runs it by hand.

## Releasing: every Netlify package ships its Versus Worker (Versus is Cloudflare only)

**Desktop releases go ONLY through Ship Ascent (`npm run ship`, above); Netlify / `release:web` is being retired (plan Task 6).**

**`npm run release:web` deploys the Cloudflare Versus Worker for the SAME commit first, then builds the zip with its
URL baked in.** Every Versus mode (1v1, Group, Duos, Ranked Duos) and live-game spectating runs on that Worker
(R-VERSUS-CF-ONLY-01, owner 2026-10-29: "why are we using supabase for versus instead of cloudflare? stop doing
that"). It needs `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` in the environment, checks the Worker's `/health`
answers this build's engine, and sets a new Worker's result-writer secret (run the one SQL line it prints before
uploading). Tell the owner the zip AND the Worker URL / content revision in the same message.

There is **no Supabase Versus server to redeploy**: the `versus-resolve` Edge Function and the per-mode switch are
retired, and no mode ever goes back to Supabase (fix forward on Cloudflare). Supabase keeps only the records the
Worker writes (results, history, ratings, Live Games rows). Runbook: [`docs/versus-cf-cutover.md`](docs/versus-cf-cutover.md).

## Collaboration (2 devs — Kevin + Mike, both using Claude Code)

> New to the repo? Start with [`ONBOARDING.md`](ONBOARDING.md) (clone → install → verify → the rules).
>
> **Running several sessions at once? Read [`docs/concurrency.md`](docs/concurrency.md) FIRST.** The one rule
> that prevents most pain: each active session works in **its own worktree/clone off latest `origin/main`** and
> touches nothing else's — never another session's worktree, branch, or the shared primary checkout. Commit +
> push early (origin is the only durable copy), keep branches tiny, take `main` in often, and split by ownership
> seam so two sessions never edit the same file.
>
> **Run `npm install` INSIDE a new worktree before you trust a local `typecheck`/`test`.** A fresh worktree has
> no `node_modules` of its own, so every `@game/core` / `@game/sim` / `@game/content` import resolves through
> the ROOT symlinks — which point at the **primary checkout's** `packages/*`, on whatever branch that happens
> to be sitting on. Your own `packages/ui` edits still load (they are relative imports), so the run looks
> healthy while silently checking against someone else's in-progress engine. It surfaces as errors in files you
> never touched, which reads exactly like "`main` is broken" when `main` is fine (hit 2026-08-07 — three
> phantom `runeChef` errors from a checkout parked on an unrelated branch). One install per worktree fixes it
> for good. CI is unaffected: it clones clean and installs.

- **`main` now requires a green `verify` check to MERGE — but the discipline below is still the real guard.**
  As of 2026-08-12 a base-branch policy blocks merging a PR into `main` until the required **`verify`** status
  check (the CI workflow: typecheck + lint + test + build:web) passes: `gh pr merge` fails with *"the base
  branch policy prohibits the merge"* / *"Required status check 'verify' is in progress"* until it is green.
  This is NEW — it was verified ABSENT on 2026-08-05 and added since. It is not visible through the classic
  protection API (`branches/main/protection` still 404s) or the repo rulesets endpoint (`rulesets` and
  `rules/branches/main` return `[]`), so it is most likely an ORG-level ruleset — do NOT conclude
  "unprotected" from those empty endpoints. What is NOT confirmed: whether the policy also blocks a *direct
  push* or *force-push* to `main` (untested — don't try it). So keep every rule below as hard regardless; the
  server gates the merge, the discipline gates everything else.
  - **Never commit or push straight to `main` — open a PR.** Squash-merge (one clean, revertable commit per
    feature). Never force-push `main`.
  - **CI `verify` is now a REQUIRED gate.** `.github/workflows/ci.yml` (typecheck + lint + test + build:web)
    runs as the `verify` check and MUST be green before a PR can merge. After you push, `gh pr checks <n>
    --watch` until `verify` passes, then merge. It can briefly report *"no checks"* for a minute or two before
    `verify` starts — that is not "CI disabled", just not-yet-started; wait and re-poll. Since 2026-09-24 the
    work runs as parallel `checks` + `test (N)` shard jobs and `verify` is the aggregator that `needs:` them
    all — it stays pending until the slowest shard ends and fails if any job failed, was skipped or cancelled.
    Since 2026-10-28 PRs skip the heavy self-play shards (they run on push to `main`, nightly, dispatch, or a PR
    labelled `ci:heavy`) — see [`docs/concurrency.md` §7](docs/concurrency.md#7-ci-what-runs-where).
  - **Claude MAY merge from the CLI** once `verify` is green — `gh pr merge --squash` then works with no
    override. Anything `gh` does is attributed to the authenticated owner, so "a review from the other person"
    is a convention between the two of you, not something the repo can check. Ask first when the change is
    risky. Do NOT reach for `--admin` to bypass a pending `verify`: the harness safety classifier blocks
    `--admin` merges anyway, and the check just needs to finish (hit 2026-08-12).
  - **`gh pr merge --delete-branch` can report failure AFTER a successful merge.** It merges server-side,
    then tries to check `main` out locally — which fails when a worktree already holds it
    (`fatal: 'main' is already used by worktree at …`). Confirm with `gh pr view <n> --json state,mergedAt`
    before assuming the merge didn't land, and clean the branch up by hand.

  *The `verify` check is now enforced (above), so red PRs can no longer merge. What is still NOT machine-
  enforced (as far as tested): the "open a PR, never push straight to `main`" rule and "squash-merge" — those
  remain discipline. If you want those enforced too, an explicit `main` ruleset requiring a PR would close the
  gap.*
- **GitHub Flow, short branches.** One feature/fix = one branch = one PR, lived in hours-to-~2-days. Branch off
  latest `main`; rebase on `origin/main` at the start of a session and before pushing. Name by risk: `feat/…`,
  `fix/…`, `chore/…`, `refactor/…`, `docs/…`.
- **Prove the checks ran.** Before claiming done: `npm run typecheck && npm run lint && npm test && npm run
  build:web` all green — report the result.
- **Scope discipline.** Stay inside the feature's files. No "while I was in there" refactors — propose those as
  their own PR. Read the diff before committing; never blind-commit Claude's output.
- **Serialize the hot files.** Don't have both devs/agents editing the same chokepoint at once. Announce and
  rebase frequently. The most expensive conflicts live in: `packages/sim/src/state.ts` + `reducer.ts` (run
  state), `packages/core/src/types.ts` (shared types), `packages/ui/src/store.ts` (Zustand),
  `packages/sim/src/opponentPool.data.ts` (generated — never hand-edit; re-run `npm run pool`).

### Ownership map (the cheapest collision-avoidance — update as work shifts)

Split along the **simulation ↔ presentation** seam; meet only at the package entrypoints + shared types.
- **Kevin** — engine + content + run loop: `packages/core/**`, `packages/content/**`, `packages/sim/**`,
  balance tools (`packages/tools/**`).
- **Mike** — presentation: `packages/ui/**`, `apps/web/**` (React, GSAP, styles, audio).
- **Shared boundary (coordinate before changing):** `packages/core/src/types.ts` (combat event vocab,
  `CombatEvent`/`CombatResult`), the package public entrypoints, and any new card-data ↔ UI contract.

## Documentation — update it when its CONTRACT changes, not on every commit

The old rule was "every commit must update devlog + roadmap + README." It was replaced on 2026-08-20 because
it cost more than it bought: it produced churn on trivial commits, and — since every devlog entry prepended to
the same line of one file — it made a merge conflict *inevitable* between any two same-day sessions. Update
each doc when the thing it describes actually changes:

- **`docs/devlog/`** — a NEW FILE per entry (`YYYY-MM-DD-slug.md`; see
  [`docs/devlog/README.md`](docs/devlog/README.md)). Write one for **meaningful shipped work, migrations,
  owner decisions, and non-obvious fixes** — what a future session would otherwise re-derive. Not for typos,
  lint, or dependency bumps. **Never prepend to `docs/devlog.md`** — that file is the archive through
  2026-08-20, and prepending is exactly what made concurrent work conflict.
- **`docs/roadmap.md`** — only when priority or status actually moves. Finishing something means deleting it
  here (the devlog is the history); discovering work means adding it.
- **`README.md`** — setup, product identity, and major user-facing capabilities. It is **not** a per-commit
  changelog; keep *Recent changes* to a few genuine headlines and let the devlog carry the rest.
- **`docs/GAME-RULES.md`** and the architecture docs — whenever player-facing behaviour or an architectural
  contract changes. This is the one that must never lag: a stale rules doc makes agents wrong, not just
  uninformed.
- **Content counts are GENERATED, never hand-maintained** — see [`docs/CONTENT.md`](docs/CONTENT.md).
- **`packages/ui/src/patchNotes.ts` — the PLAYER-FACING gameplay changelog** (title-screen Patch Notes button).
  Whenever a GAMEPLAY change ships — a new/changed hero, card or rune, or an in-game UI/information change —
  add a plain-English, spoiler-light note in the SAME PR (owner ask 2026-08-24). **Each note is its own file**
  in `packages/ui/src/patch-notes/` (`YYYY-MM-DD-slug.ts`, see its README); never edit the archive list in
  `patchNotes.ts`, which is closed (2026-12-05: same-day PRs all prepending to it conflicted every time).
  Non-gameplay work (build, tests, docs, refactors, dev tools) does NOT go here. Enforced by convention.

## Bug fixes become rules — every single one, in the same PR

**A bug is not fixed until the oracle knows the rule.** Whatever its size, every fix we find and solve adds
(or updates) an **approved rule** in the registry's **domain file**
[`packages/rules/src/registry/approved/<domain>.ts`](packages/rules/src/registry/approved/) (one file per
`RuleDomain` — `combat.ts`, `text.ts`, `runes.ts`, … — appended at the END of that file's array; the index
`approved/index.ts` concatenates them and is never edited for a new rule)
in the SAME PR as the fix, so Doc Bot catches the regression instead of us finding it again (owner ask
2026-09-22: *"every single bug fix we find and solve gets written into the oracle so that docbot always
catches issues"*). No exceptions for one-liners, UI-only fixes or "obvious" ones.

The one-line recipe, on top of the fix and its regression test:

1. **New id** in the `R-<TOPIC>-<NN>` scheme (`R-PUMMEL-01`, `R-RANK-02`, …). Grep `registry/approved/` for
   the highest `NN` on that topic (a topic can span domain files). **Ids are stable and never recycled** —
   amend an existing rule instead when the ruling is the same rule, wider. File it under its `domain` —
   `approved.test.ts` fails a rule whose `domain` does not match the file it sits in.
2. **`statement`** = the RULE in plain language, not the fix. What must always be true, phrased so it would
   still read right on a card we have not written yet.
3. **`evidence`** = at least one `owner-chat` entry quoting the owner's actual words, plus a `fix-pr` or
   `code` entry naming the PR and the implementing file. *Evidence never approves a rule; only an owner
   decision does* — so if the owner never ruled, it is a `needs-ruling` question, not an approved rule.
4. **`currentBehaviour`** = what the code does today and since when. Honest: "PARTIAL" is a legal answer.
5. **`enforcement: { kind: 'scenario', refs: [<the regression test>], lastVerifiedAt: '<today>' }`.** Every
   ref must exist on disk and must genuinely pin the rule — the registry integrity test fails on a missing
   path, and the approved-but-unenforced ratchet must not grow. A ref that pins something *near* the rule is
   worse than none: say so in `currentBehaviour`. If the real pin is still on another branch, add an
   `OPEN_PINS` entry in `packages/rules/src/enforcement.test.ts` — CI then reddens the moment that file lands
   without being cited, so the follow-up cannot be forgotten.

Then `npx vitest run packages/rules` and `npm run docbot:report -- --check`. **Do NOT edit
`docs/docbot2/final-report.md`**: its rule totals are `{{rules.total}}` / `{{rules.approved}}` placeholders the
generator fills at read time, so adding a rule never touches the report and two rule PRs never conflict on it
(the check fails if someone writes a literal back).
