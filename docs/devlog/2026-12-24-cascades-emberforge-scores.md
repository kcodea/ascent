# Cascades and The Emberforge have their own strength references

Both reached 20 recorded games (Cascades 20 from 5 players, The Emberforge 21 from 4), so `npm run strength -- places` drew
their frozen boards and `rescore` scored the games already played. The Sunken Archive had 16 and is still unscored.

- The two scores files (`supabase/backfill/set7-scores.sql`, `set9-scores.sql`) are applied by an owner AFTER the release that
  carries the references.
- Few players: one player holds up to half of a late round's boards. Draw both again at about 75 games (docs/season-1.md).
