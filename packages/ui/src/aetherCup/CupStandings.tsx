/**
 * THE AETHER CUP STANDINGS on the Leaderboard (owner 2026-12-02; R-CUP-05). Shaped over four owner review rounds toward
 * an AAA ladder (Riot / Blizzard / Snap):
 *
 *   BANNER   the Cup, the week's dates, a live countdown and a thin week-progress bar; your points, rank and prize band.
 *            The scoring rule sits behind one info mark (the game's own hover tip, never a native tooltip).
 *   LIST     one continuous, compact list at the banner's full width. A row: the rank (gold / silver / bronze numerals for
 *            places 1 to 3, ties share them), a small crisp circular portrait, the name with the title under it, the
 *            player's chosen portrait as soft art in a fixed zone that never sits under text or numbers, then Points (the
 *            hero number) and Games (muted).
 *   BANDS    each prize band is a bracket in the page margin beside its rows (the band group's own child, so it spans
 *            exactly them); its name and prize are STICKY inside the band, so they stay in view while it scrolls.
 *   YOU      your row is lit in place with a breathing glow (opacity of a static shadow). While it is off screen, a bar
 *            pinned to the foot of the list shows your standing; pressing it scrolls smoothly to your row.
 *
 * The server ranks (ties tie up), bands and pays; this lays out its answer. Static paint; one-shot entrances under 300 ms;
 * the only loops are transform / opacity. One layout-free IntersectionObserver watches your row; the clock re-renders the
 * banner's countdown alone, once a second.
 */
import { FadeImg } from '../FadeImg';
import { memo, useEffect, useRef, useState } from 'react';
import type { CupStandingRow } from '@game/progression';
import { avatarSrc } from '../art';
import { AetherIcon } from '../progression/AetherIcon';
import { PhButton, PhEmpty, PhSection } from '../partyHome/kit';
import { displayHandle, useGame } from '../store';
import { TitleBadge } from '../titles/TitleBadge';
import { SAMPLE_ME_ID, reloadCupStandings, useCupStandings } from './cupRemote';
import { CUP_RULE_TIP, aetherText, bandById, clockText, opensText, weekRangeText } from './cupText';
import './aetherCup.css';

const shown = (h: string): string => h.replace(/#\d+$/, '');

/** The countdown, ticking each second on its own (only this span re-renders). */
function LiveClock({ to }: { to: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  return <b className="cupb-clock">{clockText(to - now)}</b>;
}

/** The week's progress: elapsed over the whole week, as one scaled bar (transform only), refreshed each minute. */
function WeekBar({ from, to }: { from: number; to: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(id); }, []);
  const f = Math.max(0, Math.min(1, (now - from) / Math.max(1, to - from)));
  return (
    <span className="cupb-progress" role="meter" aria-label="Week progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f * 100)}>
      <span style={{ transform: `scaleX(${f})` }} />
    </span>
  );
}

/** A player's chosen portrait (yours always, from your live pick; others through "Show opponent cosmetics"). */
function usePortrait(r: Pick<CupStandingRow, 'avatar'>, mine: boolean, showOpp: boolean): string | undefined {
  const live = useGame((st) => st.playerAvatar);
  return avatarSrc(mine ? (live ?? r.avatar) : showOpp ? r.avatar : null);
}

const Row = memo(function Row({ r, mine, showOpp, i, rowRef }: { r: CupStandingRow; mine: boolean; showOpp: boolean; i: number; rowRef?: (el: HTMLDivElement | null) => void }) {
  const handle = displayHandle(r.author, r.discriminator ?? undefined, r.userId);
  const art = usePortrait(r, mine, showOpp);
  const podium = r.rank <= 3 ? ` p${r.rank}` : '';
  return (
    <div role="row" ref={rowRef} className={`cupb-row${podium}${mine ? ' me' : ''}`} data-rank={r.rank} style={i < 12 ? { animationDelay: `${i * 16}ms` } : undefined}
      aria-label={`Rank ${r.rank}. ${handle}. ${r.points} points, ${r.games} games`}>
      {art && <FadeImg className="cupb-art" src={art} alt="" draggable={false} decoding="sync" loading="lazy" />}
      <span className="cupb-place">{r.rank}</span>
      <span className="cupb-face">{art && <FadeImg src={art} alt="" draggable={false} decoding="sync" loading="lazy" />}</span>
      <span className="cupb-who">
        <span className="cupb-name">{shown(handle)}</span>
        <TitleBadge id={mine || showOpp ? r.titleId : null} className="cupb-rowtitle" />
      </span>
      <b className="cupb-pts">{r.points}</b>
      <span className="cupb-games">{r.games}</span>
    </div>
  );
});

/** The rows, grouped into consecutive runs of one band (the server's order, so a group is always contiguous). */
function bandGroups(rows: readonly CupStandingRow[]): { bandId: string | null; rows: CupStandingRow[] }[] {
  const out: { bandId: string | null; rows: CupStandingRow[] }[] = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    if (last && last.bandId === r.bandId) last.rows.push(r);
    else out.push({ bandId: r.bandId, rows: [r] });
  }
  return out;
}

/** Is your row on screen? One IntersectionObserver (no layout reads); true when there is no row to watch. */
function useOnScreen(el: HTMLElement | null): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (!el || typeof IntersectionObserver === 'undefined') { setOn(!!el); return; }
    const io = new IntersectionObserver(([e]) => setOn(!!e?.isIntersecting), { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, [el]);
  return on;
}

