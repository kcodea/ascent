# 2026-12-08 — Settings follow the account (R-SETTINGS-SYNC-01)

Player feedback relayed by Mike: "I play on different computers and my settings don't save between computers. I turned
on spectator messages on one computer but then it didn't carry over." Every setting was a localStorage key on one
device. Now a list of them is mirrored to one row per signed-in account.

**Server** (`supabase/migrations/2026-12-30-account-settings.sql`, NOT RUN YET: the owner runs it in Supabase). Table
`account_settings (user_id, settings jsonb)`, the map being `id -> { v, t }` where `t` is when the setting was last
changed (ms). One function, `sync_account_settings(p_changes)`: merges per setting by the greater `t`, returns the
whole map; an empty call only reads. Guests refused. A claimed `t` is capped at the server clock + 1 minute.

**Client** (`packages/ui/src/settingsSync/`).
- `settingsSync.ts`: the engine. No setting module was edited to report changes. A setting is listed as
  `{ id, def, get, set, parse }` and a change is FOUND by comparing `get()` with the last look. The look runs 2 s after
  a `pointerup` / `keyup` (one timer, never reset while armed), on tab hide and once at startup. No polling.
- `syncedSettings.ts`: the list (audio, Game, Cosmetics, Social, Spectating). Three more that live in the game store
  (combat speed, auto-ramp, opponent cosmetics) are listed in `store.ts`.
- Feature-detected like cloud saves: `absent` (SQL not run) switches it off for the session.

**Decisions worth knowing.**
- Per-setting last-change-wins, not whole-row: two computers that changed different settings both keep their change.
- First sight of a device: a setting at its default has `t = 0` (the account wins); one already off its default gets
  `t = 1` (`SEED_T`), so it fills a setting the account lacks and loses to any real change. Two old computers with
  different pre-existing values each keep their own until one is changed (a tie never applies).
- NOT synced, on purpose: the Video tab, key bindings, the per-person mute lists, the Live Games rail being open.
  The emote menu was already the account's (progression loadout).
- `def` in the list must equal a fresh install's value; `syncedSettings.test.ts` checks every one against the real
  modules on an empty localStorage.

**Verified.** `settingsSync.test.ts` (the engine vs. a fake server with the SQL's rule), `syncedSettings.test.ts`
(the real list), `accountSettings.db.test.ts` (the migration on PGlite: merge, cap, refusals, RLS, grants). The db test
caught a real bug before it shipped: `jsonb_typeof(x) <> 'number'` is NULL for a missing key, so an entry with no `t`
was stored at the cap time; it is `is distinct from` now.

**Follow-ups.** The in-game Esc menu's audio sliders copy the levels when it opens, so a sync that lands while it is
open shows on its next open (the Settings page re-reads at once). Key bindings could be added to the list if wanted.
