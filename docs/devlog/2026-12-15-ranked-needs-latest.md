# Ranked needs the newest version (R-RANKED-LATEST-01)

**Owner (2026-12-15):** "we need to make sure players are playing on the newest version. can we have it so they cannot
play ranked if they are on an older version? any current games can continue until complete, but after that all ranked
shoudl be unavailable until updated".

- `packages/ui/src/latestVersion.ts`: the running game reads the newest PUBLISHED release from GitHub's public API
  (open to any origin, no sign-in) on the home screen, on return to view, and every 10 minutes.
- START on Ranked and Ranked Duos is disabled with a line naming the version and how to update on that platform.
- Why the game asks, not the shell: the PC app checks for updates only at launch, so a game left open never knew.
- Why GitHub, not the Workers: the Workers deploy about half an hour BEFORE the release is downloadable. A release is
  on the feed only once published, so nobody is locked with nothing to update to.

## Limits

- Client-side only. The rating upload still accepts any version; server enforcement would be a follow-up.
- Fails open: a blocked or rate-limited feed (60 asks an hour per network address) never locks.
- The PC app still needs a restart to fetch the update; the lock line says so.
