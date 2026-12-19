-- ── ANALYTICS: COSMETICS (owner ask 2026-12-06) ─────────────────────────────────────────────────────────────────
-- "Add a cosmetics section to the dev site so we can track pack opens, what cosmetics are most and least owned and
-- equipped." One read for the dash's Cosmetics tab (apps/dash, `/api/cosmetics` -> public.analytics_cosmetics).
--
--   packs     IN THE RANGE: packs opened (opened_at), packs made (created_at) split bought vs free, Aether spent on them,
--             the cards they gave by rarity (and how many were duplicates), per bucket, per pack look, per source.
--   items     NOW (not ranged): every active catalog item in an enabled category with its owners and how many players
--             have it equipped. Titles are equipped through profiles.equipped_title_id, every other slot through
--             cosmetic_loadouts. The page ranks most / least owned and equipped from this list.
--   players   NOW: accounts that own any cosmetic, and accounts with anything equipped.
--
-- Test and guest accounts are left out everywhere (analytics.excluded_users(), like every other analytics read).
-- Read-only, additive: one private function, one service-role entry point. Nothing is dropped or rewritten.

create or replace function analytics.cosmetics(p_from date, p_to date, p_tz text)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare
  r     record;
  v_out jsonb;
begin
  select * into r from analytics.range_of(p_from, p_to, p_tz);
  with
  ex as (select user_id from analytics.excluded_users()),
  made as (
    select p.* from public.packs p
    where p.created_at >= r.from_ts and p.created_at < r.to_ts and p.user_id not in (select user_id from ex)
  ),
  opened as (
    select p.* from public.packs p
    where p.state = 'opened' and p.opened_at >= r.from_ts and p.opened_at < r.to_ts and p.user_id not in (select user_id from ex)
  ),
  cards as (
    select e.x ->> 'rarity' as rarity, jsonb_typeof(e.x -> 'duplicate') = 'object' as dup
    from opened o cross join lateral jsonb_array_elements(coalesce(o.cards, '[]'::jsonb)) as e(x)
  ),
  owned as (
    select o.cosmetic_id, count(*) as n from public.player_cosmetics o
    where o.user_id not in (select user_id from ex) group by 1
  ),
  worn as (
    select w.cosmetic_id, count(distinct w.user_id) as n from (
      select l.user_id, l.cosmetic_id from public.cosmetic_loadouts l where l.user_id not in (select user_id from ex)
      union all
      select p.user_id, p.equipped_title_id from public.profiles p
      where p.equipped_title_id is not null and p.user_id not in (select user_id from ex)
    ) w group by 1
  ),
  items as (
    select c.cosmetic_id as id, c.category, c.rarity, coalesce(o.n, 0) as owners, coalesce(w.n, 0) as equipped
    from public.cosmetic_catalog c
    join public.cosmetic_categories k on k.category = c.category
    left join owned o on o.cosmetic_id = c.cosmetic_id
    left join worn w on w.cosmetic_id = c.cosmetic_id
    where c.active and not coalesce(c.admin_off, false) and k.enabled and not coalesce(k.admin_off, false)
  )
  select jsonb_build_object(
    'bucket', r.bucket,
    'packs', jsonb_build_object(
      'opened', (select count(*) from opened),
      'openers', (select count(distinct user_id) from opened),
      'made', (select count(*) from made),
      'bought', (select count(*) from made where price_paid > 0),
      'spent', (select coalesce(sum(price_paid), 0) from made),
      'sealedNow', (select count(*) from public.packs p where p.state = 'sealed' and p.user_id not in (select user_id from ex)),
      'cards', (select count(*) from cards),
      'duplicates', (select count(*) from cards where dup),
      'series', coalesce((select jsonb_agg(jsonb_build_object('t', to_char(s.b, 'YYYY-MM-DD"T"HH24:MI'),
          'opened', coalesce(x.n, 0), 'bought', coalesce(y.n, 0)) order by s.b)
        from analytics.buckets(r.first_day, r.last_day, r.today, r.tz, r.bucket) s
        left join (select date_trunc(r.bucket, o.opened_at at time zone r.tz) as b, count(*) as n from opened o group by 1) x on x.b = s.b
        left join (select date_trunc(r.bucket, m.created_at at time zone r.tz) as b, count(*) as n from made m where m.price_paid > 0 group by 1) y on y.b = s.b),
        '[]'::jsonb),
      'byLook', coalesce((select jsonb_agg(jsonb_build_object('kind', l.look_kind, 'id', l.look_id, 'opened', l.opened, 'bought', l.bought, 'spent', l.spent)
          order by l.opened desc, l.bought desc, l.look_id)
        from (
          select k.look_kind, k.look_id,
            (select count(*) from opened o where o.look_kind = k.look_kind and o.look_id = k.look_id) as opened,
            (select count(*) from made m where m.look_kind = k.look_kind and m.look_id = k.look_id and m.price_paid > 0) as bought,
            (select coalesce(sum(m.price_paid), 0) from made m where m.look_kind = k.look_kind and m.look_id = k.look_id) as spent
          from (select look_kind, look_id from opened union select look_kind, look_id from made) k
        ) l), '[]'::jsonb),
      'bySource', coalesce((select jsonb_agg(jsonb_build_object('source', s.source, 'made', s.n) order by s.n desc, s.source)
        from (select split_part(m.source, ':', 1) as source, count(*) as n from made m group by 1) s), '[]'::jsonb),
      'byRarity', coalesce((select jsonb_agg(jsonb_build_object('rarity', c.rarity, 'cards', c.n, 'duplicates', c.d) order by c.n desc, c.rarity)
        from (select rarity, count(*) as n, count(*) filter (where dup) as d from cards group by 1) c), '[]'::jsonb)),
    'players', jsonb_build_object(
      'owners', (select count(distinct o.user_id) from public.player_cosmetics o where o.user_id not in (select user_id from ex)),
      'equippers', (select count(distinct w.user_id) from (
          select l.user_id from public.cosmetic_loadouts l
          union select p.user_id from public.profiles p where p.equipped_title_id is not null) w
        where w.user_id not in (select user_id from ex))),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'category', i.category, 'rarity', i.rarity,
        'owners', i.owners, 'equipped', i.equipped) order by i.owners desc, i.equipped desc, i.id) from items i), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $$;
alter function analytics.cosmetics(date, date, text) set work_mem = '16MB';
revoke all on function analytics.cosmetics(date, date, text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on function analytics.cosmetics(date, date, text) from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on function analytics.cosmetics(date, date, text) from authenticated'; end if;
end $$;

-- The entry point the dash's Pages Function calls (service role only).
create or replace function public.analytics_cosmetics(p_from date default null, p_to date default null, p_tz text default 'UTC')
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$ select analytics.cosmetics(p_from, p_to, p_tz) $$;
revoke all on function public.analytics_cosmetics(date, date, text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on function public.analytics_cosmetics(date, date, text) from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on function public.analytics_cosmetics(date, date, text) from authenticated'; end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then execute 'grant execute on function public.analytics_cosmetics(date, date, text) to service_role'; end if;
end $$;
