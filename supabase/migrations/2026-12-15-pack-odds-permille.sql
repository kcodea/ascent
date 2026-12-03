-- PACK ODDS IN TENTHS OF A PERCENT, AND A RARITY PACK'S OWN CARD-5 ODDS (owner 2026-12-02: the Standard odds "55 / 35 /
-- 7.5 / 2 / .5", R-PROG-PACK-16; card 5 of the Epic pack "12% legendary, and 3% ancient. the rest goes to epic" and of the
-- Legendary pack "93 legendary and 7 ancient", R-PROG-PACK-27). Mirror of `standardOddsPermille`, `lastCardOddsPermille`,
-- `lastCardOdds`, `rarityPackOdds` (packages/progression/src/packEconomy.ts) and `rollPack` (packRoll.ts).
--
-- 1. THE LIVE ROW: `standardOdds` (percent, whole numbers, 100 in all) is REPLACED by `standardOddsPermille` (per mille,
--    whole numbers, 1000 in all: 7.5% is 75), and `lastCardOddsPermille` adds the Epic and Legendary packs' card-5 rows.
--    A Rarity pack with no row (Common, Rare, Ancient) rolls card 5 at the Standard odds restricted to its rarity and up.
--    Retune one later with, e.g.:
--      update public.pack_config set economy = jsonb_set(economy, '{lastCardOddsPermille,rare}',
--        '{"common": 0, "rare": 800, "epic": 150, "legendary": 40, "ancient": 10}') where id = 1;
-- 2. `progression_pack_roll`: 2026-12-07-pack-skin-cap.sql's body reading the per-mille odds and, for a Rarity pack's
--    card 5, its own row. `progression_pack_draw` is unchanged (it already takes whole-number weights of any total).
-- 3. `open_pack`: 2026-12-07-pack-skin-cap.sql's body storing roll version 5.
-- 4. `progression_pack_odds` (the tag the shop shows): 2026-12-01-packs.sql's body over the same weights.
--
-- Run AFTER 2026-12-07-pack-skin-cap.sql. IDEMPOTENT, and re-running it puts these exact odds back. IF
-- 2026-12-01-packs.sql OR 2026-12-07-pack-skin-cap.sql IS EVER RE-RUN, RUN THIS FILE AGAIN AFTER IT: either would put
-- back a roll that reads the retired `standardOdds` key and so refuses every pack as `pack_config_missing`. Packs already
-- opened keep their cards and their roll version.

update public.pack_config
   set economy = (economy - 'standardOdds') || jsonb_build_object(
     'standardOddsPermille', jsonb_build_object('common', 550, 'rare', 350, 'epic', 75, 'legendary', 20, 'ancient', 5),
     'lastCardOddsPermille', jsonb_build_object(
       'epic', jsonb_build_object('common', 0, 'rare', 0, 'epic', 850, 'legendary', 120, 'ancient', 30),
       'legendary', jsonb_build_object('common', 0, 'rare', 0, 'epic', 0, 'legendary', 930, 'ancient', 70)))
 where id = 1;

-- THE ODDS A RARITY PACK SHOWS (mirror of rarityPackOdds), percent: `cards`, every card's Standard roll (per mille / 10,
-- exact); `last`, the guaranteed card's (`lastCardOdds`: the pack's own row, else the Standard odds at or above the
-- floor), each as a share of their total to one decimal, 0 below the floor. The rounding is JS `Math.round(x * 10) / 10`
-- exactly (half up, in float8), never Postgres's round() on a float (half even).
create or replace function public.progression_pack_odds(p_eco jsonb, p_floor text)
returns jsonb
language plpgsql
immutable
security definer
set search_path = public
as $$
declare
  c_rarities constant text[] := array['common', 'rare', 'epic', 'legendary', 'ancient'];
  v_at    int := array_position(c_rarities, p_floor);
  v_odds  int[] := '{}';
  v_w     int[] := '{}';
  v_own   boolean := false;
  v_n     int;
  v_sum   int := 0;
  v_all   int := 0;
  v_i     int;
  v_cards jsonb := '{}'::jsonb;
  v_last  jsonb := '{}'::jsonb;
begin
  if v_at is null then raise exception 'bad_floor'; end if;
  v_own := p_eco -> 'lastCardOddsPermille' ? p_floor;
  for v_i in 1..5 loop
    v_odds := v_odds || public.progression_pack_config_int(p_eco, array['standardOddsPermille', c_rarities[v_i]]);
    v_all := v_all + v_odds[v_i];
    if v_own then
      v_n := public.progression_pack_config_int(p_eco, array['lastCardOddsPermille', p_floor, c_rarities[v_i]]);
      if v_i < v_at and v_n <> 0 then raise exception 'pack_config_missing'; end if;
    else
      v_n := case when v_i >= v_at then v_odds[v_i] else 0 end;
    end if;
    v_w := v_w || v_n;
    v_sum := v_sum + v_n;
  end loop;
  if v_all <> 1000 or (v_own and v_sum <> 1000) then raise exception 'pack_config_missing'; end if;
  for v_i in 1..5 loop
    v_cards := v_cards || jsonb_build_object(c_rarities[v_i], v_odds[v_i]::double precision / 10);
    v_last := v_last || jsonb_build_object(c_rarities[v_i], case when v_sum > 0 and v_w[v_i] > 0
      then public.progression_pack_round1((v_w[v_i]::double precision / v_sum) * 100) else 0 end);
  end loop;
  return jsonb_build_object('cards', v_cards, 'last', v_last);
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
      v_pick := public.progression_pack_draw(v_all_ids, v_all_rar, v_all_cat, v_d[v_i * 3 - 2], v_d[v_i * 3 - 1], v_d[v_i * 3], v_last, v_floor, v_cap);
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
  c_roll_version constant int := 5;   -- PACK_ROLL_VERSION (packEconomy.ts): 5 = per-mille odds and per-pack card-5 rows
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

revoke all on function public.progression_pack_odds(jsonb, text) from public, anon, authenticated, service_role;
revoke all on function public.progression_pack_roll(uuid, text, text, text, double precision[]) from public, anon, authenticated, service_role;
revoke all on function public.open_pack(uuid, uuid) from public, anon, authenticated;
grant execute on function public.open_pack(uuid, uuid) to service_role;
