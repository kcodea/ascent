# Account deletion: replays and the hub record are erased too (R-ACCOUNT-DELETE-02)

2026-12-14. Owner: "Erase them" (a deleted player's replays), and confirmed snapshots stay.

**What changed.** The purge now clears the replay from the player's kept game rows and queues the id; the friends
hub's cron drains the queue hourly, removing the files in Storage and its own `hub:<userId>` record.

**Why the hub does it.** SQL must not delete Storage objects (the file is orphaned) and cannot reach Cloudflare.
The repo has no database-to-HTTP caller, and the hub already has a cron and a key-gated line into Supabase. So no
Edge Function, no service role, no new secret. Storage's policy only opens a folder that is on the queue, which is
why the publishable key is enough.

**Found on the way.** live `run_telemetry` and `practice_games` keep their rows on delete (set null), and a
`replay_path` embeds the user id: that pointer was an id left behind. Also: `skipped || 'literal'` in the first
purge is read as an array literal and failed on a database missing `duo_runs`; fixed in the new file.

**Not proven.** The real Storage API under the new policies. See the design note,
docs/design/2026-12-13-account-deletion.md.
