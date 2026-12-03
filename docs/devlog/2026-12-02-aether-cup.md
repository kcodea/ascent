# The Aether Cup: weekly points, standings, automatic payout (2026-12-02)

Owner decisions 2026-12-02 (Parts 3 and 4 of the Unranked / Aether Cup project). Rules R-CUP-01 to R-CUP-06.

## Server (`supabase/migrations/2026-12-12-aether-cup.sql`, `...-aether-cup-cron.sql`)

- **One config row** (`aether_cup_config`): points tables, the clock (zone, start day, start hour) and the prize bands
  with PLACEHOLDER amounts (1000 / 500 / 250 / 150 / 50). Mirrored by `packages/progression/src/aetherCup.ts`
  (`DEFAULT_AETHER_CUP`); `aetherCup.db.test.ts` pins the two together in PGlite.
- **Entry point** `aether_cup_record(user, queue, format, game id, placement, at?)`, service role only. Ranked Solo and
  Ranked Duos reach it through AFTER INSERT triggers on `rank_results` / `duos_rank_results`, so no existing settle
  function was touched (no collision with the parallel Unranked branch). A trigger catches any Cup error as a warning:
  the Cup can never fail a rated settlement. If Unranked writes `rank_results` rows with a `queue` column, the trigger
  files them as Unranked. Unranked lobby games (which never reach `rank_results`) enter through an AFTER INSERT trigger
  on `run_history`: a row with `queue = 'unranked'` and `mode = 'lobby'` records its placement, keyed on the row's
  `upload_key` so a retried upload never scores twice (added at merge time, after the Unranked queue landed).
- **The clock**: Tuesday 10:00 to Monday 23:59 **America/New_York** (the pack shop's refresh zone, the only game clock
  zone in the codebase). The settle time decides the week; the gap after Monday's close counts for no week.
- **Payout**: `aether_cup_settle(week)` locks the week row, ranks with `rank()` (ties tie up), writes one payout row per
  player and credits through `aether_apply(user, amount, 'aether_cup', 'cup:<week>')` under the per-user progression
  lock, then bumps `progression_revision` so clients adopt the balance. `aether_cup_settle_due()` pays every closed,
  unpaid week; pg_cron calls it hourly at :05 and every `aether_cup_standings` read calls it as a fallback. Three
  independent guards stop a double pay: the week row's `settled_at`, the payout PK, the ledger's unique key.
- **Deadlock care**: the record path takes its week-row share lock with `skip locked`, so a ranked settlement holding a
  profile lock never waits on a payout that updates profiles (a locked week reads as `closed`).
- **The ledger reason** `aether_cup` is added ADDITIVELY (reads the live constraint's list and appends), so it keeps
  whatever reasons other migrations added. A later migration that rewrites the constraint with a fixed list must keep it.

## Client

- `packages/ui/src/aetherCup/`: `cupRemote.ts` (one RPC, shared social cache key, a DEV-only sample week behind
  `localStorage['ascent.cupSample'] = '1'`), `CupPanel.tsx` (the Ranked tab line), `CupStandings.tsx` (the Leaderboard
  section), `cupNav.ts` (a one-shot "open the Leaderboard on the Cup" request).
- The Leaderboard's tabs are now Ranked | Aether Cup; Ranked's Solo | Duos moved to a segmented control beside the count.
- Owner review of the first build (5.5/10: "Clean up the text, there is a ton of fluff ... Make the breakpoints brackets on
  the side instead of broken into chunks"): the prize cards, band divider rows, scoring chips, last-week line, explainer
  sentences and per-row sub-labels are gone. The standings are one list; each band group is a two-column grid row
  `[gutter | rows]`, so its bracket spans exactly its rows by construction, and the band tag is `position: sticky` so a
  long band keeps its label in view while scrolling. The scoring rule sits behind one info mark on the game's `.gtip`
  hover tip. The Ranked-tab strip is four things: name, time left, rank + band + prize, Standings.
- Owner round 3 (the strip "looks really bad, make it a bit cleaner/more minimal"; the list "looks ugly being indented
  like that. give the rows the same style we have for recent games"): the strip is one borderless line (gem, name, rank +
  band + prize, time left, a Standings text link). The rows reuse gameView.tsx's history row classes (`.phk-row.rgp-item`,
  `.phk-rowart.rgp-itemart`, gamesPages.css) with the player's `profiles.favorite_hero` (their most-played hero) as the
  fade art, at full width; the bracket is an absolutely placed child of each band group just outside the rows' left edge,
  and the band's label + prize ride its first row.
- Owner round 4 ("it should show the player's portrait they selected, not a hero, and make the player names larger with
  their title shown too"): the fade art is the player's chosen portrait (`profiles.avatar` through `avatarSrc`; yours
  always, from your live pick; others through "Show opponent cosmetics", like every other screen; no portrait = no art,
  never a stand-in hero). The name is larger and the equipped title (`TitleBadge`) sits under it; the hero line is gone.
  The standings read already returned `avatar` and `titleId`; the DEV sample now fills both.
- Round 5 ("6/10, continue iterating until it is AAA quality"; a self-critique loop of 3 shoot / rate / fix passes):
  - compact rows (58u, 64u on the podium) on a light plate with a hairline, no full borders; the hierarchy is type:
    Points is the hero number (26u gold), Games small and muted;
  - a crisp 40u circular portrait beside the name; the portrait art is masked into a fixed zone between the name and
    the numbers, at 30% (never under text);
  - places 1 to 3 wear gold / silver / bronze numerals, a metal edge and a warm wash (ties share them);
  - no per-row prize chip: the band bracket now sits in the page MARGIN (the Cup page's scroll box reaches 150u further
    left and pads back) with the band name + prize `position: sticky` inside it, so the label stays in view mid-band;
    on a phone the bracket takes a slim lane inside the list instead;
  - your row breathes (opacity of a static inset shadow, kwglow) and, while it is off screen, a bar pinned to the foot
    of the view shows your standing; pressing it smooth-scrolls to your row (one IntersectionObserver, no layout reads);
  - the banner gains a live 1 s countdown (only that span re-renders) and a thin week-progress bar (transform scaleX);
  - entrances: rows rise in 180 ms with a 10 to 16 ms stagger on the first dozen.
  - Bug found on the way: the title badge reused the banner's `.cupb-title` class (a flex column), which stacked a
    themed title's star / seal above its text. The row badge is `.cupb-rowtitle` now.
- Motion: one-shot entrances; the crystal's float and the plate's light sweep are transform / opacity loops (the test
  pins every looped keyframe to those two properties).

## Open for the owner

Eastern vs UTC; prizes are placeholders; a Duos 4th scores 1 point (literal rule); settle time decides the week; the
panel also shows on Ranked Duos; an abandoned ranked game (settled 8th) qualifies you for the bottom band; no pop-up
for a payout yet (last week's result is in the RPC answer, `lastWeek`, but not shown after the trim).
