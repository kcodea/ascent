-- THE WATERCOLOR PACK JOINS THE THEMED PACKS (owner 2026-12-06: "here is the watercolor card pack art ... this will be added
-- to the themed packs section in the shop alongside packs like 8 bit and plushie", then "here are the 30 units to add to the
-- watercolor set"; R-PROG-PACK-39).
--
-- The server keeps its own copy of STYLE_PACK_IDS (packs.ts) as a `c_styles` constant inside three functions, so a new
-- style pack is one more id in each. Each function below is its LATEST body, copied verbatim, with 'themed-watercolor'
-- appended to `c_styles` (and 'Watercolor Pack' to the look's `c_style_names`); nothing else changes:
--   progression_pack_look_json  from 2026-12-01-packs.sql            (the look's name)
--   progression_pack_shelf      from 2026-12-14-no-announcer-pack.sql (the Themed Packs shelf: a style with a live member)
--   progression_pack_roll_holo  from 2026-12-23-holo-skins.sql        (the roll; progression_pack_roll wraps it)
-- The pack's thirty members reach cosmetic_catalog.pack_styles through the code catalog sync, so the pack stands on the
-- shelf once this has run AND the progression-inventory function serving the new catalog is deployed.
--
-- Run AFTER 2026-12-26-holo-testers.sql. IDEMPOTENT: every function is replaced in place and re-revoked, so a
-- re-run changes nothing.

-- progression_pack_look_json: 2026-12-01-packs.sql's body, with 'themed-watercolor' / 'Watercolor Pack' appended to
-- c_styles / c_style_names. Nothing else changes.
create or replace function public.progression_pack_look_json(p_kind text, p_id text, p_floor text)
returns jsonb
language plpgsql
immutable
security definer
set search_path = public
as $$
declare
  -- mirror of STYLE_PACK_IDS / STYLE_PACK_NAMES (packs.ts), in array order
  c_styles      constant text[] := array['themed-scribble', 'themed-plushie', 'themed-8bit', 'themed-voxel', 'themed-low-poly', 'themed-sketchbook', 'themed-encore', 'themed-crayon', 'themed-sports', 'themed-stained-glass', 'themed-scifi', 'themed-watercolor'];
  c_style_names constant text[] := array['Scribble Pack', 'Plushie Pack', '8 Bit Pack', 'Voxel Pack', 'Low Poly Pack', 'Sketchbook Pack', 'Encore Pack', 'Crayon Pack', 'Sports Pack', 'Stained Glass Pack', 'Sci-Fi Pack', 'Watercolor Pack'];
begin
  return jsonb_build_object('kind', p_kind, 'id', p_id, 'guaranteedFloor', p_floor, 'name', case p_kind
    when 'rarity' then initcap(p_floor) || ' Pack'
    -- mirror of CATEGORY_PACK_NAMES (packShop.ts), else the category title-cased
    when 'category' then case substr(p_id, 10) when 'hero_attack' then 'Attack Animation Pack'
      else initcap(replace(substr(p_id, 10), '_', ' ')) || ' Pack' end
    else coalesce(c_style_names[array_position(c_styles, p_id)], p_id) end);
end;
$$;

-- progression_pack_shelf: 2026-12-14-no-announcer-pack.sql's body, with 'themed-watercolor' appended to c_styles. Nothing else changes.
create or replace function public.progression_pack_shelf(p_window text, p_eco jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c_rarities   constant text[] := array['common', 'rare', 'epic', 'legendary', 'ancient'];
  -- CATEGORY_PACK_ORDER, then the other COSMETIC_CATEGORIES in their order, minus NO_PACK_CATEGORIES (CATEGORIES_IN_SHELF_ORDER)
  c_shelf_categories constant text[] := array['emote', 'minion_skin', 'hero_attack', 'card_plate', 'hero_skin', 'portrait_frame', 'title', 'board', 'music'];
  c_styles     constant text[] := array['themed-scribble', 'themed-plushie', 'themed-8bit', 'themed-voxel', 'themed-low-poly', 'themed-sketchbook', 'themed-encore', 'themed-crayon', 'themed-sports', 'themed-stained-glass', 'themed-scifi', 'themed-watercolor'];
  v_out    jsonb := '[]'::jsonb;
  v_themed int := public.progression_pack_config_int(p_eco, array['themedPackPrice']);
  v_x      text;
begin
  foreach v_x in array c_rarities loop
    continue when not exists (select 1 from public.progression_pack_pool() p
      where array_position(c_rarities, p.rarity) >= array_position(c_rarities, v_x));
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'offerId', p_window || ':rarity-' || v_x, 'look', public.progression_pack_look_json('rarity', 'rarity-' || v_x, v_x),
      'price', public.progression_pack_config_int(p_eco, array['rarityPackPrice', v_x]), 'shelf', 'rarity', 'contains', 1,
      'odds', public.progression_pack_odds(p_eco, v_x)));
  end loop;
  foreach v_x in array c_shelf_categories loop
    continue when not exists (select 1 from public.progression_pack_pool() p where p.category = v_x);
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'offerId', p_window || ':category-' || v_x, 'look', public.progression_pack_look_json('category', 'category-' || v_x, 'common'),
      'price', coalesce(public.aether_economy_int(p_eco, array['categoryPackPrice', v_x]), v_themed), 'shelf', 'category', 'contains', 1));
  end loop;
  foreach v_x in array c_styles loop
    continue when not exists (select 1 from public.progression_pack_pool() p where v_x = any(p.pack_styles));
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'offerId', p_window || ':' || v_x, 'look', public.progression_pack_look_json('themed', v_x, 'common'),
      'price', v_themed, 'shelf', 'themed', 'contains', 1));
  end loop;
  return v_out;
