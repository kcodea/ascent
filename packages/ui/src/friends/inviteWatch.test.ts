/**
 * INVITE TO WATCH (R-FRIENDS-INVITE-WATCH-01): what the button invites to in each state (playing, watching a live game,
 * watching a Versus / Duos match, a private party, nothing), when it hides (the friend is already in that game), and how
 * it reads after an invite.
 */
import { describe, expect, it } from 'vitest';
import { friendInTarget, watchInviteLabel, watchInviteTargetOf } from './inviteWatch';

describe('the target', () => {
  it('my own watchable game first: Invite to watch', () => {
    const t = watchInviteTargetOf({ myGame: 'live:run-1', watchingLive: 'g9', watchingRoom: null });
    expect(t).toEqual({ target: 'live:run-1', mine: true });
    expect(watchInviteLabel(t!, null)).toBe('Invite to watch');
  });
  it('watching a live game: Invite to spectate THAT game', () => {
    const t = watchInviteTargetOf({ myGame: null, watchingLive: 'g9', watchingRoom: null });
    expect(t).toEqual({ target: 'live:g9', mine: false });
    expect(watchInviteLabel(t!, null)).toBe('Invite to spectate');
  });
  it('watching a Versus or Ranked Duos match from the stands; never a friends-only party', () => {
    expect(watchInviteTargetOf({ myGame: null, watchingLive: null, watchingRoom: { ref: 'cf:abc', duos: false, friendsOnly: false } })).toEqual({ target: 'versus:cf:abc', mine: false });
    expect(watchInviteTargetOf({ myGame: null, watchingLive: null, watchingRoom: { ref: 'cf:abc', duos: true, friendsOnly: false } })).toEqual({ target: 'duos:cf:abc', mine: false });
    expect(watchInviteTargetOf({ myGame: null, watchingLive: null, watchingRoom: { ref: 'cf:abc', duos: true, friendsOnly: true } })).toBeNull();
  });
  it('on the menus (or a replay, the tutorial, a sandbox): nothing', () => {
    expect(watchInviteTargetOf({ myGame: null, watchingLive: null, watchingRoom: null })).toBeNull();
  });
});

describe('the button', () => {
  it('hides for a friend already in (or watching) that game', () => {
    const t = { target: 'live:g9', mine: false };
    expect(friendInTarget({ watchId: 'g9' }, t)).toBe(true);
    expect(friendInTarget({ watchId: 'other' }, t)).toBe(false);
    expect(friendInTarget({ watchId: null }, t)).toBe(false);
    expect(friendInTarget({ watchId: 'cf:abc' }, { target: 'versus:cf:abc', mine: false })).toBe(true);
  });
  it('reads Invited / Watching / Declined after an invite to this game', () => {
    const t = { target: 'live:g9', mine: true };
    expect(watchInviteLabel(t, { status: 'pending' })).toBe('Invited');
    expect(watchInviteLabel(t, { status: 'accepted' })).toBe('Watching');
    expect(watchInviteLabel(t, { status: 'declined' })).toBe('Declined');
    expect(watchInviteLabel(t, { status: 'expired' })).toBe('Invite to watch');
  });
});
