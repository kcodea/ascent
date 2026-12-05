-- THE HOLOGRAPHIC VERSION OF A MINION SKIN (owner 2026-12-04: "a new 1% chance upon drawing a duplicate card to get its
-- holographic version instead. once its found once, it cannot be found again. then it unlocks as a toggle in the
-- collection"; and, asked which draws, what it replaces and who rolls: "packs only, it replaces it, server rolls and
-- records"; R-PROG-PACK-HOLO-01). Mirror of `holoPermille` (packages/progression/src/packEconomy.ts), `rollPack`'s
-- `holos` / `holoDraws` (packRoll.ts) and the profile's `holos` / `holosOn` (rules.ts).
--
-- 1. THE LIVE ROW gains `holoPermille`: 10 (1%). Retune it with
--      update public.pack_config set economy = jsonb_set(economy, '{holoPermille}', '25') where id = 1;
--    and switch holographic drops off with 0.
-- 2. `player_cosmetic_holos`: which minion skins' holographic version an account has found, and whether each is
--    switched on. One row per (account, skin, variant), so a version is found at most once. `variant` is 'holo' on
--    every row today; it is in the key so a skin can hold more than one version later (owner 2026-12-04: "add multiple
--    holo drops, so the player can equip whichever version they want"). Public read, like ownership.
-- 3. `progression_pack_roll_holo`: 2026-12-15-pack-odds-permille.sql's `progression_pack_roll` body with a sixth
--    argument, the five holographic draws (null = no card is ever holographic). `progression_pack_roll` itself becomes
--    a call to it with null, so fifteen draws roll exactly what they rolled before, through the one body.
-- 4. `open_pack`: that file's body, passing five more random draws, recording a holographic card in
--    `player_cosmetic_holos` instead of paying its duplicate Aether, and storing roll version 6.
-- 5. `progression_profile_json`: 2026-12-01-packs.sql's body plus `holos` and `holosOn`.
-- 6. `set_cosmetic_holo`: switch a found holographic version on or off. Service role only.
--
-- Run AFTER 2026-12-22-pack-shop-3h.sql. IDEMPOTENT. IF 2026-12-01-packs.sql, 2026-12-06-pack-roll-per-item.sql,
-- 2026-12-07-pack-skin-cap.sql OR 2026-12-15-pack-odds-permille.sql IS EVER RE-RUN, RUN THIS FILE AGAIN AFTER IT: each
-- puts back the older roll and `open_pack` (and the packs file a profile without holographic versions). Packs already opened
-- keep their cards and their roll version.

update public.pack_config
   set economy = economy || jsonb_build_object('holoPermille', 10)
 where id = 1 and not (economy ? 'holoPermille');

create table if not exists public.player_cosmetic_holos (
  user_id     uuid not null references auth.users(id) on delete cascade,
  cosmetic_id text not null references public.cosmetic_catalog(cosmetic_id),
  variant     text not null default 'holo',
  enabled     boolean not null default true,
  source_id   text,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, cosmetic_id, variant)
);
alter table public.player_cosmetic_holos enable row level security;
drop policy if exists "read player_cosmetic_holos" on public.player_cosmetic_holos;
create policy "read player_cosmetic_holos" on public.player_cosmetic_holos for select using (true);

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
  c_styles     constant text[] := array['themed-scribble', 'themed-plushie', 'themed-8bit', 'themed-voxel', 'themed-low-poly', 'themed-sketchbook', 'themed-encore', 'themed-crayon', 'themed-sports', 'themed-stained-glass', 'themed-scifi'];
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
    -- THE HOLOGRAPHIC VERSION (R-PROG-PACK-HOLO-01): a duplicate minion skin whose holographic version the player does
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

create or replace function public.open_pack(p_user uuid, p_pack_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c_roll_version constant int := 6;   -- PACK_ROLL_VERSION (packEconomy.ts): 6 = a duplicate minion skin can come as its holographic version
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

  v_cards := public.progression_pack_roll_holo(p_user, v_pack.look_kind, v_pack.look_id, v_pack.floor_rarity,
    array(select random() from generate_series(1, 15)), array(select random() from generate_series(1, 5)));

  insert into public.player_cosmetics (user_id, cosmetic_id, source, source_id)
    select p_user, e ->> 'rewardId', 'pack', p_pack_id::text
    from jsonb_array_elements(v_cards) as e where coalesce(jsonb_typeof(e -> 'duplicate'), 'null') = 'null' and e -> 'holo' is null
    on conflict (user_id, cosmetic_id) do nothing;
  -- a holographic card: the version is recorded once per skin, switched on (it pays no Aether)
  insert into public.player_cosmetic_holos (user_id, cosmetic_id, source_id)
    select p_user, e ->> 'rewardId', p_pack_id::text
    from jsonb_array_elements(v_cards) as e where e -> 'holo' = 'true'::jsonb
    on conflict (user_id, cosmetic_id, variant) do nothing;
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

-- THE FIFTEEN-DRAW ROLL: the same body, with no holographic draws.
create or replace function public.progression_pack_roll(p_user uuid, p_look_kind text, p_look_id text, p_floor text, p_draws double precision[])
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select public.progression_pack_roll_holo(p_user, p_look_kind, p_look_id, p_floor, p_draws, null);
$$;

create or replace function public.progression_profile_json(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'accountXp', p.account_xp, 'accountLevel', p.account_level, 'revision', p.progression_revision,
    'equippedTitleId', p.equipped_title_id,
    'titles', coalesce((
      select jsonb_agg(o.cosmetic_id order by o.unlocked_at, o.cosmetic_id)
      from public.player_cosmetics o join public.cosmetic_catalog c on c.cosmetic_id = o.cosmetic_id
      where o.user_id = p.user_id and c.category = 'title'
    ), '[]'::jsonb),
    'cosmetics', coalesce((
      select jsonb_agg(o.cosmetic_id order by o.unlocked_at, o.cosmetic_id)
      from public.player_cosmetics o where o.user_id = p.user_id
    ), '[]'::jsonb),
    'loadout', coalesce((
      select jsonb_agg(jsonb_build_object('slot', l.slot, 'targetId', l.target_id, 'cosmeticId', l.cosmetic_id) order by l.slot, l.target_id)
      from public.cosmetic_loadouts l
      join public.cosmetic_catalog c on c.cosmetic_id = l.cosmetic_id
      join public.cosmetic_categories k on k.category = c.category
      where l.user_id = p.user_id and c.active and not c.admin_off and k.enabled and not k.admin_off
    ), '[]'::jsonb),
    'aether', coalesce((select w.balance from public.aether_wallets w where w.user_id = p.user_id), 0),
    'packs', public.progression_pack_hand_json(p.user_id),
    'packMeter', (
      select case when e.every >= 1 then jsonb_build_object(
          'progress', coalesce(m.purchased, 0) % e.every,
          'ready', greatest(0, coalesce(m.purchased, 0) / e.every - coalesce(m.claimed, 0))) end
      from (select public.aether_economy_int((select c.economy from public.pack_config c where c.id = 1), array['rewardEvery']) as every) e
      left join public.pack_meters m on m.user_id = p.user_id),
    'holos', coalesce((
      select jsonb_agg(h.cosmetic_id order by h.unlocked_at, h.cosmetic_id)
      from public.player_cosmetic_holos h where h.user_id = p.user_id
    ), '[]'::jsonb),
    'holosOn', coalesce((
      select jsonb_agg(h.cosmetic_id order by h.unlocked_at, h.cosmetic_id)
      from public.player_cosmetic_holos h where h.user_id = p.user_id and h.enabled
    ), '[]'::jsonb)
  )
  from public.profiles p where p.user_id = p_user;
$$;

-- SWITCH A FOUND HOLOGRAPHIC VERSION ON OR OFF. The row is the proof it was found: no row, no switch. Same per-user
-- advisory lock as every progression writer; answers like `equip_cosmetic`.
create or replace function public.set_cosmetic_holo(p_user uuid, p_cosmetic_id text, p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user is null then raise exception 'holo_not_found'; end if;
  if p_cosmetic_id is null or p_cosmetic_id !~ '^[a-z0-9_]{1,64}$' then raise exception 'bad_cosmetic_id'; end if;
  if p_on is null then raise exception 'bad_on'; end if;
  perform pg_advisory_xact_lock(hashtextextended('progression:' || p_user::text, 0));

  update public.player_cosmetic_holos set enabled = p_on where user_id = p_user and cosmetic_id = p_cosmetic_id;
  if not found then raise exception 'holo_not_found'; end if;

  update public.profiles set progression_revision = progression_revision + 1, updated_at = now() where user_id = p_user;
  if not found then raise exception 'holo_not_found'; end if;
  return jsonb_build_object('status', 'equipped', 'profile', public.progression_profile_json(p_user));
end;
$$;

revoke all on function public.progression_pack_roll_holo(uuid, text, text, text, double precision[], double precision[]) from public, anon, authenticated, service_role;
revoke all on function public.progression_pack_roll(uuid, text, text, text, double precision[]) from public, anon, authenticated, service_role;
revoke all on function public.open_pack(uuid, uuid) from public, anon, authenticated;
grant execute on function public.open_pack(uuid, uuid) to service_role;
revoke all on function public.progression_profile_json(uuid) from public, anon, authenticated;
grant execute on function public.progression_profile_json(uuid) to service_role;
revoke all on function public.set_cosmetic_holo(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.set_cosmetic_holo(uuid, text, boolean) to service_role;