end;
$$;

-- progression_pack_roll_holo: 2026-12-23-holo-skins.sql's body, with 'themed-watercolor' appended to c_styles. Nothing else changes.
create or replace function public.progression_pack_roll_holo(p_user uuid, p_look_kind text, p_look_id text, p_floor text, p_draws double precision[],
  p_holo_draws double precision[])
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
  c_styles     constant text[] := array['themed-scribble', 'themed-plushie', 'themed-8bit', 'themed-voxel', 'themed-low-poly', 'themed-sketchbook', 'themed-encore', 'themed-crayon', 'themed-sports', 'themed-stained-glass', 'themed-scifi', 'themed-watercolor'];
  c_cards      constant int := 5;   -- PACK_CARD_COUNT; three draws per card
  v_d       double precision[];
  v_hd      double precision[];   -- the holographic draws, one per card; null = no card is ever holographic
  v_hpm     int := 0;             -- holoPermille; absent = 0 (never)
  v_holos   text[];               -- the minion skins whose holographic version the player has (grows as cards roll)
  v_is_holo boolean;
  v_floor   int;
  v_cat     text := null;
  v_style   text := null;
  v_eco     jsonb;
  v_odds    int[] := '{}';
  v_last    int[];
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
  -- the holographic draws: absent, or exactly one per card, each finite and in [0, 1)
  if p_holo_draws is not null then
    if array_ndims(p_holo_draws) is distinct from 1 or cardinality(p_holo_draws) <> c_cards
       or exists (select 1 from unnest(p_holo_draws) as u where u is null or not (u >= 0 and u < 1)) then
      raise exception 'bad_draws';
    end if;
    v_hd := array(select u from unnest(p_holo_draws) with ordinality as t(u, o) order by o);
  end if;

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
    v_n := public.aether_economy_int(v_eco, array['standardOddsPermille', v_rar]);
    v_g := public.aether_economy_int(v_eco, array['duplicateAether', v_rar]);
    if v_n is null or v_g is null then raise exception 'pack_config_missing'; end if;
    v_odds := v_odds || v_n;
    v_dup := v_dup || v_g;
  end loop;
  -- the Standard odds are PER MILLE and must sum to exactly 1000 (`parsePackEconomy`'s rule; it also keeps every band
  -- total inside an int)
  if (select sum(x) from unnest(v_odds) as x) <> 1000 then raise exception 'pack_config_missing'; end if;
  -- card 5 of a Rarity pack (`lastCardOdds`, R-PROG-PACK-27): its own `lastCardOddsPermille` row when it has one (every
  -- value a whole number, 1000 in all, 0 below the floor), else the Standard odds (the draw starts at the floor)
  v_last := v_odds;
  if p_look_kind = 'rarity' and v_eco -> 'lastCardOddsPermille' ? p_floor then
    v_last := '{}';
    foreach v_rar in array c_rarities loop
      v_n := public.aether_economy_int(v_eco, array['lastCardOddsPermille', p_floor, v_rar]);
      if v_n is null then raise exception 'pack_config_missing'; end if;
      v_last := v_last || v_n;
    end loop;
    if (select sum(x) from unnest(v_last) as x) <> 1000
       or exists (select 1 from generate_series(1, v_floor - 1) as g where v_last[g] <> 0) then
      raise exception 'pack_config_missing';
    end if;
  end if;
  -- the minion-skin cap: absent = 100 (no cap); present and not a whole percent = a missing config
  if v_eco ? 'skinCapPercent' then
    v_cap := public.aether_economy_int(v_eco, array['skinCapPercent']);
    if v_cap is null or v_cap < 0 or v_cap > 100 then raise exception 'pack_config_missing'; end if;
  end if;

  -- the holographic chance: absent = 0 (never); present and not a whole per mille = a missing config
  if v_eco ? 'holoPermille' then
    v_hpm := public.aether_economy_int(v_eco, array['holoPermille']);
    if v_hpm is null or v_hpm < 0 or v_hpm > 1000 then raise exception 'pack_config_missing'; end if;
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
  v_holos := array(select h.cosmetic_id from public.player_cosmetic_holos h where h.user_id = p_user);

  for v_i in 1..c_cards loop
    if v_i < c_cards then
      v_pick := public.progression_pack_draw(v_all_ids, v_all_rar, v_all_cat, v_d[v_i * 3 - 2], v_d[v_i * 3 - 1], v_d[v_i * 3], v_odds, 1, v_cap);
    elsif p_look_kind = 'rarity' then
      v_pick := public.progression_pack_draw(v_all_ids, v_all_rar, v_all_cat, v_d[v_i * 3 - 2], v_d[v_i * 3 - 1], v_d[v_i * 3], v_last, v_floor, v_cap);
    else
      v_pick := public.progression_pack_draw(v_own_ids, v_own_rar, v_own_cat, v_d[v_i * 3 - 2], v_d[v_i * 3 - 1], v_d[v_i * 3], v_odds, 1, 100);   -- its own pool: no cap
    end if;
    if v_pick is null then raise exception 'pack_pool_empty'; end if;
    v_rar := v_all_rar[array_position(v_all_ids, v_pick)];
    -- THE HOLOGRAPHIC VERSION (R-PROG-PACK-35): a duplicate minion skin whose holographic version the player does
    -- not have comes as that version, instead of its Aether, when its own draw lands under `holoPermille`
    v_is_holo := v_hd is not null and v_pick = any(v_have) and v_all_cat[array_position(v_all_ids, v_pick)] = 'minion_skin'
      and not (v_pick = any(v_holos)) and v_hd[v_i] * 1000 < v_hpm;
    if v_is_holo then
      v_holos := array_append(v_holos, v_pick);
      v_cards := v_cards || jsonb_build_array(jsonb_build_object(
        'rewardId', v_pick, 'rarity', v_rar, 'guaranteed', v_i = c_cards, 'duplicate', null, 'holo', true));
    else
      v_cards := v_cards || jsonb_build_array(jsonb_build_object(
        'rewardId', v_pick, 'rarity', v_rar, 'guaranteed', v_i = c_cards,
        'duplicate', case when v_pick = any(v_have) then jsonb_build_object('aether', v_dup[array_position(c_rarities, v_rar)]) end));
    end if;
    v_have := array_append(v_have, v_pick);
  end loop;
  return v_cards;
end;
$$;

revoke all on function public.progression_pack_look_json(text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.progression_pack_shelf(text, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.progression_pack_roll_holo(uuid, text, text, text, double precision[], double precision[]) from public, anon, authenticated, service_role;
