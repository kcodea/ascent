-- 2026-12-17  Take the eight Versus tables out of the Realtime publication.
--
-- Versus moved to Cloudflare rooms: no client subscribes to a Supabase Realtime channel any more (no `.channel(` or
-- `postgres_changes` in packages/, apps/ or workers/ at this commit). The tables stayed in `supabase_realtime`, so every
-- write to them was still decoded and offered to Realtime for nobody. This only stops that broadcast. No table, row,
-- grant or policy changes.
--
-- ROLLBACK (per table):  alter publication supabase_realtime add table public.<name>;
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  foreach t in array array['versus_rooms', 'versus_members', 'versus_matches', 'versus_rounds',
                           'versus_group_matches', 'versus_group_rounds', 'versus_group_teams', 'versus_duos_passes'] loop
    if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime drop table public.%I', t);
    end if;
  end loop;
end $$;
