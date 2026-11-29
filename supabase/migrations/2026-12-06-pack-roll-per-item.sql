-- THE PACK ROLL, VERSION 3: EVERY ITEM OF THE ROLLED RARITY EQUALLY LIKELY (owner 2026-11-29: "ok lets do it", after
-- the lone Common card plate 8 Bit Storm turned up in nearly every pack; R-PROG-PACK-17). Mirror of `drawCard` in
-- packages/progression/src/packRoll.ts.
--
-- Version 2 picked a CATEGORY at equal odds first, then an item inside it, so a category with one item at a rarity
-- handed that item out far more often (8 Bit Storm: 9% of every card, about 165 times a given Common minion skin).
-- Now: 1) the rarity (unchanged: the Standard odds, the floor, the fall-back), 2) the item: `floor(p_u2 * n)` over every
-- item of that rarity in the pool, in id order. `p_u3` and `p_cats` are kept (unused) so the signature, the 15 draws
-- and `progression_pack_roll` stay as they are. `open_pack` is 2026-12-01-packs.sql's body with only the stored roll
-- version raised to 3 (PACK_ROLL_VERSION).
--
-- IDEMPOTENT (create or replace keeps every grant and revoke). Run AFTER 2026-12-01-packs.sql. A pack opened from the
-- moment it runs rolls the new way; packs already opened keep their cards and their roll_version 2.

create or replace function public.progression_pack_draw(
  p_ids text[], p_rars text[], p_cats text[], p_u1 double precision, p_u2 double precision, p_u3 double precision,
  p_odds int[], p_floor int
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

  -- the item: equal odds among EVERY item of that rarity, in id order (no category step since roll version 3)
  select array_agg(x.i order by x.o) into v_items
    from unnest(p_ids, p_rars) with ordinality as x(i, r, o)
    where x.r = c_rarities[v_r];
  return v_items[floor(p_u2 * cardinality(v_items))::int + 1];
end;
$$;

create or replace function public.open_pack(p_user uuid, p_pack_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c_roll_version constant int := 3;   -- PACK_ROLL_VERSION (packEconomy.ts): 3 = every item of the rarity equally likely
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
