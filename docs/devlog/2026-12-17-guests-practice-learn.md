# Guests play Practice and Learn only (2026-12-17)

Owner decision (R-GUEST-MODES-01), replacing open guest play. Full removal was considered; Practice and Learn stay open to
guests so a new player, or a store reviewer, can try the game with no login.

- **Client:** `guestModes.ts` decides; the home's START reads "Sign in" on the other modes, and the store's start functions and
  the Versus seats check again. A build with no backend, and a device holding an account's session it could not renew
  (offline), are not limited.
- **Server:** `submit-rating` and the game session's `rate` answer a guest 403 `sign_in_required`. The client already treats
  403 as retryable, so a guest's unfinished ranked game stays queued and settles after the in-place upgrade.
- **Not enforced on the Versus Worker:** the dev test bots play as anonymous accounts, and the Worker cannot tell them from a
  guest. The limit there is the client's.
- **Sign in after sign out:** the panel called `updateUser` with no session and failed until a restart. With no stored
  session it now sends a plain sign-in code.
- **Existing guest ranks** stay on the leaderboard; nothing was deleted.
- **Open:** how an app store reviewer signs in (emailed codes only). See `docs/store/README.md`.
