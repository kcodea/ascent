# Dev dashboard round three: live players by name, Players, Fun stats, share cards

**Owner ask 2026-11-28:** "improve our analytics page. Let me see the player names of players live and in game, show
playtime by players etc and average game length by players ... Improve the overall interface to be much cleaner and fun
to navigate. Give me fun insights that are shareable ... ales cast, minions consumed, biggest minion by stats etc"

## What shipped (apps/dash + one migration, not applied, not deployed)

- **Nav:** one row, Overview | Live | Players | Fun stats | Balance | Health | Moderation, each with the game's gold menu
  icon (synced from `apps/web/public/menu`). Retention and the ladder moved under Players (tabs); Live took the old
  "Live & social". Old `sec=social` / `sec=progression` links still land.
- **Live:** who is on right now by handle (`LEMON #9459` style), in a game (mode, round, step, place, hero, Health, tier
  from `player_presence.game`) or online (which screen), and who is watching. Polls every 60 s while visible.
- **Players:** a sortable, searchable table (games, play time, average game, best place, rank, first game, last seen)
  with a mode filter done on the page; click any name for the player panel (minutes over time, modes, heroes, tribes,
  their own share cards, records, recent games).
- **Fun stats:** Highlights strip (also on top of the Overview), biggest minions, peak minion, most time played,
  longest games, most rounds, top MVP damage, then every counter by group with its top 3 and best game.
- **Share cards:** Save image (1200 x 630 PNG drawn on a canvas client side, no library, no new host) and Copy.

## Findings worth keeping

- **The fun counters already existed server-side.** `progression_results.facts.metrics` holds the achievement observer's
  run counters (`alesCast`, `rubyPlays`, `consumes`, `shouts`, ...) for every settled Ranked / Practice / Versus game
  since 2026-09-28. So nearly every stat is live now with no new tracking. Unrated lobbies settle no progression.
- **Only one new fact:** the peak minion (biggest on the board at any point of the Shop), kept in `AchTally.peak` by
  the observer and stamped on the Career entry as `entry.peak`. Observer-only; no reducer or combat code changed.
- **Play time:** the active clock exists for lobby (`entry.activeMs`) and Practice (`tp_active_ms`) only. Versus,
  Ranked Duos and the tutorial have none and are shown as "no clock", never estimated. Clocks over 4 h are dropped.
- **Perf on the Free plan:** the first fun read unpivoted game x counter rows and spilled ~1 GB temp at 15k games. The
  shipped version aggregates one row per account (a column per counter) and unpivots after: 0 temp at 50k games. Hot
  per-row helpers (`safe_int`, `safe_ms`, `obj`) have no SET clause so they inline (every name in them is
  pg_catalog-qualified); with SET they were real function calls and cost seconds.

## Owner steps (not done here)

1. Apply `supabase/migrations/2026-12-01-analytics-players-fun.sql` (after the three earlier analytics files).
2. `npm run dash:deploy -- --owner-approved`.
3. The peak minion fills in as players finish games on a build that includes this PR.
