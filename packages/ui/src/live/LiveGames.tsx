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
import { getHero, rankLabel } from '@game/sim';
import { Icon } from '../Icon';
import { MenuMedal } from '../menuIcons';
import { LbHeroFrame } from '../LadderBits';
import { MenuSidebar, SidebarHost } from '../MenuSidebar';
import { refuseInGame } from '../gameMenuParts';
import { RankCrest } from '../rank/RankBar';
import { remoteEnabled } from '../remoteBoards';
import { sfx } from '../sfx';
import { frameIdOf } from '../portraitFrame/PortraitFrame';
import { heroPortrait, opponentSkins } from '../skins/skins';
import { useGame } from '../store';
import { LIVE_PAGE, liveRemote, type LiveGameRow } from './liveRemote';
import { liveRoomReachable, useLiveRoom, useLiveRoomLease } from './liveRoomStore';
import { hotCards } from './liveRoom';
import { setSpectatorPrefs } from './spectatorPrefs';
import { useLiveWatch } from './liveWatch';
import { watchGame } from '../friends/friendsGo';
import { liveGameStatusOf, liveModeLabel, liveNameOf, liveWatchTargetOf } from './liveTargets';
import { FriendGame } from '../friends/friendBits';
import { usePartyHome } from '../partyHome/partyHomeFlag';
import './live.css';
import { useShowOpponentCosmetics } from '../cosmetics/opponentCosmetics';

/** THE PARTY HOME's version of this page (DEV switch "Party home (prototype)", owner 2026-11-02): the same reads and Watch
 *  path, drawn with the shell kit under the top nav. Lazy and null in production, so the shipped bundle never carries it. */
const LiveGamesPh = lazy(() => import('../partyHome/pages/LiveGamesPh').then((m) => ({ default: m.LiveGamesPh })));

export function LiveGames(): JSX.Element | null {
  const show = useGame((s) => s.showLiveGames);
  const goTo = useGame((s) => s.goTo);
  const showOpp = useShowOpponentCosmetics();
  const error = useLiveWatch((s) => s.error);
  const shell = usePartyHome();
  // THE LIVE ROOM (R-LIVE-ROOM-POLL-01): the first page comes from the shared listing (the same poll the watch screen's
  // rail reads); only a page past it (See all) is read here.
  useLiveRoomLease(show && liveRoomReachable());
  const room = useLiveRoom();
  const [page, setPage] = useState(0);
  const [extraRows, setExtraRows] = useState<LiveGameRow[] | null>(null);
  const [joining, setJoining] = useState<string | null>(null);
  const failed = room.failed;
  const rows = page === 0 ? room.rows : extraRows;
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
  if (shell && LiveGamesPh) {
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
  return (
    <SidebarHost className="lbpage lb-ladder lv-page">
      <MenuSidebar current="live" />
      <div className="lbtopbar">
        <div className="lbtitle">
          <MenuMedal name="live" />
          <div>
            <div className="esch disp">Live Games</div>
            <div className="lbsub">Games being played right now. Watch any of them live.</div>
          </div>
        </div>
      </div>
      {error && <div className="lv-error" role="alert">{error}</div>}
      <div className="lbscroll">
        {!remoteEnabled() ? (
          <div className="lbempty lb-state"><Icon name="gear" /><div>Live games unavailable. No backend configured.</div></div>
        ) : rows === null ? (
          <div className="lbempty lb-state loading"><span className="lb-spin" aria-hidden /><div>{failed ? 'Live games are not available right now.' : 'Finding live games…'}</div></div>
        ) : rows.length === 0 ? (
          <div className="lbempty lb-state">
            <Icon name="sword" />
            <div>{page > 0 ? 'No more live games.' : 'No games are being played right now.'}</div>
            {/* Not a dead end (2026-10-16 audit): the finished games are one press away. */}
            {page === 0 && <div className="lb-state-sub">Check back soon, or watch a finished game.</div>}
            {page === 0 && <button type="button" className="lb-btn pressable lv-torecent" onClick={() => { sfx.pulse(); goTo('recent'); }}><Icon name="clock" />Recent Games</button>}
          </div>
        ) : (
          <div className="lb-rows lv-list">
            {rows.map((r) => {
              const skins = opponentSkins(showOpp, r.cosmetics);
              const hero = getHero(r.hero_id);
              const label = liveModeLabel(r);
              const room = liveWatchTargetOf(r.game_id).kind === 'room';
              const status = liveGameStatusOf(r);
              // A room's portrait is its first seat's hero; the name line is already the players. A lobby game names its hero.
              const sub = room || r.phase === 'hero' ? null : hero?.name ?? null;
              return (
                <div key={r.game_id} className="lb-row lv-row">
                  <div className="lb-row-hero">
                    <LbHeroFrame heroId={r.hero_id} art={heroPortrait(r.hero_id, skins)} frameId={frameIdOf(skins)} />
                    <div className="lb-row-name">{liveNameOf(r)}</div>
                    {sub && <div className="lb-row-herosub">{sub}</div>}
                  </div>
                  <div className="lv-rank">
                    <RankCrest divisionIndex={r.division_index} size="row" />
                    <div className="lv-rank-label">{rankLabel({ divisionIndex: r.division_index, points: r.rank_points })}</div>
                    <div className="lv-rating">{r.rating} rating</div>
                  </div>
                  <div className="lv-game">
                    <div className="lv-mode">{label ?? 'Ranked'}</div>
                    {/* The friends' own line (the portrait is the row's, so the small one is left out). */}
                    <FriendGame game={status.hero ? { ...status, hero: null } : status} />
                    {/* The friends' detail lines: the players (a long Versus line is cut on the name), the teammate. */}
                    {room && status.vs && <div className="fr-gamevs lv-mate">{status.vs}</div>}
                    {status.mate && <div className="fr-gamevs lv-mate">{`Teammate: ${status.mate}`}</div>}
                  </div>
                  <div className="lb-row-outcome lv-state">
                    {r.phase !== 'end' && <div className="lv-watchers"><Icon name="eye" />{r.spectators} watching</div>}
                    <button type="button" className="lb-btn lb-watch pressable" disabled={joining !== null || r.phase === 'end' || r.spectators >= 20}
                      onClick={() => watch(r)} aria-label={`Watch ${liveNameOf(r)}`}>
                      {joining === r.game_id ? 'Joining…' : r.spectators >= 20 ? 'Full' : 'Watch'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {rows !== null && (page > 0 || rows.length === LIVE_PAGE) && (
          <div className="lv-pager">
            <button type="button" className="lb-btn pressable" disabled={page === 0} onClick={() => turnPage(Math.max(0, page - 1))}>Previous</button>
            <button type="button" className="lb-btn pressable" disabled={rows.length < LIVE_PAGE} onClick={() => turnPage(page + 1)}>Next</button>
          </div>
        )}
      </div>
    </SidebarHost>
  );
}
