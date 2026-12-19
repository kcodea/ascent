-- AETHER CUP: NO EMPTY PRIZE BAND (owner ruling 2026-12-05, R-CUP-BANDS-CASCADE-01).
-- A band's cutoff rank was ceil(players x percent / 100), at least 1, each band on its own. In a small field two bands
-- could share a cutoff, so the narrower one swallowed the wider one: with 7 players Top 1% and Top 10% both cut at rank 1,
-- Top 10% held nobody and rank 2 fell to Top 25%. Now each band reaches at least one rank past the band above it:
--   cutoff(i) = max(ceil(players x pct(i) / 100), cutoff(i - 1) + 1), cutoff(0) floored at 1.
-- Big fields are unchanged (the percent cutoffs already climb). Mirrors bandCutoffs in packages/progression/src/aetherCup.ts;
-- aetherCup.db.test.ts checks the two agree. Additive: two functions replaced, one added, no data touched.

-- ── The cutoff of every band, narrowest first ──────────────────────────────────────────────────────────────
create or replace function public.aether_cup_band_cutoffs(p_players int, p_cfg jsonb)
returns int[]
language plpgsql
immutable
set search_path = public
as $$
declare
  b jsonb;
  prev int := 0;
  c int;
  out int[] := '{}';
begin
  for b in select x from jsonb_array_elements(coalesce(p_cfg->'bands', '[]'::jsonb)) as x loop
    c := greatest(prev + 1, ceil((greatest(coalesce(p_players, 0), 0) * (b->>'topPercent')::numeric) / 100)::int);
    out := out || c;
    prev := c;
  end loop;
  return out;
end;
$$;

-- ── The band a rank lands in: the first band whose cascaded cutoff reaches it ──────────────────────────────
create or replace function public.aether_cup_band_of(p_rank int, p_players int, p_cfg jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  b jsonb;
  i int;
  cut int[];
begin
  if p_rank is null or p_rank < 1 or p_players is null or p_players < 1 then return null; end if;
  cut := public.aether_cup_band_cutoffs(p_players, p_cfg);
  for b, i in select x, o::int from jsonb_array_elements(coalesce(p_cfg->'bands', '[]'::jsonb)) with ordinality as t(x, o) loop
    if p_rank <= cut[i] then return b; end if;
  end loop;
  return null;
end;
$$;

-- ── The standings read: the same function, its band cutoffs now the cascaded ones ─────────────────────────
create or replace function public.aether_cup_standings(p_week date default null, p_limit int default 100)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  cfg     jsonb;
  cur     record;
  v_week  date;
  wk      public.aether_cup_weeks%rowtype;
  n       int;
  v_me    uuid := auth.uid();
  v_lim   int := least(200, greatest(1, coalesce(p_limit, 100)));
  v_rows  jsonb;
  v_bands jsonb;
  v_mine  jsonb := null;
  v_last  jsonb := null;
  e       public.aether_cup_entries%rowtype;
  v_rank  int;
  v_wk    jsonb;
begin
  begin
    perform public.aether_cup_settle_due();
  exception when others then
    raise warning 'aether_cup_settle_due from a read failed: %', sqlerrm;
  end;

  select c.config into cfg from public.aether_cup_config c where c.id = 1;
  select * into cur from public.aether_cup_week_at(now(), cfg);
  v_week := coalesce(p_week, cur.week_id);
  select * into wk from public.aether_cup_weeks where week_id = v_week;
  -- A paid week shows the config it was paid with; a running one, today's.
  if wk.config is not null then cfg := wk.config; end if;

  if v_week = cur.week_id then
    v_wk := jsonb_build_object('weekId', cur.week_id, 'startsAt', cur.starts_at, 'endsAt', coalesce(wk.ends_at, cur.ends_at),
      'nextStartsAt', cur.next_starts_at, 'live', cur.live and coalesce(wk.ends_at, cur.ends_at) > now());
  else
    select jsonb_build_object('weekId', x.week_id, 'startsAt', x.starts_at, 'endsAt', coalesce(wk.ends_at, x.ends_at),
      'nextStartsAt', x.next_starts_at, 'live', false) into v_wk
      from public.aether_cup_week_at((v_week::timestamp + make_interval(hours => coalesce((cfg->>'startHour')::int, 10))) at time zone coalesce(cfg->>'zone', 'UTC'), cfg) x;
  end if;

  select count(*) into n from public.aether_cup_entries where week_id = v_week;

  select coalesce(jsonb_agg(jsonb_build_object('id', b->>'id', 'topPercent', (b->>'topPercent')::numeric, 'aether', (b->>'aether')::int,
           'cutoff', (public.aether_cup_band_cutoffs(greatest(n, 1), cfg))[o]) order by o), '[]'::jsonb)
    into v_bands from jsonb_array_elements(coalesce(cfg->'bands', '[]'::jsonb)) with ordinality as t(b, o);

  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', x.rk, 'userId', x.user_id, 'points', x.points, 'games', x.games,
           'author', to_jsonb(p)->>'author', 'discriminator', to_jsonb(p)->>'discriminator', 'avatar', to_jsonb(p)->>'avatar',
           'favoriteHero', to_jsonb(p)->>'favorite_hero', 'titleId', to_jsonb(p)->>'equipped_title_id',
           'bandId', public.aether_cup_band_of(x.rk, n, cfg)->>'id') order by x.rk, x.first_at, x.user_id), '[]'::jsonb)
    into v_rows
    from (select en.*, rank() over (order by en.points desc)::int as rk from public.aether_cup_entries en where en.week_id = v_week
            order by en.points desc, en.first_at, en.user_id limit v_lim) x
    left join public.profiles p on p.user_id = x.user_id;

  if v_me is not null then
    select * into e from public.aether_cup_entries where week_id = v_week and user_id = v_me;
    if found then
      select 1 + count(*) into v_rank from public.aether_cup_entries where week_id = v_week and points > e.points;
      v_mine := jsonb_build_object('rank', v_rank, 'points', e.points, 'games', e.games, 'bandId', public.aether_cup_band_of(v_rank, n, cfg)->>'id');
    end if;
    select jsonb_build_object('weekId', po.week_id, 'rank', po.rank, 'points', po.points, 'players', po.players, 'bandId', po.band_id, 'aether', po.aether)
      into v_last from public.aether_cup_payouts po where po.user_id = v_me order by po.week_id desc limit 1;
  end if;

  return jsonb_build_object('week', v_wk, 'settled', wk.settled_at is not null, 'players', n, 'bands', v_bands,
    'rows', v_rows, 'me', v_mine, 'lastWeek', v_last);
end;
$$;
