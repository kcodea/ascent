# Report a player (R-PLAYER-REPORT-01)

2026-12-14. Owner: "build the report a player feature". Both app stores expect a way to report a player wherever one
is shown; until now only a message (DM, lobby chat) or a guide could be reported.

## Owner decisions

- Reasons: offensive name / abusive chat or behaviour / cheating / something else, plus an optional note.
- Where: everywhere a player has a card or a menu.
- Guests: signed-in players only (a guest who opens the window is told to sign in).

## What was built

- **SQL** `supabase/migrations/2027-01-05-player-reports.sql`: `moderation.player_reports`, `public.player_report`
  (one open report per reporter per player, 20 a day, never yourself), the queue's `players` list,
  `moderation_review_player_report`, a 180-day prune. Both player columns cascade from `auth.users`, so account
  erasure needs no change.
- **Game** `packages/ui/src/report/`: one window (`ReportPlayerHost`, mounted in Game.tsx so it works in a run and
  out of one) opened by `openReportPlayer`. Entry points: Career header, friend menu (above Remove friend and Block),
  party card menu, Versus room seat menu, a pinned lobby scout card.
- **Dashboard** `apps/dash`: player report cards in the Reports list with Mark reviewed and Reset name.

## Non-obvious

- A lobby seat stores only a run key. `seatOwnerId` resolves it through `playerRunByKey`, so the link shows only
  while the session's pool holds that run AND the run carries its owner. Bots, hybrids and authored seats never do.
- The report stores the name the reporter SAW and the profile name the server read: a lobby tile can show an older
  name than the profile has now.
- `moderation.log`'s action check was widened (`log_action_check` dropped and re-added).
- The window wraps PhDialog in `.ph-tokens` because a run has no party-home shell to supply the kit's variables.

## Not done

- No ban or mute exists; the only action is Reset name.
- Live Games rows, in-match Versus cards and spectator plates have no Report player.
- Blocking a stranger is still only possible from a friend request.
- Lobby chat reports are still not shown on the dashboard (pre-existing gap).

Apply: `npm run db:apply -- supabase/migrations/2027-01-05-player-reports.sql` (dry run), then `--yes`.
