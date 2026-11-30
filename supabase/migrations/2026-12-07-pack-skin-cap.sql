-- THE PACK ROLL, VERSION 4: MINION SKINS ARE AT MOST `skinCapPercent` (45) OF A RARITY (owner 2026-11-30: "minion
-- skins take up a vast majority of the total cosmetic pool right? wont that also be an issue", then "Yes, build it";
-- R-PROG-PACK-21). Mirror of `drawCard` / `rollPack` in packages/progression/src/packRoll.ts.
--
-- Version 3 picked evenly from every item of the rolled rarity, and 594 of the 886 pack items are minion skins: 74% of
-- every card. Now, when minion skins are more than the cap of a rarity's items, `p_u2` makes the card a skin that
-- percent of the time and `p_u3` picks evenly inside the group; otherwise the pick is version 3's. The cap covers every
-- card drawn from the whole pool; a Category or style pack's card 5 draws its own pool with no cap.
--
-- THE NUMBER IS CONFIG: `pack_config.economy.skinCapPercent`, read live. Retune it with
--   update public.pack_config set economy = economy || '{"skinCapPercent": 40}'::jsonb where id = 1;
-- (0 to 100; 100 = no cap). `progression_pack_draw` gains `p_skin_cap` and its old signature is dropped;
-- `progression_pack_roll` is 2026-12-01-packs.sql's body plus the cap; `open_pack` only stores roll version 4.
--
-- IDEMPOTENT (an already set cap is kept). Run AFTER 2026-12-01-packs.sql; it INCLUDES 2026-12-06-pack-roll-per-item.sql,
-- so that file may be skipped, and must not be run after this one. Packs already opened keep their cards.

update public.pack_config set economy = '{"skinCapPercent": 45}'::jsonb || economy where id = 1;

create or replace function public.progression_pack_draw(
  p_ids text[], p_rars text[], p_cats text[], p_u1 double precision, p_u2 double precision, p_u3 double precision,
  p_odds int[], p_floor int, p_skin_cap int
)
returns text
language plpgsql
immutable
security definer
set search_path = public
as $$
declare
  -- mirror of COSMETIC_RARITIES in packages/progression/src/cosmetics.ts (ARRAY ORDER)
  c_rarities constant text[] := array['common', 'rare', 'epic', 'legendary', 'ancient'];
  v_total  int := 0;
  v_x      double precision;
  v_hi     int := 0;
  v_rolled int := p_floor;
  v_i      int;
  v_r      int;
  v_items  text[];
  v_skins  text[];
begin
  for v_i in p_floor..5 loop v_total := v_total + p_odds[v_i]; end loop;
  v_x := p_u1 * v_total;
  for v_i in p_floor..5 loop
    continue when p_odds[v_i] = 0;
    v_rolled := v_i;
    v_hi := v_hi + p_odds[v_i];
    exit when v_x < v_hi;
  end loop;

  select g into v_r from generate_series(p_floor, 5) as g
    where c_rarities[g] = any(p_rars)
    order by abs(g - v_rolled), g
    limit 1;
  if v_r is null then raise exception 'pack_pool_empty'; end if;

  -- every item of that rarity in id order, and the minion skins among them
  select array_agg(x.i order by x.o), coalesce(array_agg(x.i order by x.o) filter (where x.c = 'minion_skin'), '{}')
    into v_items, v_skins
    from unnest(p_ids, p_rars, p_cats) with ordinality as x(i, r, c, o)
    where x.r = c_rarities[v_r];
  -- over the cap: u2 decides skin or not, u3 picks inside the group (roll version 4)
  if cardinality(v_skins) < cardinality(v_items) and cardinality(v_skins) * 100 > p_skin_cap * cardinality(v_items) then
    if p_u2 * 100 < p_skin_cap then
      v_items := v_skins;
    else
      select array_agg(x.i order by x.o) into v_items
        from unnest(p_ids, p_rars, p_cats) with ordinality as x(i, r, c, o)
        where x.r = c_rarities[v_r] and x.c <> 'minion_skin';
    end if;
    return v_items[floor(p_u3 * cardinality(v_items))::int + 1];
  end if;
  -- at or under it: equal odds among every item
  return v_items[floor(p_u2 * cardinality(v_items))::int + 1];
end;
$$;

