# 2026-12-09: the pool mirror and session health checks actually run (R-OPS-HEALTH-06)

**Found** while verifying a migration in the pre-Steam backend review: `npm run health` printed
`n/a pool.whole / pool.draw / session.flush: the hub does not advertise ...`. The live hub has served the opponent pool
from its mirror and flushed games through the session since 2026-10-31 (`/pool/status` ready, 500 runs;
`/session/config` enabled), but `HUB_CAPS` was a fixed list that never gained `pool_mirror` or `session`, and
`PoolMirror` never got the `digest(params)` the check calls. So the mirror was never compared with Supabase.

**Built.**
- `PoolMirrorCore.digestRuns(params)`: every held run by id, or the seeded keys draw in draw order.
- `PoolMirror.digest(params)`: `poolDigestOf` over those, after at most one sync a minute (the route needs no sign-in).
- `hubCapsOf(env)`: `pool_mirror` when the hub persists and has a POOL binding, `session` when the switch is also on.
  `/health`, `/ops/pool-digest` and the cron use it.

**After the next hub deploy** the 06:17 UTC run records real `pool.whole`, `pool.draw` and `session.flush` rows. A first
`fail` there is the check doing its job, not a regression: read its detail (missing / stale / byteDrift run ids).
Note `db:drift` currently reports live `pool_runs__pick` / `pool_runs_sample` older than the repo's last definition
(`2026-12-16-unranked-free-for-all.sql` not applied): if the hub is deployed from main before that file is applied,
`pool.draw` may differ for that reason.

**Same review:** `2026-11-09-security-reads-need-session.sql` applied (ledger row 133): the large shared tables and the
pool / histogram RPCs now need a session. `packages/tools/src/balance/corpus.ts` read boards with the bare public key and
no longer can.
