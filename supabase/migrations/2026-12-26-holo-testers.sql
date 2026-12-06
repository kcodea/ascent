-- HOLOGRAPHIC TESTERS (owner 2026-12-06: "can we not increase the odds to 100% on a dev server for now? then once we are
-- good, we reduce back to 1%"; R-PROG-PACK-38). There is one server, and `holoPermille` is one number for every player,
-- so raising it to test the holographic pull would hand every player holographic versions. This file lets NAMED
-- ACCOUNTS always find one, and changes nothing for anyone else.
--
-- 1. `pack_holo_testers`: the accounts that always find a holographic version. Row level security is on with no
--    policy, so only the service role (and the SQL editor) reads or writes it.
-- 2. `open_pack`: 2026-12-23-holo-skins.sql's body, with one change. For a tester the five holographic draws it hands
--    the roll are all 0 instead of random. The roll itself (`progression_pack_roll_holo`) is untouched: it is still a
--    pure function of its draws, so its TypeScript mirror (packRoll.ts) and the parity tests are unaffected.
--
-- WHAT A TESTER GETS. Every card of a pack that is a duplicate minion skin whose holographic version they do not have
-- yet comes as that version. The roll's other rules hold: a new skin is never holographic, each skin's version is found
-- once, and with `holoPermille` 0 (holographic drops off) a tester finds none either. Their packs are real packs: they
-- cost the same and the versions they find are theirs.
--
-- ADD AN ACCOUNT (by its sign-in email), and take it off again:
--   insert into public.pack_holo_testers (user_id, note)
--     select id, 'testing the holographic pull' from auth.users where email = 'you@example.com'
--     on conflict (user_id) do nothing;
--   delete from public.pack_holo_testers where user_id = (select id from auth.users where email = 'you@example.com');
-- GIVE A TESTER A SKIN'S VERSION BACK TO FIND AGAIN:
--   delete from public.player_cosmetic_holos where user_id = (select id from auth.users where email = 'you@example.com');
--
-- Run AFTER 2026-12-23-holo-skins.sql. IDEMPOTENT. IF THAT FILE (OR AN OLDER FILE THAT DEFINES `open_pack`) IS EVER
-- RE-RUN, RUN THIS FILE AGAIN AFTER IT: each puts back an `open_pack` that ignores the list.

create table if not exists public.pack_holo_testers (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  note     text,
  added_at timestamptz not null default now()
);
alter table public.pack_holo_testers enable row level security;
revoke all on table public.pack_holo_testers from public, anon, authenticated;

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
  v_tester  boolean;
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

  v_tester := exists (select 1 from public.pack_holo_testers t where t.user_id = p_user);
  v_cards := public.progression_pack_roll_holo(p_user, v_pack.look_kind, v_pack.look_id, v_pack.floor_rarity,
    array(select random() from generate_series(1, 15)),
    -- A HOLOGRAPHIC TESTER (R-PROG-PACK-38): their five holographic draws are all 0, the lowest a draw can be, so every
    -- card that CAN be holographic is, at any chance above 0. Everyone else keeps five random draws.
    array(select case when v_tester then 0::double precision else random() end from generate_series(1, 5)));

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

revoke all on function public.open_pack(uuid, uuid) from public, anon, authenticated;
grant execute on function public.open_pack(uuid, uuid) to service_role;
