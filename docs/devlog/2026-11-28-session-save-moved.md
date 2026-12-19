# 2026-11-28 — A resumed session game is never "moved to another device"

**Report (tester Rooks, Discord):** he left a ranked game to play an in-house Versus game, pressed Continue, "played a few
rounds then it essentially errored out. Told me there was a newer version available ... took me back to ... when I left
the ranked game. Tried to play again from there then it did it again a round later."

**What he saw:** `CloudMovedModal` ("Your game moved / You continued this game on another device ... [Load the newer game]").

**Cause (three parts, one lineage split):**
- A SESSION game's per-round save is held by its Durable Object on the hub, which answers the row's OLD revision and writes
  `saved_runs` only on park / quiet / stale, under the client's device id. Continue's claim goes to Supabase directly and
  bumps the revision past the session. The session's next write was refused, `sessionCore.flushed` set `moved`, and `save`
  refused every later save of that run forever, so every resume ended with the modal at the next shop start. "Load the newer
  game" adopted the row, which still held the save from when he left (claims never carry a save).
- Leaving to the title sends the live link's `end` (abandoned), which was permanent: the resumed game could never publish
  again, so the session read the player as gone and wrote each save a minute after it arrived. The lease then trailed the
  row by one and the tab-return check (`movedElsewhere`) reported a "move" written by this very device.
- The title (`decideAtTitle`) adopts any row whose revision differs, even an older save this device wrote.

**Fix (R-SESSION-SAVE-MOVED-01):**
- Client (`cloudSave.ts`): a row of the same run last written by THIS device is ours (revision taken, never reported), on the
  upload, the claim and the tab-return check (generalises R-PHONE-RESUME-01's lost-answer case; bounded to 3 retries in a
  row). A session game's claim is followed at once by a save to the session, so it learns the claimed revision. The title
  pushes the local save instead of adopting an own-device copy that is further behind (`saveProgress`: round, +0.5 in combat).
- Hub worker (`sessionCore.ts`): a refused write whose row is the same run and the same device takes that revision and stays
  dirty (written again); a `moved` mark clears once the client saves at or past its revision. `liveCore.reopenAbandoned` +
  `GameSession.reopensAbandoned`: the owner may reopen an abandoned-ended game the session has not seen finish.
- Telemetry: every "Your game moved" screen is reported to `client_crash_reports` with kind `cloud_moved` (same device / same
  run / revisions / round / session game; no ids).

**Shipping:** client and hub ship independently. Client alone stops the false modal on tab return, avoids the claim/session
split, and stops the title rollback. The hub deploy (`npm run hub:deploy -w @game/versus-cf`) is needed to un-stick a game
already marked moved and to make a resumed game live again.

**Not done:** `sessionCore.flushed` still marks a save that arrived while a flush was in flight as clean (one save not written
until the next one); separate fix.
