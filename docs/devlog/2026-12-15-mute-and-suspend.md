# Mute and suspend (R-MOD-SANCTION-01)

**Owner ask (2026-12-15):** "build the ban and mute tools". The terms say an account can be suspended and Apple
expects reports to be acted on, but a moderator could only mark a report reviewed and reset a name.

**Owner choices:** a suspended account "Cannot sign in at all"; lengths "1 day, 7 days, 30 days, permanent"; the
player is told "That it happened, until when, and how to appeal".

## How it works

One table, `moderation.sanctions`, and ONE writer of the two places a sanction takes effect
(`moderation.sanction_sync`, in `supabase/migrations/2027-01-07-moderation-sanctions.sql`):

- **Suspend** writes `auth.users.banned_until`, Supabase Auth's own ban. Sign-in, code verify and session renewal
  are refused by Auth itself, so no game code has to remember to check.
- **Mute** writes `auth.users.raw_app_meta_data.muted_until`, which rides inside every sign-in token as
  `app_metadata.muted_until`. Permanent is stored as the year 2999.

Where a mute is refused:

| Surface | Where | When it takes effect |
|---|---|---|
| Direct messages | trigger `dm_mute_guard` on `direct_messages` | at once |
| Publishing a guide | `supabase/functions/guide-write` (reads the live account) | at once |
| Lobby chat | Versus Worker, from the token it already verifies (`auth.ts` `tokenMuted`, `MUTED_HEADER`) | next token, up to an hour, or the next reconnect |

Lobby chat reads the token on purpose: a database read per chat message on the Worker is the cost we avoid.

**What the player sees** (`packages/ui/src/moderation/`): the lobby chat box and a refused message say "You are muted
until <date>. Questions: <support address>". A suspended account cannot sign in, so the device falls back to a guest;
`remoteBoards.ts` keeps the old refresh token and asks `suspension_notice`, which answers only to the holder of that
token, and `SuspendedNotice` says so once on the main menu.

**Dashboard:** every reported-player card and account search result shows what is in force, with Mute, Suspend and
Lift. A sanction always goes through a confirm step with the length picker.

## To go live (owner steps)

1. `npm run db:apply -- supabase/migrations/2027-01-07-moderation-sanctions.sql` (dry run, then `--yes`).
2. Deploy the `guide-write` Edge Function.
3. A release: the game, the Versus Worker and the dashboard.

Before step 1 the dashboard buttons answer with an error and nothing else changes.

## Known limits

- An open session survives a suspension until its token runs out (up to an hour).
- A muted player can still set names (the name filter and Reset name cover those) and edit an already-public guide.
- A suspended person can start again as a new guest.
- Never run against a real Supabase Auth: the SQL is executed in PGlite with a stand-in `auth` schema. The first
  real suspension should be watched (a test account, then lift it).
- A JS gotcha hit while writing this: `String.replace(a, textContainingSql)` mangles `$$` and `$'`. Use a
  function replacer or split/join when the replacement is SQL.
