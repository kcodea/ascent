# 2026-12-04 — Command Rail (desktop menus, Concept C)

Desktop menus get a slim rail on the right edge under the top nav (`PhRail.tsx`, mounted once by `PhSteadyNav` when not
compact): MODE (home only, when a mode panel exists), FRIENDS (online count), CHAT (unread), ALERTS (requests + open
invites), SETTINGS (opens the existing Settings page). Rules R-PH-RAIL-01/02/03.

**State.** `usePhShell` gains `rail` (the open drawer) and `homeDock` (set by PartyHome on desktop when the home is on
screen). `railShown` folds the docked default; `pressRail` toggles (docked: the lit button or the default returns to
the mode, so the home's panel never closes). `setHomeDock` resets `rail` whenever docking flips, so a drawer swapped on
the home never carries onto a page.

**Home.** The existing side panel is the drawer. PartyHome renders the mode options or `RailBody` (Friends/Chat/Alerts)
inside it, reusing its ghost-clone side slide (260 ms for a rail swap). No reflow: the panel stays 368 wide; the stage
gives up the rail's 80px.

**Pages.** `.phr-drawer` overlays over `.phr-dim`; closes on the lit button, Escape (capture listener, yields to the
FriendMenu), press on the dim, or `usePhLayer`. One-shot transform/opacity motion only (`phr-in`/`phr-out`/`phr-swapin`);
nothing loops, no layout reads. Rows are `memo`'d.

**Drawers** (`PhSocial.tsx`): Friends (self card with Name#tag copy, party strip with `+` slots → shellStore
`invite.pick`, add/search field, groups In your party / In a game / Online / Offline folded, hover actions Message /
Spectate / Invite, right-click FriendMenu), Requests tab, Chat (newest first → `openDm`), Alerts (requests + invites).
Every existing state kept: guest, offline build, loading, empty, Versus room, demo.

**Mode drawer restyle** (`PhModeDrawer.tsx` + `.phr-mode` in `rail.css`): gold label + hairline sections, segmented
sub-mode control, ModeCard (emblem, desc, Rated/Solo/Team facts from partyModes), RankCard (RankBar row + CupPanel),
plate rows for every option.

**Desktop bottom-left box** removed (Settings/Friends icon buttons and the old PhFriends drawer render only when
compact). Dev Tools stay in DEV. Phone untouched.

**Not done (needs a server):** a Recent tab (no recent-players data), Join on a friend's Versus room (presence carries
no room ref).

Verified: `phRail.test.tsx` (open/close/swap, Escape, press outside, badges, docked default, desktop box gone, phone box
kept, guest), partyHome UI-rules test now scans the new files; headless captures at 1920x1080, 2560x1440 and a phone.
