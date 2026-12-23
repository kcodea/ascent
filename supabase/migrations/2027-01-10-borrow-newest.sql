-- BORROW THE NEWEST GAMES THAT FIT A PLACE (owner 2026-12-22: "Seat that location's own games first, then backfill with
-- the newest games from anywhere else. I'd only borrow boards whose tribes exist at that location."; R-SEASON-04).
--
-- Owner, the same day: at the Season 1 launch opponents are generated at first. Older sets' games are never borrowed: only the
-- season's three places lend to each other.
--
-- WHY: Season 1 has three places with three sets of tribes. A new place has no recorded games, so its table borrows them.
-- The samplers of today draw at random inside one set; this asks for the newest across the sets it is told to look in.
-- WHAT: one new function, `pool_runs_newest_keys(p_set, p_from, p_absent, p_limit, p_patch_prefix)`. `p_from` is
-- the sets it may borrow from (the season's other two places); an empty list answers nothing. `p_absent` is the list of card
-- ids that do not exist at the place (the client derives it from its own card list, so the database needs no catalog). It
-- walks the live, eligible Ranked runs of those sets from the newest back and keeps those that never fielded one of
-- them, on any board. Same columns as `pool_runs_sample_keys`; the boards then come from `pool_runs_boards`, as today.
-- `pool_run_cards` remembers which cards a run fielded, so its boards are read once, not once per player. It fills itself
-- (nothing to backfill) and a run whose boards changed (`pool_runs.updated_at`) is read again.
-- ORDER: any time after 2026-12-31-pool-bench-conductor.sql. Nothing calls it until a Season 1 place is live, and a client
-- without it falls back to an ordinary sample of the same places. Idempotent: safe to run again.
-- ROLLBACK: drop function public.pool_runs_newest_keys(text, text[], text[], int, text); drop table public.pool_run_cards;

begin;

create table if not exists public.pool_run_cards (
  run_id bigint primary key references public.pool_runs(id) on delete cascade,
  cards text[] not null,
  read_at timestamptz not null
);
alter table public.pool_run_cards enable row level security;
revoke all on public.pool_run_cards from public, anon, authenticated;

create or replace function public.pool_runs_newest_keys(
  p_set text,
  p_from text[],
  p_absent text[],
  p_limit int default 40,
  p_patch_prefix text default null
) returns table (run_id bigint, run_key text, author text, user_id uuid, wave_count int, strength numeric, strength_early numeric,
                 strength_late numeric, strength_peak numeric, strength_mid numeric, strength_final numeric, rev text)
language plpgsql volatile security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_limit int := least(greatest(coalesce(p_limit, 40), 0), 100);
  v_found int := 0;
  v_cards text[];
  c record;
begin
  if p_set is null or coalesce(array_length(p_absent, 1), 0) > 3000 then raise exception 'bad_place'; end if;
  if v_limit = 0 then return; end if;
  for c in
    select r.*, k.cards as known, k.read_at
    from public.pool_runs r left join public.pool_run_cards k on k.run_id = r.id
    where r.eligible and r.live and r.pool_id = 'main' and r.set_id = any(coalesce(p_from, '{}')) and r.set_id <> p_set
      and (p_patch_prefix is null or r.patch_prefix = p_patch_prefix)
    order by r.id desc
    limit 1500
  loop
    v_cards := c.known;
    if v_cards is null or c.read_at < c.updated_at then
      select coalesce(array_agg(distinct m ->> 'cardId'), '{}') into v_cards
      from public.boards x cross join lateral jsonb_array_elements(x.snapshot -> 'minions') m
      where coalesce(x.author, 'anon') = c.author and x.hero_id = c.hero_id and x.seed = c.seed
        and jsonb_typeof(x.snapshot -> 'minions') = 'array';
      insert into public.pool_run_cards as k (run_id, cards, read_at) values (c.id, v_cards, now())
      on conflict (run_id) do update set cards = excluded.cards, read_at = excluded.read_at;
    end if;
    continue when v_cards && coalesce(p_absent, '{}');
    run_id := c.id; run_key := c.author || '|' || c.hero_id || '|' || c.seed::text; author := c.author; user_id := c.user_id;
    wave_count := c.wave_count; strength := c.strength; strength_early := c.strength_early; strength_late := c.strength_late;
    strength_peak := c.strength_peak; strength_mid := c.strength_mid; strength_final := c.strength_final;
    rev := public.pool_run__rev(c.author, c.hero_id, c.seed);
    return next;
    v_found := v_found + 1;
    exit when v_found >= v_limit;
  end loop;
end $$;
revoke all on function public.pool_runs_newest_keys(text, text[], text[], int, text) from public, anon;
grant execute on function public.pool_runs_newest_keys(text, text[], text[], int, text) to authenticated, service_role;

commit;
