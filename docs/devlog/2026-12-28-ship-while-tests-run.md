# 2026-12-28: Ship builds while the tests run, and stops asking for a database line

Rules R-SHIP-PARALLEL-01 and R-SHIP-KEY-01. Second of the three ship speedups (the first is `2026-12-28-faster-ci.md`).

Before: ship refused until `verify` was green, then deployed, usually paused for a Supabase line, and only then built for about 14
minutes. Now it can start right after the last merge, and publishes when the tests and the build are both green.

- **What may go early** (`earlyStart`): a Versus Worker for a new content revision, because no build talks to it yet. A Worker already live,
  and the friends hub, are what players are on, so they wait for green. When the hub changed too, everything waits: a new Worker needs the
  new hub first.
- **The build needs a live Worker** (its smoke test calls it), so an unknown Worker state also waits.
- **Red tests** cancel the build. Nothing is published; a draft that already exists stays unpublished.
- **The database line** came from a new random key per Worker. The database only checks that a key's sha256 is listed, so one key works for
  all of them: `npm run versus:key` makes it once per computer. Ship looks the hash up and pauses when it is missing or cannot be checked.
- **`shipFlow.test.ts`** runs the real `ship.mjs` in a throwaway repo with GitHub, Cloudflare and npm answered by a stub, and checks what
  happened before and after green. A real ship with the new order has not run yet.
