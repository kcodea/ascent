-- NO ANNOUNCER PACK IN THE SHOP (owner 2026-12-02: "please remove the announcer pack from being an option. i saw it in the
-- featured shop rotation andit should not be there"; R-PROG-PACK-26). Mirror of NO_PACK_CATEGORIES / shelfOffers in
-- packages/progression/src/packShop.ts.
--
-- Replaces `progression_pack_shelf` with 2026-12-01-packs.sql's body minus 'announcer' in `c_shelf_categories`: no
-- Announcer Pack stands on the Category Packs shelf, so none can be drawn as a featured deal either (the deals come from
-- the shelf). Unchanged on purpose: the pool and the roll (an Announcer still drops from a Rarity pack, and an Announcer
-- Pack already in a player's hand still opens), every price and every odd.
--
-- A shop window already open keeps the offers it was built with until it turns over (at most `refreshHours`, 6). Run
-- AFTER 2026-12-01-packs.sql. IDEMPOTENT: the function is replaced and re-revoked, so a re-run changes nothing.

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
  c_styles     constant text[] := array['themed-scribble', 'themed-plushie', 'themed-8bit', 'themed-voxel', 'themed-low-poly', 'themed-sketchbook', 'themed-encore', 'themed-crayon', 'themed-sports', 'themed-stained-glass', 'themed-scifi'];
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

revoke all on function public.progression_pack_shelf(text, jsonb) from public, anon, authenticated, service_role;
