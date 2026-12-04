# 2026-12-03 — Invite to watch / Invite to spectate buttons

Sixth stacked `feat/live-room` PR. Owner: an obvious button on the Friends list and the DM to invite friends to watch
my game, and while spectating, to invite them to the game I watch.

- Built on the existing invite kind `spectate` (R-FRIENDS-MENU-02): `friends_invite` already accepts any well-formed
  `live:<game>` (the Live list is public) and a room's signed proof for `versus:` / `duos:`, so inviting to a game I am
  WATCHING needs **no server change**. One pending invite per friend and the hub rate limit are the server's.
- `inviteWatch.ts` (pure: target, hide-when-in-game, label) + `inviteWatchTarget.ts` (the live read) + a gold button in
  `FriendActions` (the dock row and the chat header both use it). Friends-only parties are never offered.
- Proposed (not built): the invite as a CARD inside the DM thread with live round / phase and "This game has ended"
  (needs a new hub DM message kind with a plain-text fallback for older clients), and the in-game bubble for an invite.
