# ASCENT Analytics (private dev dashboard)

A private page for Kevin and Mike: games finished, accounts active, new accounts, and per-hero / per-tribe / per-mode
stats. It is its own Cloudflare Pages project (`ascent-dash`), separate from the game and from the site. It never imports
game code.

```
Browser ──(Cloudflare Access login)──> Pages: static page (dist/)
                                       Pages Functions: /api/overview, /api/breakdown
                                         1. all five secrets present, else 500
                                         2. Cf-Access-Jwt-Assertion verified (team certs, AUD, issuer, expiry), else 401
                                         3. email on ALLOWED_EMAILS, else 403
                                         4. 60 s in-memory cache, else POST /rest/v1/rpc/analytics_* with the service key
Supabase: public.analytics_overview / public.analytics_breakdown (service_role only) -> one small JSON each
```

The service role key exists only as a Cloudflare secret, read by the Functions. It is never in the repo and never in
the page's JavaScript.

## Moderation (the second tab)

`Analytics | Moderation` in the nav (`#view=moderation` in the URL; the tab shows the count of open items). Owner ask
2026-11-22: "build the reporting dash and account name and party name flags" (R-NAME-FILTER-01).

```
GET  /api/moderation/queue   ?reports=open|reviewed|all&names=open|done|all[&fresh=1] -> moderation_queue
GET  /api/moderation/search  ?q=<name, Name#1234 or an id>                          -> moderation_search
POST /api/moderation/action  { action: review | clear | reset, ... }                -> moderation_review_report /
                                                                                       moderation_clear_flag /
                                                                                       moderation_reset_name
```

- Same guard as the analytics routes (secrets, Access JWT, ALLOWED_EMAILS; fail closed). A POST must also be same-origin
  (`Origin`, and `Sec-Fetch-Site` when sent), `application/json`, and carry `x-dash-action: 1`. The actor written to the
  log is always the verified Access email, never anything in the body.
- Reads use the 60 s cache; every action drops the cached moderation reads and the page re-reads with `fresh=1`.
- **DM reports**: newest first, with the reporter, the reported player, how often that player was reported, and the
  messages around the reported one, copied at report time (messages are pruned after a day; reports keep 180 days).
  Mark reviewed (optional note) or Reset sender name.
- **Names**: the flags written by the name filter (`packages/sim/src/nameFilter.ts`, mirrored as
  `moderation.name_verdict`): account names (`profiles.author`), Duos team names (`duos_teams.name`) and Versus room
  names (reported by the room Worker). A search finds any account or team. Looks fine closes a flag; Reset name (with
  a confirm step in the card) sets an account to `Player` (tag kept unless taken) or clears a team name, and the old
  name cannot be taken back. A room cannot be reset (it lives only in the Cloudflare room).
- **Log**: every action, who, when, before and after (`moderation.log`).
- SQL: `supabase/migrations/2026-11-28-moderation.sql` (owner applies it, like the analytics one). Until it is applied
  the Moderation tab answers "The database did not answer".

## The look and the art

The page wears the game's own menu style: the Docked rail / party-home shell tokens (`packages/ui/src/partyHome/shell/shell.css`,
`partyHome/kit/kit.css`, `uiTheme.css`), the Outfit face the menus use, and the gauntlet cursors. The art is the game's,
copied in at build time by `scripts/sync-game.mts` (run by `predev` / `prebuild`, output gitignored), resized but never
re-toned:

