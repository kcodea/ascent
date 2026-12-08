-- ANALYTICS, the player panel: packs (owner 2026-12-07): "add to player stats on the ascent dev dash how many packs they have
-- ripped in that period, and average aether spent on packs".
--
-- Adds one key to the player read, `packs`, over the selected range:
--   opened  packs this player opened (opened_at in the range)
--   made    packs they received in the range (created_at), bought or free
--   bought  of those, how many they paid Aether for (price_paid > 0)
--   spent   total Aether paid for packs received in the range
-- The dash shows the average as spent / bought (Aether per bought pack).
--
-- analytics.player is NOT re-created: public.analytics_player merges this key onto its result, so the long player body is
-- untouched. Additive and idempotent. Test and guest accounts already return { found: false } from analytics.player.
--   Apply: npm run db:apply -- supabase/migrations/2026-12-29-analytics-player-packs.sql --yes
--   Roll back: re-run the public.analytics_player definition in supabase/migrations/2026-12-01-analytics-players-fun.sql.

create or replace function analytics.player_packs(p_user uuid, p_from date, p_to date, p_tz text)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare
  r record;
begin
  select * into r from analytics.range_of(p_from, p_to, p_tz);
  return jsonb_build_object(
    'opened', (select count(*) from public.packs p
      where p.user_id = p_user and p.state = 'opened' and p.opened_at >= r.from_ts and p.opened_at < r.to_ts),
    'made', (select count(*) from public.packs p where p.user_id = p_user and p.created_at >= r.from_ts and p.created_at < r.to_ts),
    'bought', (select count(*) from public.packs p
      where p.user_id = p_user and p.price_paid > 0 and p.created_at >= r.from_ts and p.created_at < r.to_ts),
    'spent', (select coalesce(sum(p.price_paid), 0) from public.packs p
      where p.user_id = p_user and p.created_at >= r.from_ts and p.created_at < r.to_ts));
end $$;
revoke all on function analytics.player_packs(uuid, date, date, text) from public;

create or replace function public.analytics_player(p_user uuid, p_from date default null, p_to date default null, p_tz text default 'UTC')
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select case when (x.v ->> 'found')::boolean
    then x.v || jsonb_build_object('packs', analytics.player_packs(p_user, p_from, p_to, p_tz))
    else x.v end
  from (select analytics.player(p_user, p_from, p_to, p_tz) as v) x
$$;

do $$
begin
  execute 'revoke all on function public.analytics_player(uuid, date, date, text) from public';
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on function public.analytics_player(uuid, date, date, text) from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on function public.analytics_player(uuid, date, date, text) from authenticated'; end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then execute 'grant execute on function public.analytics_player(uuid, date, date, text) to service_role'; end if;
end $$;
