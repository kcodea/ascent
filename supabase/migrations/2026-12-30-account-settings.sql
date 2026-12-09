-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- SETTINGS THAT FOLLOW THE ACCOUNT  (2026-12-08, R-SETTINGS-SYNC-01)
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- Player feedback, relayed by the owner 2026-12-08: "I play on different computers and my settings don't save
-- between computers. I turned on spectator messages on one computer but then it didn't carry over to this
-- computer." Owner: "can we write the settings to a table in supabase?" ... "Yes, build it".
--
-- ONE row per SIGNED-IN account: a small map of setting id -> { "v": value, "t": when it was last changed, in
-- milliseconds }. The client (packages/ui/src/settingsSync) sends the settings it has changed and gets the merged
-- map back in the same call:
--   sync_account_settings(p_changes) : for each setting sent, the NEWER change wins (the greater "t"); a setting
--                                      the caller did not send keeps its stored value. Returns the whole map.
--                                      An empty p_changes only reads.
-- So two computers that each changed a different setting both keep their change, and a setting changed on both
-- takes the most recent one. A "t" from a clock running ahead is capped at the server's time plus one minute, so
-- one wrong clock cannot pin a setting for good.
--
-- Guests (anonymous accounts) are refused: their account lives on one device. The client reads its own row
-- through RLS and writes only through the function. IDEMPOTENT: safe to re-run.

create table if not exists public.account_settings (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  settings   jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.account_settings enable row level security;

drop policy if exists "read own account settings" on public.account_settings;
create policy "read own account settings" on public.account_settings
  for select to authenticated using (auth.uid() = user_id);

-- Reads only, and only for signed-in roles. Writes go through the function (no insert/update/delete grant).
revoke all on public.account_settings from public, anon, authenticated;
grant select on public.account_settings to authenticated;

create or replace function public.sync_account_settings(p_changes jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid    uuid := auth.uid();
  cur    jsonb;
  merged jsonb;
  k      text;
  e      jsonb;
  t      numeric;
  have   numeric;
  n      int := 0;
  -- the newest "t" a caller may claim: the server's clock plus one minute
  cap    numeric := floor(extract(epoch from clock_timestamp()) * 1000) + 60000;
begin
  if uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    return jsonb_build_object('status', 'refused');
  end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' or pg_column_size(p_changes) > 32768 then
    raise exception 'bad_arguments';
  end if;

  -- A first write makes the row before it is locked, so two computers saving at once merge instead of one
  -- replacing the other.
  if p_changes <> '{}'::jsonb then
    insert into public.account_settings (user_id) values (uid) on conflict (user_id) do nothing;
  end if;
  select settings into cur from public.account_settings where user_id = uid for update;
  cur := coalesce(cur, '{}'::jsonb);
  merged := cur;

  for k, e in select key, value from jsonb_each(p_changes) loop
    n := n + 1;
    if n > 100 then raise exception 'bad_arguments'; end if;
    -- A malformed entry is skipped, never stored.
    if k !~ '^[a-z][A-Za-z0-9_.]{0,47}$' or jsonb_typeof(e) <> 'object' or not (e ? 'v')
       or jsonb_typeof(e -> 't') is distinct from 'number' then
      continue;
    end if;
    t := least(floor((e ->> 't')::numeric), cap);
    if t < 1 then continue; end if;
    have := case when jsonb_typeof(merged -> k -> 't') = 'number' then (merged -> k ->> 't')::numeric else 0 end;
    if t > have then
      merged := jsonb_set(merged, array[k], jsonb_build_object('v', e -> 'v', 't', t), true);
    end if;
  end loop;

  if merged is distinct from cur then
    if (select count(*) from jsonb_object_keys(merged)) > 200 then raise exception 'bad_arguments'; end if;
    update public.account_settings set settings = merged, updated_at = now() where user_id = uid;
  end if;
  return jsonb_build_object('status', 'ok', 'settings', merged);
end $$;

revoke all on function public.sync_account_settings(jsonb) from public, anon, authenticated;
grant execute on function public.sync_account_settings(jsonb) to authenticated;
