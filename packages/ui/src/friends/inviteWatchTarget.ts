/**
 * INVITE TO WATCH, the live read (R-FRIENDS-INVITE-WATCH-01): which game a friend would be invited to watch right now,
 * from the stores (my presence's watchable game, the live game I watch, the Versus room I watch from the stands). The
 * rules are pure in `inviteWatch.ts`.
 */
import { useGame } from '../store';
import { useLiveWatch } from '../live/liveWatch';
import { useSpectate } from '../versus/spectate';
import { mySeat, useVersus } from '../versus/versusStore';
import { versusRoomRef } from '../versus/versusRemote';
import { mySpectateTarget } from './friendsStore';
import { watchInviteTargetOf, type WatchInviteTarget } from './inviteWatch';

/** The target now (null: nothing to invite to). Each store's selector returns the same small string, so a row
 *  re-renders only when the target (or its kind) actually changes. */
export function useWatchInviteTarget(): WatchInviteTarget | null {
  useGame(targetKey);
  useLiveWatch(targetKey);
  useSpectate(targetKey);
  useVersus(targetKey);
  return keyToTarget(targetKey());
}

function current(): WatchInviteTarget | null {
  const watching = useSpectate.getState().active;
  const live = watching ? useLiveWatch.getState().game?.game_id ?? null : null;
  const v = useVersus.getState();
  const room = v.room && v.room.status === 'in_game' && !mySeat() ? v.room : null;
  return watchInviteTargetOf({
    myGame: mySpectateTarget(),
    watchingLive: live,
    watchingRoom: room ? { ref: versusRoomRef(room), duos: room.options?.mode === 'ranked_duos', friendsOnly: !!room.friends_only } : null,
  });
}
const targetKey = (): string => { const t = current(); return t ? `${t.mine ? 'm' : 'w'}|${t.target}` : ''; };
const keyToTarget = (k: string): WatchInviteTarget | null => (k ? { mine: k[0] === 'm', target: k.slice(2) } : null);
