/**
 * INVITE TO WATCH (owner 2026-12-03: "allow players to invite their friends to watch their games with an obvious button
 * on the friends list and dm if they're in a game, and have it show that if they're in a spectate as well to invite them
 * to spectate a game"; R-FRIENDS-INVITE-WATCH-01). The game a friend would be invited to watch, and how the button reads:
 *
 *   - PLAYING a watchable game (the same gate as my presence's Watch, `mySpectateTarget`): "Invite to watch", my game.
 *   - WATCHING a live lobby game: "Invite to spectate", the game I am watching (`live:<game>`), so friends watch together.
 *   - WATCHING a Versus or Ranked Duos match from the stands: the same, its room (`versus:` / `duos:`), unless the room is
 *     for its host's friends only (a private party): never offered there.
 *   - Anything else (menus, a replay, the tutorial, a sandbox, God Mode): nothing.
 *
 * It is the existing friend invite kind 'spectate' (friends_invite: friends only, not blocked, online, one pending invite
 * per friend, rate limited; a Cloudflare room signs its own target). The friend's Accept goes through the one watch path.
 */
import type { SentInvite } from './friendsRemote';

export interface WatchInviteTarget { target: string; mine: boolean }

/** Pure: the target from what I am doing. */
export function watchInviteTargetOf(s: {
  myGame: string | null;
  watchingLive: string | null;
  watchingRoom: { ref: string; duos: boolean; friendsOnly: boolean } | null;
}): WatchInviteTarget | null {
  if (s.myGame) return { target: s.myGame, mine: true };
  if (s.watchingLive) return { target: `live:${s.watchingLive}`, mine: false };
  if (s.watchingRoom && !s.watchingRoom.friendsOnly) return { target: `${s.watchingRoom.duos ? 'duos' : 'versus'}:${s.watchingRoom.ref}`, mine: false };
  return null;
}

/** The friend is already in (or watching) that game: no button. Pure. */
export function friendInTarget(f: { watchId?: string | null }, t: WatchInviteTarget): boolean {
  if (!f.watchId) return false;
  const id = t.target.replace(/^(live|versus|duos):/, '');
  return f.watchId === id;
}

/** The button's word for this friend, from my last invite to them for this game. Pure. */
export function watchInviteLabel(t: WatchInviteTarget, sent: Pick<SentInvite, 'status'> | null | undefined): string {
  if (sent?.status === 'pending') return 'Invited';
  if (sent?.status === 'accepted') return 'Watching';
  if (sent?.status === 'declined') return 'Declined';
  return t.mine ? 'Invite to watch' : 'Invite to spectate';
}