| On the page | From |
|---|---|
| Hero portraits + real names | `packages/ui/src/art/heroes/<id>.webp` (128 px), `HEROES` in `@game/sim` |
| Portrait ring | `packages/ui/src/hero-select/heroportrait.png` (the `.portring` recipe) |
| Medal crests | `packages/ui/src/art/ranks/<medal>.webp` (128 px) |
| Mode rows | `packages/ui/src/art/modes/{lobby,practice,versus,learn}.webp` (480 px) |
| Tribe glyphs, names, colours | `Icon.tsx` via `gauntlet/tribeIcon.ts`, `TRIBE_LABEL` (careerData.ts), `--t-<tribe>` (styles.css) |
| Backdrop, plate grain, brand mark | `apps/web/public/backdrops/world-soft.webp`, `partyHome/ornaments/vellum.webp`, `ascenticon.png` |
| Live set (fixture ids, set line) | `activeSet()` in `@game/content`, `playableHeroes` in `@game/sim` |

The page has no runtime import of game code; it reads the generated `/game-data.json` and `/game.css`.

## Ranges, live updates and what a range costs

- **Any range.** Presets Today, Yesterday, 7 / 30 / 90 days, All time, or free From / To. Everything on the page (tiles,
  both charts, the detail tables) follows it. The range and build sit in the URL hash (`#range=today`,
  `#from=2026-11-01&to=2026-11-22&build=0.1.0+abc`), so a link opens the same view.
