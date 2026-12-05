/**
 * THE SPECTATOR'S END NOTICE (owner 2026-10-24, R-SPECTATE-END-01): the end gate opens on the menu with this over it.
 * The watched player's place in the end screen's numeral and the line the watch screen showed at a game's end, then the
 * Account XP panel for watching it (the post-game one, `ProgressionPostgame`, once its settlement answers; nothing when
 * it earned none). Continue closes it. All existing pieces: `.vsveil`, `.vspanel`, `.endplace-num`, `.vsplate`.
 *
 * WATCH NEXT (owner 2026-12-03, R-SPECTATE-WATCHNEXT-01): when another live game is on, the notice offers it (the
 * featured game, else the hottest one; never the game that just ended, never a full one). With "Auto-follow the hottest
 * game" on, it counts down and goes there by itself; Continue (or Stay) stops it.
 *
 * WHERE IT OPENS (owner 2026-12-04, R-SPECTATE-END-04): a live lobby game's end opens on the Live Games page; with
 * Auto-follow on and a game to go to there is no notice at all (the switch's cut goes straight there, liveWatch.ts).
 */
import { useEffect, useMemo, useState } from 'react';
import { sfx } from '../sfx';
import { placementText } from '../rank/rankFormat';
import { ProgressionPostgame } from '../progression/ProgressionPostgame';
import { dismissSpectatorEnd, useSpectatorEnd } from './spectatorEnd';
import { useLiveRoom, useLiveRoomLease, liveRoomReachable } from './liveRoomStore';
import { watchNextOf } from './liveRoom';
import { liveNameOf } from './liveTargets';
import { shortStep } from './liveRoomText';
import { switchLiveGame } from './liveSwitch';
import { useSpectatorPrefs } from './spectatorPrefs';
import '../versus/versus.css';
import './live.css';
import './livePopup.css';

/** Seconds before Auto-follow goes on to the next game. */
export const WATCH_NEXT_COUNTDOWN_S = 8;

export function SpectatorEndNotice(): JSX.Element | null {
  const notice = useSpectatorEnd((s) => s.notice);
  useLiveRoomLease(!!notice && liveRoomReachable());
  const rows = useLiveRoom((s) => s.rows);
  const featured = useLiveRoom((s) => s.featured);
  const autoFollow = useSpectatorPrefs((s) => s.autoFollow);
  const director = useSpectatorPrefs((s) => s.director);
  const next = useMemo(() => (notice && rows ? watchNextOf(rows, featured, notice.target ?? null, autoFollow ? director : null) : null), [notice, rows, featured, autoFollow, director]);
  const [left, setLeft] = useState<number | null>(null);
  const [stopped, setStopped] = useState(false);
  const nextId = next?.game_id ?? null;
  // The countdown (Auto-follow only): one tick a second, stopped by Stay / Continue.
  useEffect(() => {
    if (!notice || !nextId || !autoFollow || stopped) { setLeft(null); return undefined; }
    setLeft(WATCH_NEXT_COUNTDOWN_S);
    const id = window.setInterval(() => setLeft((n) => (n == null ? n : n - 1)), 1000);
    return () => window.clearInterval(id);
  }, [notice, nextId, autoFollow, stopped]);
  const go = (): void => {
    if (!next) return;
    sfx.pulse();
    dismissSpectatorEnd();
    void switchLiveGame(next);
  };
  useEffect(() => { if (left === 0) go(); }, [left]);
  useEffect(() => { if (!notice) setStopped(false); }, [notice]);
  if (!notice) return null;
  return (
    <div className="vsveil lvend lvend-menu" role="dialog" aria-label="The game has ended">
      <div className="vspanel">
        <div className="endplace"><span className="endplace-num">{notice.placement ? placementText(notice.placement) : 'Finished'}</span></div>
        <div className="lvend-sub">{notice.name}</div>
        {notice.xpKey && <div className="lvend-xp"><ProgressionPostgame localKey={notice.xpKey} active /></div>}
        {next && (
          <div className="lvend-next">
            <span className="lvend-nextk">{left != null ? `Next in ${left}` : 'Next'}</span>
            <span className="lvend-nextn">{liveNameOf(next)}</span>
            <span className="lvend-nexts">{shortStep(next)}</span>
          </div>
        )}
        <div className="vspanel-actions">
          {next && <button type="button" className="vsplate lvend-go" onClick={go} aria-label={`Watch ${liveNameOf(next)}`}>Watch</button>}
          {left != null && <button type="button" className="vsplate" onClick={() => { sfx.tick(); setStopped(true); }}>Stay</button>}
          <button type="button" className="vsplate" onClick={() => { sfx.pulse(); setStopped(true); dismissSpectatorEnd(); }}>Continue</button>
        </div>
      </div>
    </div>
  );
}
