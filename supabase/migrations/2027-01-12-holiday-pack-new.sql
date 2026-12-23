-- THE HOLIDAY PACK IS MARKED NEW (owner 2026-12-23: "its not in the game"; R-PROG-PACK-46). The Themed Packs shelf shows
-- five of its fifteen packs at once and opened on the middle one, so the Holiday Pack, last in the list, started as far out
-- of sight as a pack can be. An offer with the badge 'new' wears the New ribbon and is the pack its shelf opens on, and
-- every released client already knows the badge, so no game update and no Edge Function deploy is needed.
--
-- Two functions, each its LATEST body copied verbatim with one change:
--   progression_pack_shelf (2027-01-10-holiday-pack.sql): a style pack in c_new_styles carries 'badge': 'new'.
--   progression_pack_window_offers (2026-12-01-packs.sql): a deal drops the badge of the pack it was made from, so Daily
--     Featured still opens where it always has.
--
-- A shop window's offers are saved when it is first read, so this shows from the NEXT shop refresh, not at once.
-- To take the badge off later: empty c_new_styles (and NEW_STYLE_PACK_IDS in packs.ts).
-- Run AFTER 2027-01-10-holiday-pack.sql. IDEMPOTENT: both functions are replaced in place and re-revoked.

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
  c_styles     constant text[] := array['themed-scribble', 'themed-plushie', 'themed-8bit', 'themed-voxel', 'themed-low-poly', 'themed-sketchbook', 'themed-encore', 'themed-crayon', 'themed-sports', 'themed-stained-glass', 'themed-scifi', 'themed-watercolor', 'themed-chibi', 'themed-32bit', 'themed-holiday'];
  -- mirror of NEW_STYLE_PACK_IDS (packs.ts): the style packs that wear the New badge
  c_new_styles constant text[] := array['themed-holiday'];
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
      'price', v_themed, 'shelf', 'themed', 'contains', 1)
      || case when v_x = any(c_new_styles) then jsonb_build_object('badge', 'new') else '{}'::jsonb end);
  end loop;
  return v_out;
end;
$$;

create or replace function public.progression_pack_window_offers(p_window text, p_draws double precision[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_eco   jsonb;
  v_deals int;
  v_omin  int; v_omax int; v_ostep int; v_smin int; v_smax int; v_steps int;
  v_free  text;
  v_d     double precision[];
  v_shelf jsonb;
  v_pool  jsonb[];
  v_src   jsonb;
  v_out   jsonb := '[]'::jsonb;
  v_k     int;
  v_idx   int;
  v_off   int;
  v_full  bigint;
begin
  select economy into v_eco from public.pack_config where id = 1;
  v_deals := public.progression_pack_config_int(v_eco, array['featuredDeals']);
  v_omin := public.progression_pack_config_int(v_eco, array['dealOff', 'min']);
  v_omax := public.progression_pack_config_int(v_eco, array['dealOff', 'max']);
  v_ostep := public.progression_pack_config_int(v_eco, array['dealOff', 'step']);
  v_smin := public.progression_pack_config_int(v_eco, array['dealStock', 'min']);
  v_smax := public.progression_pack_config_int(v_eco, array['dealStock', 'max']);
  if v_ostep < 1 or v_omax < v_omin or v_omax > 100 or (v_omax - v_omin) % v_ostep <> 0 or v_smax < v_smin or v_deals > 1000 then
    raise exception 'pack_config_missing';
  end if;
  v_free := 'rarity-' || public.progression_pack_config_rarity(v_eco, 'freePackRarity');

  if p_draws is null or cardinality(p_draws) <> 3 * v_deals
     or (cardinality(p_draws) > 0 and array_ndims(p_draws) <> 1)
     or exists (select 1 from unnest(p_draws) as u where u is null or not (u >= 0 and u < 1)) then
    raise exception 'bad_draws';
  end if;
  v_d := array(select u from unnest(p_draws) with ordinality as t(u, o) order by o);

  v_shelf := public.progression_pack_shelf(p_window, v_eco);
  select e into v_src from jsonb_array_elements(v_shelf) with ordinality as t(e, o) where e -> 'look' ->> 'id' = v_free order by o limit 1;
  if v_src is not null then
    v_out := v_out || jsonb_build_array(v_src || jsonb_build_object('offerId', p_window || ':free', 'shelf', 'featured', 'price', 0, 'badge', 'free'));
  end if;

  v_pool := array(select e from jsonb_array_elements(v_shelf) with ordinality as t(e, o) where e -> 'look' ->> 'id' <> v_free order by o);
  v_steps := (v_omax - v_omin) / v_ostep + 1;
  for v_k in 0..v_deals - 1 loop
    exit when coalesce(cardinality(v_pool), 0) = 0;
    v_idx := floor(v_d[3 * v_k + 1] * cardinality(v_pool))::int + 1;
    v_src := v_pool[v_idx];
    v_pool := v_pool[1:v_idx - 1] || v_pool[v_idx + 1:cardinality(v_pool)];
    v_off := v_omin + v_ostep * floor(v_d[3 * v_k + 2] * v_steps)::int;
    v_full := (v_src ->> 'price')::bigint;
    v_out := v_out || jsonb_build_array((v_src - 'badge') || jsonb_build_object(
      'offerId', p_window || ':deal:' || v_k, 'shelf', 'featured',
      'price', greatest(5, ((v_full * (100 - v_off) + 250) / 500) * 5), 'fullPrice', v_full,
      'stock', v_smin + floor(v_d[3 * v_k + 3] * (v_smax - v_smin + 1))::int));
  end loop;
  return v_out || v_shelf;
end;
$$;

revoke all on function public.progression_pack_shelf(text, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.progression_pack_window_offers(text, double precision[]) from public, anon, authenticated, service_role;
