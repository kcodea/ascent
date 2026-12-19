# Balance page: Ancient picks by hero (2026-12-01)

Owner, on the dev dashboard's Balance tab (Ancients view): "i need to see the ancient selections per hero as well. this
data is good but i need the deeper analysis".

- **New read, `analytics_ancients`** (`supabase/migrations/2026-12-09-analytics-ancients-by-hero.sql`), separate from
  `analytics.balance` (untouched). Lobby runs from `run_telemetry` that reached the Ancient awakening, on the Balance
  field's own filters (mode, set, placements 1 to 8, test users excluded). Per hero and Ancient: times OFFERED (the three
  ids in `derived.ancientOffer`, recorded since 2026-11-19), times TAKEN when offered, and the runs that PICKED it (read
  from `derived.ancient`, which predates the offer record): runs, players, average place, Top 4. Per hero: the same over
  every run with a pick. The hero is the PAIRING hero (`derived.ancient.heroId`), else the run's hero. Service role only.
  **Not applied yet**: the page says "not available yet" until it is (`supabase db query --linked -f …`).
- **Dashboard**: `/api/ancients` (Pages Function + allow-listed args, same as `balance`), read beside the Balance tab
  (a failure never holds the tab). Under the Ancients table, "Ancient picks by hero": a hero per row, an Ancient per
  column, an All heroes row, read one way at a time by three big buttons (pick rate when offered / avg place when picked /
  vs the hero's own average); every column sorts; cells under 5 offers or picks are dimmed. On the Heroes tab a row opens
  that hero's six Ancients (keyboard: Enter / Space). `apps/dash/src/ancientsByHero.ts`.
- Live data at the time (ranked, Outskirts, last 30 days): 311 runs, 39 heroes, so most hero x Ancient cells are 2 to 7
  offers. The page dims them; read the All heroes row and the big heroes first.
