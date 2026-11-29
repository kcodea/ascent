-- THE MMR LADDER for RANKED DUOS (owner 2026-11-28, R-RANK-MMR-01) — the team-ladder half of 2026-12-02-mmr-ladder.sql,
-- in its own file so the Duos test chains (which have no solo profile tables) can load it.
--
-- Same shape as solo: MMR = 250 × division + points, 4 divisions per medal, 24 divisions, Ascendant IV uncapped, no
-- gates, no padding, only floor 0. The table (mirror of DUOS_RANK_RULES in packages/sim/src/rank.ts) is the solo table
-- averaged in pairs, rounded half away from zero. Stored v1 team ranks and results convert like solo:
-- MMR = round(v1 scalar × 10 / 3), gate flags cleared, rules_version 2. Idempotent (only rules_version 1 rows convert).
-- The conversion helpers are defined identically in both files (each file stands alone).

-- ── 0. The conversion helpers (pure; kept so the conversion is auditable and re-runnable) ───────────────────────────
create or replace function public.mmr_v1_to_v2(p_division int, p_points int)
returns int language sql immutable set search_path = pg_catalog, pg_temp as $$
  select round(((100 * coalesce(p_division, 0) + coalesce(p_points, 0)) * 10)::numeric / 3)::int
$$;

create or replace function public.mmr_division_of(p_mmr int)
returns int language sql immutable set search_path = pg_catalog, pg_temp as $$
  select least(23, greatest(0, p_mmr) / 250)
$$;

create or replace function public.mmr_points_of(p_mmr int)
returns int language sql immutable set search_path = pg_catalog, pg_temp as $$
  select greatest(0, p_mmr) - 250 * least(23, greatest(0, p_mmr) / 250)
$$;

create or replace function public.mmr_v1_delta(p_delta int)
returns int language sql immutable set search_path = pg_catalog, pg_temp as $$
  select (sign(coalesce(p_delta, 0)) * round((abs(coalesce(p_delta, 0)) * 10)::numeric / 3))::int
$$;

begin;

-- ── 1. Ranked Duos: the team ladder (its CHECKs were unnamed — drop them by definition, re-add named) ─────────────
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.duos_team_ranks'::regclass and contype = 'c'
             and (pg_get_constraintdef(oid) like '%division%' or pg_get_constraintdef(oid) like '%points%')
  loop
    execute format('alter table public.duos_team_ranks drop constraint %I', c.conname);
  end loop;
end;
$$;

update public.duos_team_ranks k set
  division = public.mmr_division_of(public.mmr_v1_to_v2(k.division, k.points)),
  points = public.mmr_points_of(public.mmr_v1_to_v2(k.division, k.points)),
  highest_division = public.mmr_division_of(public.mmr_v1_to_v2(k.highest_division, k.highest_points)),
  highest_points = public.mmr_points_of(public.mmr_v1_to_v2(k.highest_division, k.highest_points)),
  demotion_ready = false,
  rules_version = 2,
  revision = k.revision + 1
where k.season = 3 and k.rules_version = 1;

alter table public.duos_team_ranks alter column rules_version set default 2;
alter table public.duos_team_ranks add constraint duos_team_ranks_division_range check (division between 0 and 23);
alter table public.duos_team_ranks add constraint duos_team_ranks_points_range check (points >= 0 and (division = 23 or points <= 249));
alter table public.duos_team_ranks add constraint duos_team_ranks_demotion_ready_where check (not demotion_ready or (points = 0 and division > 0));

update public.duos_rank_results r set
  division_before = public.mmr_division_of(public.mmr_v1_to_v2(r.division_before, r.points_before)),
  points_before = public.mmr_points_of(public.mmr_v1_to_v2(r.division_before, r.points_before)),
  division_after = public.mmr_division_of(public.mmr_v1_to_v2(r.division_after, r.points_after)),
  points_after = public.mmr_points_of(public.mmr_v1_to_v2(r.division_after, r.points_after)),
  highest_division_after = public.mmr_division_of(public.mmr_v1_to_v2(r.highest_division_after, r.highest_points_after)),
  highest_points_after = public.mmr_points_of(public.mmr_v1_to_v2(r.highest_division_after, r.highest_points_after)),
  base_delta = public.mmr_v1_delta(r.base_delta),
  applied_delta = public.mmr_v1_to_v2(r.division_after, r.points_after) - public.mmr_v1_to_v2(r.division_before, r.points_before),
  capped_points = abs(public.mmr_v1_delta(r.capped_points)),
  demotion_ready_before = false, demotion_ready_after = false,
  was_promotion_game = false, promotion_kind = null, required_finish = null, promotion_unlocked = false,
  was_demotion_game = false, demotion_unlocked = false,
  promoted = public.mmr_division_of(public.mmr_v1_to_v2(r.division_after, r.points_after)) > public.mmr_division_of(public.mmr_v1_to_v2(r.division_before, r.points_before)),
  demoted = public.mmr_division_of(public.mmr_v1_to_v2(r.division_after, r.points_after)) < public.mmr_division_of(public.mmr_v1_to_v2(r.division_before, r.points_before)),
  rules_version = 2