- **Chart buckets** follow the span: one day by HOUR (in the viewer's time zone; today stops at the current hour), up
  to 92 days by day, up to two years by week, longer by month. A chart never has more than ~120 bars.
- **Live.** While the range reaches today the page re-reads every 60 s (the same as the server cache, never faster),
  stops while the tab is hidden, and reads once when it comes back. The nav shows a Live chip and "Updated Xs ago".
  Past-only ranges never poll. A live range is compared with the period before *up to the same point* (today so far vs
  yesterday so far).
- **No span cap (decision).** Every source is read by a time-index range scan (`run_history_created_at` etc.; the plan
  is a Bitmap Index Scan, see the bench output) and only aggregates go back, so a long range costs rows scanned, not
  payload. Measured with `npx tsx apps/dash/scripts/bench-analytics.mts 50000` (PGlite, single-threaded WASM, so an
  upper bound; ~50k finished games over a year, Career rows carrying a ~3 KB entry, run_history 19 MB):

  | Range | overview | breakdown | payload |
  |---|---:|---:|---:|
  | today | 32 ms | 20 ms | 3 + 15 kB |
  | 7 days | 39 ms | 44 ms | 2 + 17 kB |
  | 30 days | 56 ms | 134 ms | 6 + 17 kB |
  | 365 days | 273 ms | 1.5 s | 11 + 17 kB |
  | all time | 286 ms | 1.5 s | 11 + 17 kB |

  The slow part of a year-long breakdown is reading every Career entry (tribes, medal); today's data is a few thousand
  rows, so that is far off. With the 60 s cache, a page left open on "All time" costs at most one such read a minute.
  If the tables ever grow past ~10x this, the next step is a nightly per-day rollup table, not a cap.

## The other parts (round two, `supabase/migrations/2026-11-29-analytics-v2.sql`)

Analytics has six parts, each a medallion tab (`#...&sec=players`): Overview, Players, Live & social, Progression,
Health, Balance (owner 2026-11-22: "separate health and balance"; the old combined tab was `sec=health`, which still opens
Health). Each part is one service-role-only RPC behind the same guard and 60 s cache, read only while it is open, so
opening Health never pays for the balance scans.

| Metric | Source (table.column) |
|---|---|
| New players, day-1 / 7 / 30 return, weekly cohorts | `analytics.first_game_at()` (the first finished game across run_history, practice_games, versus_matches, versus_group_seats, tutorial progression_results), then any later finished game. A return counts only after its whole window has passed. |
| DAU / WAU / MAU, stickiness | distinct `user_id` of `analytics.player_games` over the 1 / 7 / 30 days ending at the range end; stickiness = average daily / monthly |
| Games per player | `analytics.player_games` grouped by `user_id` |
| Hours played | `run_history.entry->>'activeMs'` (lobby) + `practice_games.tp_active_ms` (practice). Versus records no play clock. |
| When games finish | `analytics.player_games.at` by ISO weekday x hour, viewer time zone |
| Online / in a game / by mode now | `player_presence.status`, `.mode`, `.updated_at` (last 5 minutes) |
| Watching now | `spectate_presence.at` (last 3 minutes) |
| Versus matches by mode | `versus_matches` (phase complete) + `versus_group_matches.options->>'mode'` (dev-forced skipped) |
| Duos teams formed | `duos_teams.created_at` |
| Friend requests / friends made / totals | `friendships.created_at`, `.accepted_at`, `.status` |
| Game invites, accept rate | `friend_invites.kind`, `.status`, `.created_at` |
| Messages sent | `count(direct_messages)` by `created_at` (never `body`; only the last ~24 h exist) |
| Players per division now | `profiles.rank_division` where `rank_season` = the newest `rank_results.season` and the player has a result in it |
| Points movement | `rank_results.applied_delta`, `.promoted`, `.demoted`, `.division_before`, `.created_at` |
| Account levels | `profiles.account_level` where `account_xp > 0` |
| Achievements per bucket, most / rarest | `achievement_completions.completed_at`, `.achievement_id` (+ `achievement_catalog` for the zeros); names from `@game/progression` ACHIEVEMENTS |
| Most equipped cosmetics, worn titles | `cosmetic_loadouts.cosmetic_id` (+ `cosmetic_catalog.category`), `profiles.equipped_title_id`; names from COSMETICS / TITLES |
| Crash reports | `client_crash_reports.created_at`, `.build`, `.last_step` |
| Bug reports | `bug_reports.created_at`, `.status`, `.severity` |
| Daily health check | `ops.health_status`, `ops.health_latest` (check_name, status, source, ts) |
| Database size, biggest tables | `pg_database_size`, `pg_total_relation_size` vs the Free plan's 500 MB |
| Retention cleanup | `ops.retention_rules` (last run, deleted, errors) + the last 7 `ops.events` where `source = 'retention'` |

## Round three: Live, Players, Fun stats (`supabase/migrations/2026-12-01-analytics-players-fun.sql`)

Owner 2026-11-28: player names live and in game, play time and average game length by player, a cleaner page, and fun
insights that are shareable. The nav is one row: **Overview | Live | Players | Fun stats | Balance | Cosmetics | Health | Moderation**
(each wears the game's gold menu icon). Old links still land: `sec=social` opens Live, `sec=progression` opens the Players
ladder tab. Players has three tabs (`&tab=`): All players, Retention (the old Players part), Ladder and progression.
Any name opens the player panel (`&player=<uuid>` in the URL).

| Route | RPC | What |
|---|---|---|
| `GET /api/live?tz=` | `analytics_live(tz)` | Everyone the hub saw in the last 5 minutes by handle (`profiles.author` + `discriminator`), status, presence mode, the client's game status (`player_presence.game`: mode, hero, round, step, place, Health, tier) or screen (`act`), and who is watching (`spectate_presence`). Never an email. |
| `GET /api/roster` | `analytics_roster(from, to, tz)` | The 300 accounts with the most games in the range: games, play time, average game, best and average place, per mode (`[games, timed, ms, best, place sum, placed]`, so the mode filter needs no read), first game ever, last game, last seen, rank now. |
| `GET /api/player?user=<uuid>` | `analytics_player(user, from, to, tz)` | One player: totals, minutes per bucket, modes, top heroes and tribes, their fun stats, records, recent games. A bad id is a 400 before any database call; a test account is "not found". |
| `GET /api/fun` | `analytics_fun(from, to, tz)` | Each counter lobby-wide (total, players, top 5, the best single game with its date) and Career records (biggest final-board minion, peak minion, longest games, most rounds, MVP damage, most play time). |

**Play time and game length.** The game's active play clock (`packages/ui/src/activePlayClock.ts`: a game on screen with
the window focused, no step over 60 s). Lobby: `run_history.entry.activeMs` (since 2026-10-09). Practice:
`practice_games.tp_active_ms`. Versus, Ranked Duos and the tutorial record **no clock**: they count as games, never as
time (the page says "no clock"). A clock over 4 hours is left out as an error. Average game = play time / games with a clock.

**Fun stats, live now** (from `progression_results.facts.metrics`, the achievement observer's run counters sent with every
settled Ranked, Practice and Versus game since 2026-09-28; tutorial and unrated lobbies excluded): Dwarven Ales cast,
Rubies played, Shop minions Consumed, Shouts, Shop spells, Echoes, Rallies, Imps and Beasts summoned, minions Gilded, Gold
spent, Shop refreshes, minions sold, Discover picks, hero power uses, Runes and Epic Runes forged, enemy minions destroyed,
players knocked out, damage to players, flawless fights; and the per-turn / per-fight records (most Gold, Ales, Rubies,
Shouts and spells in one turn, biggest hit, biggest board, biggest minion Consumed, longest win streak, biggest hit on a
player, most kills in one fight). Some counters arrived later (the mechanic batch on 2026-11-20); a card says "Tracked
since" when its counter starts inside the range. From Career rows: biggest final-board minion (card, stats, who, when),
longest game, most rounds, top MVP damage, most play time.
**Tracking from 2026-11-28 (needs the new game build):** the **peak minion**, the biggest minion a board held at any point
of the Shop (`entry.peak`, from `AchTally.peak` in `packages/sim/src/achievementMetrics.ts`, an observer only).

**Share cards.** Every insight is a card with **Save image** (a 1200 x 630 PNG drawn on a canvas in the page: same-origin
art and the page's Outfit, no library, no new host, so the CSP is unchanged) and **Copy** (its sentence). The Overview
opens with a Highlights strip of the range's best cards.

**Polling.** Live re-reads every 60 s while visible (whatever the range). The players table and the fun stats are the
heaviest reads, so a live poll skips them; they re-read on Refresh or a range change.

**Cost** (`BENCH_ROUND3=1 npx tsx apps/dash/scripts/bench-analytics.mts 50000`, PGlite single-threaded WASM, so an upper
bound; ~50k games, a ~3 kB fact document each; `BENCH_PROFILE3=1` adds the pieces):

| Range | live | roster | player | fun | payload (roster / fun) |
|---|---:|---:|---:|---:|---:|
| today | 46 ms | 121 ms | 59 ms | 107 ms | 35 / 27 kB |
| 7 days | | 143 ms | 51 ms | 493 ms | 104 / 27 kB |
| 30 days | | 212 ms | 58 ms | 1.9 s | 110 / 27 kB |
| all time | | 0.9 s | 0.3 s | 9.2 s | 154 / 27 kB |

Temp: 0 for fun at every range, under 1 MB for roster. The fun read aggregates one row per account with a column per
counter (an unpivot-first draft multiplied the rows by the counters and spilled ~1 GB of temp at 15k games). All time
fun is the slow one; at today's volume (a few thousand games) it is well under a second. If it ever matters, the next
step is a nightly per-day rollup like `balance_daily`, not a cap. Apply: run the file once (SQL editor or
`supabase db query --linked -f supabase/migrations/2026-12-01-analytics-players-fun.sql`); it is additive and idempotent,
writes no rows and needs no backfill. Check with `select public.analytics_live('UTC');` as the database admin.

## The dev balance view (the Balance tab)

Owner 2026-11-22: "add minion, spell, and rune balance data to the balance page ... this will become our new dev
balance view". Views: Heroes, Tribes, Ancients, Minions, Spells, Runes. Filters: mode (ranked lobby default, unrated,
all lobby) and set (live set default) are server filters; tribe, tier, minimum sample and the sort are on the page.

**Every row, any sort (owner 2026-11-30: "i cant see all heroes here and i want to be able to sort by the different
columns").** Heroes, Tribes and Ancients list every hero / tribe / Ancient: the server returns all with a game (the old
12 / 12 / 8 cut is gone, `2026-12-08-analytics-balance-every-row.sql`) and the page adds the rest of the roster as zero,
dimmed rows (the set's playable heroes and tribes from `game-names.json`; "All sets" = every lobby hero; every Ancient).
Every column header sorts (a button; the second click reverses; first-click direction: counts and rates high first,
places low first, names A to Z). A missing value sorts last; on a rate or place column the dimmed rows stay under the
confident ones. The sparkline column sorts by its latest bucket. Each view remembers its sort for the session. Cards and
runes add a name search and an "Any" minimum sample (with a set chosen, that lists the set's never-offered cards too).

**Method (the in-game Balance Report's, owner ruling 2026-09-22).** A "runs that had X vs everyone else" placement gap
is a survival statistic, so cards and runes are compared at EQUAL ACCESS, and the page says "association, not causation":

| View | Compared | Raw or adjusted | Source |
|---|---|---|---|
| Minions, spells | runs that took it (shop or Discover) vs runs whose shop or Discovers showed it and passed; one observation per run | **raw at equal access**: not stratified by round band or shop tier | `run_telemetry.offered_cards`, `bought_cards`, `discover_offered_cards`, `discover_bought_cards`, `placement`, `player_key`, `set_id`, `unrated` |
| Runes | runs that picked it vs runs offered it at the forge that skipped it (equal forge access) | **raw at equal forge access**; the forge turn is not recorded | `run_telemetry.offered_runes`, `picked_runes` |
| On final board (minions) | runs whose final board held it, their average place, how many golden | **raw, survival-biased** (labelled so) | `run_history.entry->'board'->'minions'[].cardId` / `.golden` |
| Heroes, Ancients | every game with it vs the field average | **raw** | ranked `run_history.hero_id`, `entry->'board'->'ancient'->>'id'` |
| Tribes | the final board's top tribe vs the field | **raw, survival-biased** | `run_history.entry->>'dominantTribe'` |
| Field | every lobby run in the filter | n/a | `run_telemetry.placement` |
| Names, art, tier, tribe, set | build time (`scripts/sync-game.mts` → `game-names.json`) | n/a | `ALL_CARDS`, `poolFor(set)`, `art/minions`, `art/spells`, `art/runes` |

Per item: runs taken of runs seen, take / pick rate, unique players, average place taken vs passed, the difference in
the report's v2 words ("1.1 better", "0.6 worse", "no clear difference", "insufficient comparable data") from a 95% Welch
interval (only at 5+ a side), the report's evidence gates (Candidate = 10+ a side and 3+ players; Supported = 20+ and 5+;
else Insufficient evidence, dimmed), and a sparkline of the takers' average place per week (per month past ~4 months).

**Cost and the rollup.** Reading every run's card arrays live took ~70 s for All time at 50k runs, so cards and runes
read `analytics.balance_daily`: one row per (UTC day, mode, set, card or rune, taken or passed) with additive sums
(count, placement sum, sum of squares, top-4) and up to 10 distinct player keys. Unique players are exact below 10 and
shown as 10+ above (the gates need 3 and 5). Card / rune days are UTC days; today is always read live.

**Filled one UTC day at a time (fix 2026-11-22).** The first live apply ran a one-shot all-history backfill whose sort
spilled to disk and hit "No space left on device" on the Free plan. Now the migration rolls up NOTHING (bench: re-apply
on ~50k games in ~15 ms, 0 temp). `analytics.balance_rollup_catchup(n)` rolls up at most n finished days, oldest
first, one day per aggregate (bench: slowest day 55 ms, 0 temp at work_mem 2 MB), and records its progress in
`analytics.balance_rollup_state`. The pg_cron job `analytics-balance-rollup` (03:47 UTC) runs it with n = 14; to
fill history sooner run `select analytics.balance_backfill_step(14);` until it reports `remaining: 0` (each call
is its own transaction). Until then the page says which days the card and rune numbers cover. Every long-range read sets
its own work_mem (16 MB; 32 MB for Balance) so All time sorts in memory: 0 temp for every tab at ~50k games.

**What the data cannot support here (so the page does not fake it):**
- The ADJUSTED association (first affordable offer, round band × shop tier strata): it needs each run's per-offer wave and
  gold in `run_telemetry.derived` (~100 kB a run). The in-game Balance Report computes it client-side; this view shows
  the raw equal-access numbers and says so.
- "Alive at the same round": not recorded per offer server-side (the in-game report does not do it either).
- Spells CAST: only taken (bought) is in the flat columns; casts sit in `derived`.
- The rune forge turn: not recorded, so runes are compared at forge access, not at the same round.
- Stacked streams: the flat arrays can carry an earlier run from the same browser session (the in-game report reads
  `derived` by its last wave segment instead); a known source of noise in these raw counts.

Cost at ~50k games (bench, PGlite under load, so conservative): see the table in the PR / devlog; Health is ~30 ms at
any range, the Balance tab ~0.15 s for 7 days and a few seconds for All time, cached 60 s.

Not supported elsewhere: Gauntlet games (no per-game row); DMs beyond the last day (pruned hourly); Versus rooms (the room
table is retired, so only finished matches count); a live Live Games count (the directory is in the Worker); play time
for Versus.

## Cosmetics (`supabase/migrations/2026-12-27-analytics-cosmetics.sql`)

Owner 2026-12-06: "track pack opens, what cosmetics are most and least owned and equipped". One read,
`GET /api/cosmetics` -> `analytics_cosmetics(from, to, tz)` (service role only, test accounts left out like every read).

- **Packs, in the range.** Opened (`packs.opened_at`), made and bought (`created_at`; bought = `price_paid > 0`), Aether
  spent, a per-bucket chart, a table per pack look, where packs came from (`source` before the colon), and the cards they
  gave by rarity with the duplicate share. "Still sealed" is now, not ranged.
- **Owned and equipped, right now (not the range).** Every active catalog item in an enabled category with its owners
  (`player_cosmetics`) and wearers (`cosmetic_loadouts`, plus `profiles.equipped_title_id` for titles). The page ranks
  Most / Least owned and Most / Least equipped, filtered by category. Least owned leaves out secret items (nobody can
  aim for them). Least equipped is items people own but wear the least (wear rate, then the most owners), so an item no
  one owns only shows under Least owned.
- Tested by `src/cosmetics.test.ts` (the rankings) and `src/server/cosmetics.db.test.ts` (the SQL, executed).

## Run it locally (made-up data)

- `npm run dash:dev` starts Vite at http://localhost:5190 with a FIXTURE `/api/*` (src/fixture.ts, every number
  invented; the page shows a "Sample data" badge). No database, no Access, no keys.
- `npm run dash:build` builds `apps/dash/dist`. `npm run preview -w apps/dash` serves that build with the same fixture.
- `npm run functions:build -w apps/dash` compiles the Pages Functions (a check only; no deploy, no login).

## Deploying

- `npm run dash:preview` builds and makes a preview deploy (branch `preview`).
- `npm run dash:deploy` is the production deploy. It refuses unless you also pass `--owner-approved`, which is only for
  after the owner has said go: `npm run dash:deploy -- --owner-approved`.
- Add `--dry-run` to either to print the wrangler command without building or deploying.

Both need `CLOUDFLARE_API_TOKEN` (Account, Cloudflare Pages, Edit) and `CLOUDFLARE_ACCOUNT_ID` in the environment.
The script runs wrangler from `apps/dash`, so `functions/` and `wrangler.toml` deploy with `dist/`.

## Owner setup (once, in this order)

1. **Apply the SQL.** Run `supabase/migrations/2026-11-27-analytics-dashboard.sql` (Supabase SQL editor, or
   `supabase db query --linked -f <file>`). It is additive and idempotent: a private `analytics` schema, two
   `public.analytics_*` functions executable by `service_role` only, and four small time indexes. Check it with
   `select public.analytics_overview(current_date - 6, null, 'UTC');` as the database admin.
2. **Create the Pages project** with `main` as its production branch:
   `npx wrangler pages project create ascent-dash --production-branch main`.
3. **Cloudflare Access** (Zero Trust dashboard):
   - Access > Applications > Add > Self-hosted. Domain: `ascent-dash.pages.dev` (and any custom domain you add).
     Policy: Allow, Include > Emails: Kevin's and Mike's addresses. Nothing else (not "Everyone", not a domain rule).
   - On the Pages project: Settings > General > Access policy > Enable, so the `*.ascent-dash.pages.dev` preview
     URLs are covered too (it creates a second Access application).
   - Copy each application's **Application Audience (AUD) Tag** (Application > Overview).
   - Note your team domain (Zero Trust > Settings > Custom Pages: `<team>.cloudflareaccess.com`).
4. **Set the secrets** on the Pages project (production. Previews get none unless you add them under Pages > Settings >
   Variables and Secrets > Preview, so a preview deploy shows the page but its data endpoint answers "not configured"):
   ```
   cd apps/dash
   npx wrangler pages secret put SUPABASE_URL --project-name ascent-dash               # https://<ref>.supabase.co
   npx wrangler pages secret put SUPABASE_SERVICE_ROLE_KEY --project-name ascent-dash  # Supabase > Settings > API keys
   npx wrangler pages secret put ACCESS_TEAM_DOMAIN --project-name ascent-dash         # <team>.cloudflareaccess.com
   npx wrangler pages secret put ACCESS_AUD --project-name ascent-dash                 # AUD tag(s), comma separated
   npx wrangler pages secret put ALLOWED_EMAILS --project-name ascent-dash             # kevin@..., mike@...
   ```
   Any missing secret makes the data endpoint answer 500 "not configured" and read nothing.
5. **Deploy**: `npm run dash:deploy -- --owner-approved`, open `https://ascent-dash.pages.dev`, sign in through Access.
6. **Check it fails closed**: `curl -i https://ascent-dash.pages.dev/api/overview` must not return data (Access
   redirects it; with Access off it would be a 401 from the Function).

## What the numbers mean

- **A finished game**: a Career row (`run_history`; mode `lobby` is ranked, or unrated when the entry has `unrated`),
  a `practice_games` row, a completed `versus_matches` (1v1) or `versus_group_matches` (group, Versus Duos, Ranked
  Duos; dev-forced test matches skipped), or a tutorial XP settlement (`progression_results` mode `tutorial`).
  A 1v1 is one game; its two players are two hero picks.
- **Accounts active**: distinct accounts with a finished game that day (viewer's time zone).
- **New accounts**: `auth.users` rows created that day, email vs guest. **First game**: accounts whose first finished
  game ever was that day.
- **Heroes**: pick share = the hero's share of hero picks in the mode (and medal); top half = Top 4 of 8, the win of a
  1v1, Top 2 of 4. "Picked when offered" uses lobby `run_telemetry.hero_offer`.
- **Medal**: the division held going into the game (`rank_results.division_before` by seed, else the rank stamped on
  the Career entry). Ranked lobby only.
- **Tribes**: "in run" = `entry.tribes` (lobby) or `final_board.tribes` (practice); "final board" =
  `entry.dominantTribe` (lobby only).
- **Build** = the client's `0.1.0+<sha>` stamp, a new one per merge. Versus and the tutorial carry none.
- Not counted: Gauntlet games (only first clears are stored), Versus test bots, and the Claudebot test accounts.