create or replace function public.progression_pack_roll(p_user uuid, p_look_kind text, p_look_id text, p_floor text, p_draws double precision[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  -- mirror of COSMETIC_RARITIES / COSMETIC_CATEGORIES (cosmetics.ts) and STYLE_PACK_IDS (packs.ts), in array order
  c_rarities   constant text[] := array['common', 'rare', 'epic', 'legendary', 'ancient'];
  c_categories constant text[] := array['announcer', 'hero_skin', 'minion_skin', 'title', 'hero_attack', 'board', 'music', 'portrait_frame', 'emote', 'card_plate'];
  c_styles     constant text[] := array['themed-scribble', 'themed-plushie', 'themed-8bit', 'themed-voxel', 'themed-low-poly', 'themed-sketchbook', 'themed-encore', 'themed-crayon', 'themed-sports', 'themed-stained-glass', 'themed-scifi'];
  c_cards      constant int := 5;   -- PACK_CARD_COUNT; three draws per card
  v_d       double precision[];
  v_floor   int;
  v_cat     text := null;
  v_style   text := null;
  v_eco     jsonb;
  v_odds    int[] := '{}';
  v_dup     int[] := '{}';
  v_cap     int := 100;
  v_n       int;
  v_g       int;
  v_all_ids text[]; v_all_rar text[]; v_all_cat text[];
  v_own_ids text[]; v_own_rar text[]; v_own_cat text[];
  v_have    text[];
  v_i       int;
  v_pick    text;
  v_rar     text;
  v_cards   jsonb := '[]'::jsonb;
begin
  -- the draws: exactly 15, each finite and in [0, 1) (NaN sorts above every number in Postgres, so `< 1` refuses it)
  if p_draws is null or array_ndims(p_draws) is distinct from 1 or cardinality(p_draws) <> c_cards * 3
     or exists (select 1 from unnest(p_draws) as u where u is null or not (u >= 0 and u < 1)) then
    raise exception 'bad_draws';
  end if;
  v_d := array(select u from unnest(p_draws) with ordinality as t(u, o) order by o);

  v_floor := array_position(c_rarities, p_floor);
  if v_floor is null then raise exception 'bad_floor'; end if;
  if p_look_kind = 'category' then
    if p_look_id is null or left(p_look_id, 9) <> 'category-' or not (substr(p_look_id, 10) = any(c_categories)) then
      raise exception 'unknown_pack';
    end if;
    v_cat := substr(p_look_id, 10);
  elsif p_look_kind = 'themed' then
    if p_look_id is null or not (p_look_id = any(c_styles)) then raise exception 'unknown_pack'; end if;
    v_style := p_look_id;
  elsif p_look_kind is distinct from 'rarity' then
    raise exception 'unknown_pack';
  end if;

  -- the odds and the payouts, through the defensive read (a missing or garbled value is a refusal, never a guess)
  select economy into v_eco from public.pack_config where id = 1;
  foreach v_rar in array c_rarities loop
    v_n := public.aether_economy_int(v_eco, array['standardOdds', v_rar]);
    v_g := public.aether_economy_int(v_eco, array['duplicateAether', v_rar]);
    if v_n is null or v_g is null then raise exception 'pack_config_missing'; end if;
    v_odds := v_odds || v_n;
    v_dup := v_dup || v_g;
  end loop;
  -- the Standard odds are percent and must sum to exactly 100 (`parsePackEconomy`'s rule; it also keeps every band
  -- total inside an int)
  if (select sum(x) from unnest(v_odds) as x) <> 100 then raise exception 'pack_config_missing'; end if;
  -- the minion-skin cap: absent = 100 (no cap); present and not a whole percent = a missing config
  if v_eco ? 'skinCapPercent' then
    v_cap := public.aether_economy_int(v_eco, array['skinCapPercent']);
    if v_cap is null or v_cap < 0 or v_cap > 100 then raise exception 'pack_config_missing'; end if;
  end if;

  -- the whole pool, then the pack's own pool (the same filter narrowed to its category or style), both in id order
  select coalesce(array_agg(c.cosmetic_id order by c.cosmetic_id collate "C"), '{}'),
         coalesce(array_agg(c.rarity order by c.cosmetic_id collate "C"), '{}'),
         coalesce(array_agg(c.category order by c.cosmetic_id collate "C"), '{}')
    into v_all_ids, v_all_rar, v_all_cat
    from public.cosmetic_catalog c
    join public.cosmetic_categories k on k.category = c.category
    where c.active and not c.admin_off and k.enabled and not k.admin_off
      and c.acquisition_source = 'crate' and c.rarity = any(c_rarities) and c.category = any(c_categories);
  select coalesce(array_agg(x.i order by x.o), '{}'), coalesce(array_agg(x.r order by x.o), '{}'), coalesce(array_agg(x.c order by x.o), '{}')
    into v_own_ids, v_own_rar, v_own_cat
    from unnest(v_all_ids, v_all_rar, v_all_cat) with ordinality as x(i, r, c, o)
    where (v_cat is null or x.c = v_cat)
      and (v_style is null or exists (select 1 from public.cosmetic_catalog s where s.cosmetic_id = x.i and v_style = any(s.pack_styles)));

  v_have := array(select o.cosmetic_id from public.player_cosmetics o where o.user_id = p_user);

  for v_i in 1..c_cards loop
    if v_i < c_cards then
      v_pick := public.progression_pack_draw(v_all_ids, v_all_rar, v_all_cat, v_d[v_i * 3 - 2], v_d[v_i * 3 - 1], v_d[v_i * 3], v_odds, 1, v_cap);
    elsif p_look_kind = 'rarity' then
      v_pick := public.progression_pack_draw(v_all_ids, v_all_rar, v_all_cat, v_d[v_i * 3 - 2], v_d[v_i * 3 - 1], v_d[v_i * 3], v_odds, v_floor, v_cap);
    else
      v_pick := public.progression_pack_draw(v_own_ids, v_own_rar, v_own_cat, v_d[v_i * 3 - 2], v_d[v_i * 3 - 1], v_d[v_i * 3], v_odds, 1, 100);   -- its own pool: no cap
    end if;
    if v_pick is null then raise exception 'pack_pool_empty'; end if;
    v_rar := v_all_rar[array_position(v_all_ids, v_pick)];
    v_cards := v_cards || jsonb_build_array(jsonb_build_object(
      'rewardId', v_pick, 'rarity', v_rar, 'guaranteed', v_i = c_cards,
      'duplicate', case when v_pick = any(v_have) then jsonb_build_object('aether', v_dup[array_position(c_rarities, v_rar)]) end));
    v_have := array_append(v_have, v_pick);
  end loop;
  return v_cards;
end;
$$;

create or replace function public.open_pack(p_user uuid, p_pack_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c_roll_version constant int := 4;   -- PACK_ROLL_VERSION (packEconomy.ts): 4 = the minion-skin cap
  v_pack    public.packs%rowtype;
  v_enabled boolean;
  v_cards   jsonb;
  v_dup     int;
begin
  if p_user is null then raise exception 'unauthenticated'; end if;
  if p_pack_id is null then raise exception 'bad_pack_id'; end if;
  perform pg_advisory_xact_lock(hashtextextended('progression:' || p_user::text, 0));

  select * into v_pack from public.packs where pack_id = p_pack_id and user_id = p_user for update;
  if not found then raise exception 'pack_not_found'; end if;
  select packs_enabled into v_enabled from public.progression_config where id = 1;
  if not coalesce(v_enabled, false) then raise exception 'packs_disabled'; end if;
  if public.progression_is_guest(p_user) then
    return jsonb_build_object('status', 'error', 'reason', 'guest', 'aether', public.progression_aether_balance(p_user));
  end if;
  if v_pack.state = 'opened' then return public.progression_pack_open_json(v_pack, 'already_opened'); end if;

  v_cards := public.progression_pack_roll(p_user, v_pack.look_kind, v_pack.look_id, v_pack.floor_rarity,
    array(select random() from generate_series(1, 15)));

  insert into public.player_cosmetics (user_id, cosmetic_id, source, source_id)
    select p_user, e ->> 'rewardId', 'pack', p_pack_id::text
    from jsonb_array_elements(v_cards) as e where coalesce(jsonb_typeof(e -> 'duplicate'), 'null') = 'null'
    on conflict (user_id, cosmetic_id) do nothing;
  select coalesce(sum((e -> 'duplicate' ->> 'aether')::int), 0) into v_dup
    from jsonb_array_elements(v_cards) as e where jsonb_typeof(e -> 'duplicate') = 'object';
  if v_dup > 0 then perform public.aether_apply(p_user, v_dup, 'pack_duplicate', p_pack_id::text); end if;

  update public.packs set state = 'opened', opened_at = now(), roll_version = c_roll_version, cards = v_cards
    where pack_id = p_pack_id and state = 'sealed'
    returning * into v_pack;
  if not found then raise exception 'pack_not_found'; end if;

  update public.profiles set
    equipped_title_id = coalesce(equipped_title_id,
      (select c.cosmetic_id from jsonb_array_elements(v_cards) with ordinality as e(x, o)
         join public.cosmetic_catalog c on c.cosmetic_id = e.x ->> 'rewardId'
         where c.category = 'title' and coalesce(jsonb_typeof(e.x -> 'duplicate'), 'null') = 'null' order by e.o limit 1)),
    progression_revision = progression_revision + 1,
    updated_at = now()
  where user_id = p_user;

  return public.progression_pack_open_json(v_pack, 'opened');
end;
$$;

drop function if exists public.progression_pack_draw(text[], text[], text[], double precision, double precision, double precision, int[], int);
revoke all on function public.progression_pack_draw(text[], text[], text[], double precision, double precision, double precision, int[], int, int) from public, anon, authenticated, service_role;
revoke all on function public.progression_pack_roll(uuid, text, text, text, double precision[]) from public, anon, authenticated, service_role;
