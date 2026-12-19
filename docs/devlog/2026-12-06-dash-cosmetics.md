# Dev dash: Cosmetics tab

**2026-12-06.** Owner ask: "Add a cosmetics section to the dev site so we can track pack opens, what cosmetics are most
and least owned and equipped".

- New tab **Cosmetics** (`apps/dash`, between Balance and Health), one read `/api/cosmetics` ->
  `public.analytics_cosmetics` (`supabase/migrations/2026-12-27-analytics-cosmetics.sql`, additive and read-only).
- Packs follow the range: opened, bought, Aether spent, per pack look, per source, cards by rarity and duplicate share.
- Ownership and equips are a snapshot of now: most / least owned and equipped, with a category filter and a per-category
  table. Titles count as equipped through `profiles.equipped_title_id`.
- Judgement calls (flag to owner): Least owned skips `secret` rarity; Least equipped only lists owned items, ranked by
  wear rate; ownership is not ranged.
- At ship time only ~10 real (non-test) accounts own cosmetics, so the rankings are thin until more players open packs.
