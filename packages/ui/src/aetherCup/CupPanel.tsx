/**
 * THE AETHER CUP PANEL on the mode screen's Ranked tab (owner 2026-12-02, Part 4; R-CUP-06): the line under the tabs that
 * Part 1 emptied. One navy rail strip in the party home's language, trimmed in owner review round 2 to four things: the
 * Cup's name, the time left, your rank with its prize band and Aether, and a press through to the full standings.
 *
 * MOTION (performance is the north star): a one-shot entrance (the plate unfolds, the facts follow), the crystal's slow
 * float and one light sweep every few seconds, all transform / opacity on their own layers. When your points went up
 * since you last looked, your rank pops once and a "+N" (the points gained) rises off it. The countdown re-renders once a minute. Nothing
 * reads layout.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import type { CupStandings } from '@game/progression';
import { AetherIcon } from '../progression/AetherIcon';
import { sfx } from '../sfx';
import { useGame } from '../store';
import { requestLeaderboardBoard } from './cupNav';
import { useCupStandings } from './cupRemote';
import { aetherText, bandById, nudgeText, opensText, timeLeftText } from './cupText';
import './aetherCup.css';

/** The clock, a minute at a time (the panel shows minutes at most). */
function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

const SEEN_KEY = 'ascent.cup.seen';
/** Points gained since this machine last showed the panel, for this week (0 on a new week or a first look). */
function usePointsGain(s: CupStandings | null | undefined): number {
  const week = s?.week.weekId ?? null;
  const pts = s?.me?.points ?? null;
  const gain = useMemo(() => {
    if (!week || pts === null) return 0;
    try {
      const prev = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null') as { week?: string; points?: number } | null;
      return prev && prev.week === week && typeof prev.points === 'number' && pts > prev.points ? pts - prev.points : 0;
    } catch { return 0; }
  }, [week, pts]);
  useEffect(() => {
    if (!week || pts === null) return;
    try { localStorage.setItem(SEEN_KEY, JSON.stringify({ week, points: pts })); } catch { /* a convenience only */ }
  }, [week, pts]);
  return gain;
}

export function openCupStandings(): void {
  sfx.pulse();
  requestLeaderboardBoard('cup');
  useGame.getState().goTo('rankings');
}

export const CupPanel = memo(function CupPanel({ compact }: { compact?: boolean }) {
  const s = useCupStandings();
  const now = useMinuteClock();
  const gain = usePointsGain(s);
  if (s === undefined) return <div className="cup-panel cup-wait" aria-hidden="true" />;
  if (s === null) return null; // no backend or a failed read: the line stays empty, as before the Cup

  const live = s.week.live;
  const band = bandById(s, s.me?.bandId);
  // Owner round 3 ("make it a bit cleaner/more minimal"): no capsule, no boxed button. A small gem and the name, one quiet
  // line (your rank, band and prize), the time left, and Standings as a text link. It sits under the tabs, never over the card.
  return (
    <div className={`cup-panel${compact ? ' compact' : ''}${live ? '' : ' between'}`} role="group" aria-label="Aether Cup">
      <AetherIcon className="cup-gem" />
      <span className="cup-name">Aether Cup</span>
      <span className="cup-line">
        {s.me ? (
          <>
            <b className={`cup-rank${gain > 0 ? ' pop' : ''}`}>
              #{s.me.rank}
              {gain > 0 && <span className="cup-gain" aria-hidden="true">+{gain}</span>}
            </b>
            {band && <><span className="cup-sep" aria-hidden="true" /><span className={`cup-bandword b-${band.id}`}>{band.label}</span>
              <span className="cup-sep" aria-hidden="true" /><span className="cup-prize"><AetherIcon />{aetherText(band.aether)}</span></>}
          </>
        ) : <span className="cup-quiet">{nudgeText(s)}</span>}
      </span>
      <span className="cup-left">{live ? `${timeLeftText(s.week.endsAt - now)} left` : `Opens ${opensText(s.week.nextStartsAt)}`}</span>
      <button type="button" className="cup-go" onClick={openCupStandings} aria-label="See the full Aether Cup standings">
        Standings<span className="cup-chev" aria-hidden="true">›</span>
      </button>
    </div>
  );
});
