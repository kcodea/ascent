/**
 * LIVE GAMES (owner-approved 2026-10-15; every game since 2026-10-28, R-LIVE-ALL-GAMES-01: lobby games of every kind, Versus
 * 1v1 / Group / Duos and Ranked Duos, on both hosts): games being played right now, best rank first (medal and
 * division, then points, then rating), each with the player's portrait in their frame and skin, name, hero, rank crest,
 * round and watchers, and a Watch button. A ladder page like Recent Games (the menu sidebar, the `lb-` rows and
 * buttons); one page of 30 at a time with Next / Previous. Refreshed every 10 s while open (the shared live room listing,
 * R-LIVE-ROOM-POLL-01). The shell's page is the broadcast hub (R-LIVE-ROOM-LIST-01, `LiveGamesPh`).
 *
 * THE GAME AT A GLANCE (owner 2026-10-29: "give live games the same granularity that friends show"; R-LIVE-STATUS-01):
 * each row's middle shows the mode, then what a friend's row shows, drawn by the friends' own `FriendGame` from the same
 * `FriendGameStatus` (`liveGameStatusOf`): the step ("Round 6 · Fighting Ann", "Picking a hero", "Finished 3rd"), the
 * place, Health + Armor and tier, and a Ranked Duos teammate. No second formatter.
 */
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { MenuSidebar, SidebarHost } from '../MenuSidebar';
import { refuseInGame } from '../gameMenuParts';
import { remoteEnabled } from '../remoteBoards';
import { sfx } from '../sfx';
import { useGame } from '../store';
import { liveRemote, type LiveGameRow } from './liveRemote';
import { liveRoomReachable, useLiveRoom, useLiveRoomLease } from './liveRoomStore';
import { hotCards } from './liveRoom';
import { setSpectatorPrefs } from './spectatorPrefs';
import { useLiveWatch } from './liveWatch';
import { watchGame } from '../friends/friendsGo';
import { liveWatchTargetOf } from './liveTargets';
import './live.css';
import { useShowOpponentCosmetics } from '../cosmetics/opponentCosmetics';

const LiveGamesPh = lazy(() => import('../partyHome/pages/LiveGamesPh').then((m) => ({ default: m.LiveGamesPh })));

export function LiveGames(): JSX.Element | null {
  const show = useGame((s) => s.showLiveGames);
  const goTo = useGame((s) => s.goTo);
  const showOpp = useShowOpponentCosmetics();
  const error = useLiveWatch((s) => s.error);
  // THE LIVE ROOM (R-LIVE-ROOM-POLL-01): the first page comes from the shared listing (the same poll the watch screen's
  // rail reads); only a page past it (See all) is read here.
  useLiveRoomLease(show && liveRoomReachable());
  const room = useLiveRoom();
  const [page, setPage] = useState(0);
  const [extraRows, setExtraRows] = useState<LiveGameRow[] | null>(null);
  const [joining, setJoining] = useState<string | null>(null);
  const failed = room.failed;
  const featured = useMemo(() => room.rows?.find((r) => r.game_id === room.featured?.gameId) ?? null, [room.rows, room.featured]);
  const hot = useMemo(() => (room.rows ? hotCards(room.rows, room.events, room.featured?.gameId ?? null, room.at) : []), [room.rows, room.events, room.featured, room.at]);

  useEffect(() => {
    if (!show || page === 0 || !remoteEnabled()) return undefined;
    let live = true;
    setExtraRows(null);
    liveRemote.list(page).then((r) => { if (live) setExtraRows(r); }).catch(() => { if (live) setExtraRows([]); });
    return () => { live = false; };
  }, [show, page]);

  if (!show) return null;
  const watch = (r: LiveGameRow): void => {
    if (joining) return;
    if (refuseInGame()) return; // never from inside a game (R-ESC-SIDEBAR-01)
    sfx.pulse();
    setJoining(r.game_id);
    // A Versus match or a Ranked Duos team (R-RANKED-DUOS-PARTY-01) watches its room from the stands, on its own host;
    // a lobby game opens the live watch screen. The one watch path, shared with a friend's Watch (R-WATCH-ENTERS-01).
    void watchGame(liveWatchTargetOf(r.game_id), r).then(() => setJoining(null));
  };

  const turnPage = (next: number): void => { if (next === page) return; sfx.pulse(); setPage(next); };
  // AUTO-DIRECTOR (R-SPECTATE-PREFS-01): watch the featured game and keep following the hottest one.
  const autoDirector = (r: LiveGameRow): void => { setSpectatorPrefs({ autoFollow: true }); watch(r); };
  return (
      <SidebarHost className="lbpage lvp-page">
        <MenuSidebar current="live" />
        <Suspense fallback={null}>
          <LiveGamesPh offline={!liveRoomReachable()} rows={room.rows} total={room.total} failed={failed} error={error} featured={featured} hot={hot}
            extra={page > 0 ? { page, rows: extraRows } : null} joining={joining} showOpp={showOpp}
            onWatch={watch} onAutoDirector={autoDirector} onPage={turnPage} onRecent={() => { sfx.pulse(); goTo('recent'); }} onPlay={() => { sfx.pulse(); goTo('menu'); }} />
        </Suspense>
      </SidebarHost>
  );
}