export function CupStandings({ myId, showOpp }: { myId: string | null; showOpp: boolean }) {
  const s = useCupStandings();
  const [meEl, setMeEl] = useState<HTMLDivElement | null>(null);
  const meOn = useOnScreen(meEl);
  const livePick = useGame((st) => st.playerAvatar);
  const myRef = useRef(setMeEl);
  if (s === undefined) return <PhEmpty title="Loading the Aether Cup" />;
  if (s === null) return (
    <PhSection className="phl-off">
      <PhEmpty title="The Aether Cup is not available right now" action={<PhButton variant="plate" onClick={reloadCupStandings}>Retry</PhButton>} />
    </PhSection>
  );

  const live = s.week.live;
  const isMe = (r: CupStandingRow): boolean => (!!myId && r.userId === myId) || r.userId === SAMPLE_ME_ID;
  const meShown = s.rows.some(isMe);
  const myBand = bandById(s, s.me?.bandId);
  const showPin = !!s.me && (!meShown || !meOn);
  const myArt = avatarSrc(livePick ?? s.rows.find(isMe)?.avatar ?? null);
  const toMe = (): void => { meEl?.scrollIntoView({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  let i = 0;

  return (
    <div className="cupb">
      <div className={`cupb-hero${live ? '' : ' between'}`}>
        <span className="cup-sheen" aria-hidden="true" />
        <span className="cup-crest" aria-hidden="true"><AetherIcon className="cup-crystal" /></span>
        <span className="cupb-title">
          <span className="cupb-namerow">
            <span className="cup-name">Aether Cup</span>
            <button type="button" className="cupb-info gtip" data-tip={CUP_RULE_TIP} aria-label={`How the Cup scores. ${CUP_RULE_TIP}`}>i</button>
          </span>
          <span className="cupb-sub">
            {weekRangeText(s.week.startsAt, s.week.endsAt)}
            <span className="cupb-dot" aria-hidden="true" />
            {live ? <><LiveClock to={s.week.endsAt} /> left</> : <>Opens {opensText(s.week.nextStartsAt)}</>}
          </span>
          {live && <WeekBar from={s.week.startsAt} to={s.week.endsAt} />}
        </span>
        <span className="cupb-me" role="group" aria-label="Your standing">
          <span className="cupb-mefact"><b className="cup-num gold">{s.me?.points ?? 0}</b><small>Points</small></span>
          <span className="cupb-mefact"><b className="cup-num">{s.me ? `#${s.me.rank}` : '-'}</b><small>{s.me ? `Of ${s.players}` : 'Rank'}</small></span>
          {myBand
            ? <span className={`cupb-mefact b-${myBand.id}`}><span className="cup-band"><span className="cup-bandname">{myBand.label}</span><span className="cup-prize"><AetherIcon />{aetherText(myBand.aether)}</span></span></span>
            : <span className="cupb-mefact"><small>Play a game to join</small></span>}
        </span>
      </div>

      {s.rows.length === 0 ? (
        <PhEmpty title="No one has played this week yet" />
      ) : (
        <div className="cupb-list" role="table" aria-label="Aether Cup standings">
          <div className="cupb-head" role="row"><span>#</span><span /><span>Player</span><span className="r">Points</span><span className="r">Games</span></div>
          {bandGroups(s.rows).map((g, gi) => {
            const b = bandById(s, g.bandId);
            return (
              <div key={`${g.bandId}-${gi}`} className={`cupb-group${b ? ` b-${b.id}` : ''}`} role="rowgroup" aria-label={b ? `${b.label}, ${b.aether} Aether` : undefined}>
                {b && (
                  <span className="cupb-gutter" aria-hidden="true">
                    <span className="cupb-bracket" />
                    <span className="cupb-tag">
                      <span className="cupb-tagname">{b.label}</span>
                      <span className="cup-prize"><AetherIcon />{aetherText(b.aether)}</span>
                    </span>
                  </span>
                )}
                {g.rows.map((r) => {
                  const mine = isMe(r);
                  return <Row key={r.userId} r={r} mine={mine} showOpp={showOpp} i={i++} rowRef={mine ? myRef.current : undefined} />;
                })}
              </div>
            );
          })}
          {showPin && s.me && (
            <div className="cupb-pinwrap">
              <button type="button" className={`cupb-pin${myBand ? ` b-${myBand.id}` : ''}`} onClick={meShown ? toMe : undefined} disabled={!meShown}
                aria-label={meShown ? `You are rank ${s.me.rank} with ${s.me.points} points. Jump to your row` : `You are rank ${s.me.rank} with ${s.me.points} points`}>
                <span className="cupb-place">{s.me.rank}</span>
                <span className="cupb-face">{myArt && <FadeImg src={myArt} alt="" draggable={false} decoding="sync" />}</span>
                <span className="cupb-pinwho">
                  <span className="cupb-pinyou">You</span>
                  {myBand && <span className="cupb-pinband"><span className="cupb-tagname">{myBand.label}</span><span className="cup-prize"><AetherIcon />{aetherText(myBand.aether)}</span></span>}
                  {meShown && <span className="cupb-jump" aria-hidden="true">Jump to you<span className="cup-chev">›</span></span>}
                </span>
                <b className="cupb-pts">{s.me.points}</b>
                <span className="cupb-games">{s.me.games}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
