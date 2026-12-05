-- THE PACK SHOP HAS A TAB FOR EVERY SHELF: THEMED PACKS AND CATEGORY PACKS ARE TWO TABS (owner 2026-11-28: "i want to
-- create another category up top and rest it next to Themed Packs and call it Category Packs. This is where the Hero
-- Pack, Minion Pack, Portrait Frame Pack, Emote Pack, Card Plate Pack will live"; owner 2026-12-05: "why dont i see all
-- of the themed packs in the store still?"; R-PROG-PACK-36).
--
-- THE BUG. `pack_shop_json` (2026-12-01-packs.sql) answered three tabs: `featured` "Daily Featured", `category` "Themed
-- Packs" and `rarity` "Rarity Packs". The window files the eleven style packs (Scribble, Plushie, 8 Bit, ...) on shelf
-- `themed`, and the game shows an offer only under the tab whose id is its shelf. No tab had the id `themed`, so the style
-- packs were in every window and on no tab (a player saw one only when it came up as a Featured deal), and the tab that
-- read "Themed Packs" held the Category packs.
--
-- THE FIX. Replaces `pack_shop_json` with 2026-12-01-packs.sql's body and a four-tab list, in the order of the shop
-- spec (docs/superpowers/specs/2026-11-25-pack-shop-design.md): `featured` "Daily Featured", `themed` "Themed Packs",
-- `category` "Category Packs", `rarity` "Rarity Packs". Nothing else moves: the window, its offers, every price, every
-- odd, the hand, the meter and the balance are read exactly as before.
--
-- The game draws the tabs the server sends, so this takes effect on the next shop read with no new build. Run AFTER
-- 2026-12-23-holo-skins.sql. IDEMPOTENT: the function is replaced and re-granted, so a re-run changes nothing.

create or replace function public.pack_shop_json(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enabled boolean;
  v_eco     jsonb;
  v_window  text;
  v_offers  jsonb := '[]'::jsonb;
  v_o       jsonb;
  v_look    jsonb;
  v_total   int;
  v_unowned int;
  v_left    int;
begin
  if p_user is null then raise exception 'unauthenticated'; end if;
  select packs_enabled into v_enabled from public.progression_config where id = 1;
  if not coalesce(v_enabled, false) then raise exception 'packs_disabled'; end if;
  select economy into v_eco from public.pack_config where id = 1;
  v_window := public.pack_window_id(now());

  for v_o in select e from jsonb_array_elements(public.pack_shop_window(v_window)) with ordinality as t(e, o) order by o loop
    v_look := v_o -> 'look';
    select count(*)::int, count(*) filter (where not exists (
        select 1 from public.player_cosmetics pc where pc.user_id = p_user and pc.cosmetic_id = p.cosmetic_id))::int
      into v_total, v_unowned
      from public.progression_pack_pool() p
      where v_look ->> 'kind' = 'rarity'
         or (v_look ->> 'kind' = 'category' and p.category = substr(v_look ->> 'id', 10))
         or (v_look ->> 'kind' = 'themed' and (v_look ->> 'id') = any(p.pack_styles));
    v_o := v_o || jsonb_build_object('newToYou', jsonb_build_object('unowned', v_unowned, 'total', v_total));
    if v_o ? 'stock' then
      v_left := greatest(0, (v_o ->> 'stock')::int
        - (select count(*) from public.packs p where p.user_id = p_user and p.offer_id = v_o ->> 'offerId')::int);
      v_o := v_o || jsonb_build_object('stock', v_left) || case when v_left = 0 then jsonb_build_object('soldOut', true) else '{}'::jsonb end;
    end if;
    -- the free pack is one per player per window: once this player has `free:<window>` it is taken (a re-read must
    -- never show it buyable again, or a "buy" would hand back the pack already made, perhaps already opened)
    if v_o ->> 'offerId' = v_window || ':free'
       and exists (select 1 from public.packs p where p.user_id = p_user and p.source = 'free:' || v_window) then
      v_o := v_o || jsonb_build_object('soldOut', true);
    end if;
    if v_look ->> 'kind' = 'rarity' then
      v_o := v_o || jsonb_build_object('odds', public.progression_pack_odds(v_eco, v_look ->> 'guaranteedFloor'));
    end if;
    v_offers := v_offers || jsonb_build_array(v_o);
  end loop;

  return jsonb_build_object(
    'windowId', v_window,
    'nextRefreshAt', public.pack_next_refresh_at(now()),
    -- the shop's tabs, in order. ONE TAB PER SHELF AN OFFER CAN BE FILED ON (`featured`, and the three shelves of
    -- `progression_pack_shelf`): an offer whose shelf has no tab here is on sale and on no screen (R-PROG-PACK-36).
    'shelves', jsonb_build_array(
      jsonb_build_object('id', 'featured', 'name', 'Daily Featured'),
      jsonb_build_object('id', 'themed', 'name', 'Themed Packs'),
      jsonb_build_object('id', 'category', 'name', 'Category Packs'),
      jsonb_build_object('id', 'rarity', 'name', 'Rarity Packs')),
    'offers', v_offers,
    'packs', public.progression_pack_hand_json(p_user),
    -- the meter, plus the reward's size and rarity from pack_config, so the shop's label follows a retune
    'packMeter', public.progression_pack_meter_json(p_user) || jsonb_build_object(
      'every', public.progression_pack_config_int(v_eco, array['rewardEvery']),
      'rarity', public.progression_pack_config_rarity(v_eco, 'rewardRarity')),
    'aether', public.progression_aether_balance(p_user));
end;
$$;

revoke all on function public.pack_shop_json(uuid) from public, anon, authenticated;
grant execute on function public.pack_shop_json(uuid) to service_role;