where r.rules_version = 1;

commit;

-- ── 2. settle_duos_rank on the MMR ladder (mirror of DUOS_RANK_RULES: the solo table averaged in pairs) ─────────────
create or replace function public.settle_duos_rank(p_team uuid, p_match uuid, p_placement int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c_season          constant int := 3;      -- the live season (settle_rank's c_season); resets with it
  c_rules           constant int := 2;
  c_cap             constant int := 250;
  c_top             constant int := 23;
  c_per_medal       constant int := 4;
  -- [medal][placement]: Bronze … Ascendant × 1st … 4th
  c_awards          constant int[] := array[
    [85, 28, -17, -51],
    [77, 25, -20, -60],
    [68, 22, -22, -68],
    [60, 20, -25, -77],
    [51, 17, -28, -85],
    [43, 14, -31, -94]];
  rk   public.duos_team_ranks%rowtype;
  prev public.duos_rank_results%rowtype;
  v_base int; v_mmr int;
  d0 int; p0 int; d1 int; p1 int; hd int; hp int;
  v_applied int; v_capped int;
begin
  if p_placement is null or p_placement < 1 or p_placement > 4 then raise exception 'bad_placement'; end if;
  insert into public.duos_team_ranks (team_id) values (p_team) on conflict (team_id) do nothing;
  select * into rk from public.duos_team_ranks where team_id = p_team for update;
  select * into prev from public.duos_rank_results where team_id = p_team and match_id = p_match;
  if found then return jsonb_build_object('status', 'deduped', 'result', public.duos_rank_result_json(prev)); end if;

  if rk.season is distinct from c_season then
    d0 := 0; p0 := 0; hd := 0; hp := 0;
  else
    d0 := rk.division; p0 := rk.points; hd := rk.highest_division; hp := rk.highest_points;
  end if;
  v_base := c_awards[least(d0 / c_per_medal, 5) + 1][p_placement];
  v_mmr := greatest(0, c_cap * d0 + p0 + v_base);
  d1 := least(c_top, v_mmr / c_cap);
  p1 := v_mmr - c_cap * d1;

  v_applied := (c_cap * d1 + p1) - (c_cap * d0 + p0);
  v_capped := greatest(0, abs(v_base) - abs(v_applied));
  if d1 > hd or (d1 = hd and p1 > hp) then hd := d1; hp := p1; end if;

  update public.duos_team_ranks set season = c_season, rules_version = c_rules, division = d1, points = p1,
    demotion_ready = false, highest_division = hd, highest_points = hp, revision = rk.revision + 1, updated_at = now()
    where team_id = p_team;
  insert into public.duos_rank_results (
    team_id, match_id, season, rules_version, placement, revision_before, revision_after,
    division_before, points_before, demotion_ready_before, division_after, points_after, demotion_ready_after,
    highest_division_after, highest_points_after, base_delta, applied_delta, capped_points,
    was_promotion_game, promotion_kind, required_finish, promotion_unlocked, promoted,
    was_demotion_game, demotion_unlocked, demoted
  ) values (
    p_team, p_match, c_season, c_rules, p_placement, rk.revision, rk.revision + 1,
    d0, p0, false, d1, p1, false, hd, hp, v_base, v_applied, v_capped,
    false, null, null, false, d1 > d0,
    false, false, d1 < d0
  ) returning * into prev;
  return jsonb_build_object('status', 'ok', 'result', public.duos_rank_result_json(prev));
end;
$$;

revoke all on function public.settle_duos_rank(uuid, uuid, int) from public, anon, authenticated;
grant execute on function public.settle_duos_rank(uuid, uuid, int) to service_role;

-- ── 3. The live directory's team rating (250 × division + points) ───────────────────────────────────────────────────
create or replace function public.live_dir_meta(p_key text, p_users uuid[], p_teams uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_key is null or not exists (select 1 from public.versus_cf_writer_keys
      where key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex')) then
    raise exception 'not_authorized';
  end if;
  if coalesce(array_length(p_users, 1), 0) > 50 or coalesce(array_length(p_teams, 1), 0) > 50 then raise exception 'too_many'; end if;
  return jsonb_build_object(
    'users', coalesce((select jsonb_object_agg(p.user_id::text, jsonb_build_object(
        'division', coalesce(p.rank_division, 0), 'points', coalesce(p.rank_points, 0), 'rating', coalesce(p.rating, 0)))
      from public.profiles p where p.user_id = any(coalesce(p_users, '{}'::uuid[]))), '{}'::jsonb),
    'teams', coalesce((select jsonb_object_agg(t.id::text, jsonb_build_object(
        'name', t.name, 'division', coalesce(k.division, 0), 'points', coalesce(k.points, 0),
        'rating', 250 * coalesce(k.division, 0) + coalesce(k.points, 0)))
      from public.duos_teams t left join public.duos_team_ranks k on k.team_id = t.id and k.season = 3
      where t.id = any(coalesce(p_teams, '{}'::uuid[]))), '{}'::jsonb)
  );
end;
$$;

