/**
 * THE AETHER CUP STANDINGS on the Leaderboard (owner 2026-12-02; R-CUP-05). Owner review round 2: "Clean up the text ...
 * Make the breakpoints brackets on the side instead of broken into chunks."
 *
 *   BANNER   the Cup, this week's dates, the time left; your points, rank and prize band. The scoring rule sits behind one
 *            small info mark (the game's own hover tip, never a native tooltip).
 *   LIST     one continuous list at the banner's full width (owner round 3: "the leaderboard looks ugly being indented
 *            like that"). Each row is the Recent Games / Career history row (gameView.tsx's `.phk-row.rgp-item`: the plate,
 *            the hero art fading across it, the band edge, the type), with the player's chosen portrait as the art and their title under the name (owner round 4). Each
 *            prize band is marked by a thin bracket line just outside the rows' left edge, spanning its rows (it belongs to
 *            the band's group, so it always spans exactly them), and its label + prize ride the band's first row. Your row
 *            is lit; below the rows shown, your standing is pinned at the foot.
 *
 * The server ranks (ties tie up), bands and pays; this lays out its answer. Static paint; one-shot entrances; the crest's
 * float and the banner's sweep are transform / opacity loops.
 */
import { useEffect, useState, type ReactNode } from 'react';
import type { CupStandingRow } from '@game/progression';
import { AetherIcon } from '../progression/AetherIcon';
import { PhButton, PhEmpty, PhSection } from '../partyHome/kit';
import { avatarSrc } from '../art';
import { displayHandle, useGame } from '../store';
import { TitleBadge } from '../titles/TitleBadge';
import { SAMPLE_ME_ID, reloadCupStandings, useCupStandings } from './cupRemote';
import { CUP_RULE_TIP, aetherText, bandById, opensText, timeLeftText, weekRangeText } from './cupText';
import '../partyHome/pages/gamesPages.css';
import './aetherCup.css';

const shown = (h: string): string => h.replace(/#\d+$/, '');

function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(id); }, []);
  return now;
}

function Row({ r, mine, showOpp, tag }: { r: CupStandingRow; mine: boolean; showOpp: boolean; tag: ReactNode }) {
  const handle = displayHandle(r.author, r.discriminator ?? undefined, r.userId);
  // Owner round 4: the PLAYER'S chosen portrait is the fading art (yours always; others through "Show opponent cosmetics",
  // the rule every other screen follows), never a hero, and the title they wear sits under the name.
  return (
    <div role="row" className={`phk-row rgp-item cupb-row${mine ? ' sel me' : ''}`} data-rank={r.rank}
      aria-label={`Rank ${r.rank}. ${handle}. ${r.points} points, ${r.games} games`}>
      <CupPortrait r={r} mine={mine} showOpp={showOpp} />
      <span className="rgp-ord cupb-place">{r.rank}</span>
      <span className="phk-rowwho">
        <span className="phk-rowtitle cupb-name">{shown(handle)}</span>
        <TitleBadge id={mine || showOpp ? r.titleId : null} className="cupb-title" />
      </span>
      {tag}
      <b className="cupb-pts">{r.points}</b>
      <span className="cupb-games">{r.games}</span>
    </div>
  );
}

/** The row's fading art: the player's chosen portrait. Your own reads your live pick (it may be newer than the read). A
 *  player with no portrait (or one hidden by the cosmetics switch) shows the plate alone, never a stand-in hero. */
function CupPortrait({ r, mine, showOpp }: { r: CupStandingRow; mine: boolean; showOpp: boolean }) {
  const live = useGame((st) => st.playerAvatar);
  const art = avatarSrc(mine ? (live ?? r.avatar) : showOpp ? r.avatar : null);
  return art ? <img className="phk-rowart rgp-itemart cupb-portrait" src={art} alt="" draggable={false} decoding="async" loading="lazy" /> : null;
}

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

export function CupStandings({ myId, showOpp }: { myId: string | null; showOpp: boolean }) {
  const s = useCupStandings();
  const now = useMinuteClock();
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
            {live ? <><b>{timeLeftText(s.week.endsAt - now)}</b> left</> : <>Opens {opensText(s.week.nextStartsAt)}</>}
          </span>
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
          <div className="cupb-head" role="row"><span>#</span><span>Player</span><span className="r">Points</span><span className="r">Games</span></div>
          {bandGroups(s.rows).map((g, gi) => {
            const b = bandById(s, g.bandId);
            const tag = b ? <span className={`cupb-tag b-${b.id}`}><span className="cup-bandname">{b.label}</span><span className="cup-prize"><AetherIcon />{aetherText(b.aether)}</span></span> : null;
            return (
              <div key={`${g.bandId}-${gi}`} className={`cupb-group${b ? ` b-${b.id}` : ''}`} role="rowgroup" aria-label={b ? `${b.label}, ${b.aether} Aether` : undefined}>
                <span className="cupb-bracket" aria-hidden="true" />
                {g.rows.map((r, i) => <Row key={r.userId} r={r} mine={isMe(r)} showOpp={showOpp} tag={i === 0 ? tag : <span className="cupb-tag none" />} />)}
              </div>
            );
          })}
          {!meShown && s.me && (
            <div className={`cupb-group cupb-pin${myBand ? ` b-${myBand.id}` : ''}`} role="note" aria-label="Your standing">
              <div className="phk-row rgp-item cupb-row sel me">
                <span className="rgp-ord cupb-place">{s.me.rank}</span>
                <span className="phk-rowwho"><span className="phk-rowtitle">You</span></span>
                {myBand ? <span className={`cupb-tag b-${myBand.id}`}><span className="cup-bandname">{myBand.label}</span><span className="cup-prize"><AetherIcon />{aetherText(myBand.aether)}</span></span> : <span className="cupb-tag none" />}
                <b className="cupb-pts">{s.me.points}</b>
                <span className="cupb-games">{s.me.games}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
