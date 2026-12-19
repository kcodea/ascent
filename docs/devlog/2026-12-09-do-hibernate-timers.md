# 2026-12-09: Durable Objects no longer held awake by leftover timers (R-CF-HIBERNATE-01)

**Why.** Backend review ahead of the Steam playtest. Cloudflare analytics showed 106 object-hours awake in 30 days for
about 8 weekly players: FriendHub 50 h, GameSession 27 h, LiveDirectory 13.5 h, PoolMirror 6 h. Duration is billed only
while an object runs or cannot hibernate, and a scheduled `setTimeout` blocks hibernation.

**Cause found.** Three `Promise.race([work, setTimeout(...)])` deadlines never cleared their timer, so the object stayed
non-hibernatable for the whole deadline even when the work answered in milliseconds:

- `hub.ts` `fanOut`: 3 s after every presence change (every phase change of every game).
- `liveDirectory.ts` rank lookup: 2.5 s.
- `liveHost.ts` `finish`: 4 s.

**Fix.** `core/raceTimeout.ts` clears the timer when the work settles. A source scan in `raceTimeout.test.ts` fails if a
Durable Object file calls `setTimeout`/`setInterval` directly again.

**Not changed.** The 60 s dead-socket sweep, presence mirror cadence and every protocol constant. No player-visible
behaviour changes.

**Still to measure.** This is the confirmed leak, not proof it is all 106 hours. GameSession's time may be real work
(1.35 M pushed messages). Re-read `durableObjectsPeriodicGroups` by namespace a week after the hub and Versus Worker are
redeployed and compare.

**Same review, no code:** the 409 inline replays already copied to Storage were cleared from `run_telemetry`
(`maint.run_telemetry_clear_copied_replays`, then `vacuum full`): database 405 MB to 278 MB. `pool_mirror_version` now
runs in about 140 ms (the 1.25 s average predates the rolling window), so it was left alone. Lobby opponent reads already
come from the pool mirror (`/session/config` enabled).
