/**
 * THE LEADERBOARD ON THE APP SHELL (party home prototype, DEV only; owner 2026-11-02: "really sleek looking ... take a
 * lot of inspiration from valorant's menus"). Rankings.tsx keeps the reads (the ladder, the skins, your rank); while the
 * party home switch is on it hands them here, laid out like Valorant's leaderboard in the shell's language:
 *
 *   HEADER   the shared PhPage head: the season's name as the eyebrow ("Season 0 - Pre Alpha"), LEADERBOARD, Solo | Duos tabs (with Versus on), the count.
 *   PODIUM   the top three as tall cards (2nd, 1st, 3rd): the player's portrait fading into the navy, the podium metal
 *            place box, name + title + favourite hero, then the rank crest, MMR and games across the foot.
 *   TABLE    the rest as rail rows: place, a portrait slice, name + title + hero, the rank crest + name + bar, MMR, games.
 *            Your row wears the gold edge and is scrolled into view once; when you are not on the board, your standing
 *            is pinned at the foot.
 *   DUOS     the same table for teams: both players' portraits, the team name, the pair, rank, games.
 *
 * Every row still opens that player's Career (the whole row is the button). Static paint; one scroll on land, no layout
 * reads per frame; small portraits use the phone thumbnails (`heroThumb`).
 */
import { FadeImg } from '../../../FadeImg';
import { useEffect, useRef, type ReactNode } from 'react';
import type { RunCosmeticSnapshot } from '@game/progression';
import { avatarSrc, heroThumb } from '../../../art';
import { RANK_SEASON_NAME } from '@game/sim';
import { MenuSidebar, SidebarHost } from '../../../MenuSidebar';
import { MenuMedal, type MenuMedalName } from '../../../menuIcons';
import { RankCrest, RankBar } from '../../../rank/RankBar';
import { rankLabel, scalarCaption } from '../../../rank/rankFormat';
import { rankPositionOf, type RankPosition } from '../../../rank/types';
import type { RankedRow } from '../../../Rankings';
import { heroPortrait, opponentSkins } from '../../../skins/skins';
import { useSocial } from '../../../socialCache';
import { displayHandle } from '../../../store';
import { TitleBadge } from '../../../titles/TitleBadge';
import { DUOS_RANKINGS_KEY, duosTeamLabel, loadDuosRankings } from '../../../versus/DuosBoards';
import type { DuosLeaderboardRow, DuosPlayerCard } from '../../../versus/versusRemote';
import { PhButton, PhEmpty, PhPage, PhSection, PhSegmented, PhTabs } from '../../kit';
import { CupStandings } from '../../../aetherCup/CupStandings';
import './phLeaderboard.css';

/** One name format across the pages (Recent Games shows "Orangez"): the #tag stays in the row's accessible label. */
export const shownName = (handle: string): string => handle.replace(/#\d+$/, '');

/** Ranked's two boards, and the weekly Aether Cup (owner 2026-12-02). */
export type PhBoard = 'solo' | 'duos' | 'cup';

export interface PhLeaderboardProps {
  rows: RankedRow[] | null;
  rowsShown: number;
  remote: boolean;
  versusOn: boolean;
  board: PhBoard;
  onBoard: (b: PhBoard) => void;
  myId: string | null;
  myName: string;
  myDisc: string | null | undefined;
  myRank: RankPosition | null;
  myAvatar: string | null | undefined;
  myLoadout: RunCosmeticSnapshot | null | undefined;
  showOpp: boolean;
  onOpen: (r: RankedRow) => void;
  /** Ask the ladder again (the offline panel's Retry). */
  onRetry: () => void;
  /** The ladder read ANSWERED, so an empty `rows` is a real empty board (a new season nobody has played yet), not a
   *  failed read. Unset or false: an empty board is treated as a failed read, as before. */
  readAnswered?: boolean;
}

/** The art a row shows: the chosen profile picture (yours always, theirs through "Show opponent cosmetics"), else the
 *  favourite hero in its equipped skin; null with neither. Same rule as the old table. */
function rowArt(r: RankedRow, p: PhLeaderboardProps, mine: boolean): string | undefined {
  const theirs = mine ? null : opponentSkins(p.showOpp, r.skins);
  return (mine ? avatarSrc(p.myAvatar ?? r.avatar ?? null) : p.showOpp ? avatarSrc(r.avatar ?? null) : undefined)
    ?? heroPortrait(r.favoriteHero, mine ? (p.myLoadout ?? r.skins) : theirs);
}

/** The podium's placing: the painted placement trophy, its numeral painted on (owner 2026-11-06: "we arent using the placement
 *  trophy medallions"). */
const TROPHY: readonly MenuMedalName[] = ['first', 'second', 'third'];
function PodTrophy({ place }: { place: number }) {
  return <span className={`phl-trophy p${place}`} aria-label={`Place ${place}`}><MenuMedal name={TROPHY[place - 1]!} className="phl-trophyart" /></span>;
}
/** A table row's placing: the plain number, no frame (owner 2026-11-06: "remove the gold frames from the other numbers"). */
function RowPlace({ place }: { place: number }) {
  return <span className="phl-place" aria-label={`Place ${place}`}>{place}</span>;
}

/** The medal cell: the crest, the division name, the bar (a legacy row with no rank: its bare MMR). */
function RankCell({ rank }: { rank: RankPosition | null }) {
  if (!rank) return <span className="phl-rank none">Unranked</span>;
  return <span className="phl-rank"><RankBar position={rank} size="row" showGate={false} /></span>;
}

function Num({ v, unit, gold }: { v: ReactNode; unit: string; gold?: boolean }) {
  return <span className={`phl-num${gold ? ' gold' : ''}`}><b>{v}</b><small>{unit}</small></span>;
}

function SoloBoard(p: PhLeaderboardProps & { rows: RankedRow[] }) {
  const mineRef = useRef<HTMLDivElement | null>(null);
  // Bring YOUR row into view once the list has painted: one scroll, not a per-frame read.
  useEffect(() => { mineRef.current?.scrollIntoView?.({ block: 'nearest' }); }, [p.rows]);
  const { rows, myId } = p;
  const podium = rows.length >= 3 ? rows.slice(0, 3) : [];
  const rest = rows.slice(podium.length);
  const meOnBoard = !!myId && rows.some((r) => r.userId === myId);
  const who = (r: RankedRow, mine: boolean) => {
    // No favourite-hero line under the name (owner 2026-11-06: crossed out on the podium and the rows).
    return { handle: displayHandle(r.author, r.discriminator, r.userId), title: <TitleBadge id={mine || p.showOpp ? r.equippedTitleId : null} className="phl-title" /> };
  };
  return (
    <>
      {podium.length > 0 && (
        <div className="phl-podium" role="list" aria-label="Top three">
          {[1, 0, 2].map((i) => {
            const r = podium[i]!;
            const mine = !!myId && r.userId === myId;
            const w = who(r, mine);
            const rank = rankPositionOf(r.rank);
            const art = rowArt(r, p, mine);
            return (
              <div role="listitem" key={r.userId || r.author} className={`phl-pod p${i + 1}${mine ? ' me' : ''}`} ref={mine ? mineRef : undefined}>
                <button type="button" className="phl-podbtn" onClick={() => p.onOpen(r)} aria-label={`${i + 1}. ${w.handle}. View their career`}>
                  {art && <FadeImg className="phl-podart" src={art} alt="" draggable={false} decoding="sync" />}
                  <span className="phl-podplace"><PodTrophy place={i + 1} /></span>
                  <span className="phl-podwho">
                    <span className="phl-podname">{shownName(w.handle)}</span>
                    {w.title}
                  </span>
                  <span className="phl-podfoot">
                    {rank ? <span className="phl-podrank"><RankCrest divisionIndex={rank.divisionIndex} size="row" /><span>{rankLabel(rank)}</span></span> : <span className="phl-podrank none">Unranked</span>}
                    <Num v={r.rating} unit="MMR" gold />
                    <Num v={r.gamesPlayed} unit="Games" />
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}
      {rest.length > 0 && (
        <div className="phl-table" role="table" aria-label="Top players by rating">
          <div className="phl-head" role="row">
            <span>#</span><span />
            <span>Player</span><span>Rank</span><span className="r">MMR</span><span className="r">Games</span><span />
          </div>
          {rest.map((r, j) => {
            const place = j + podium.length + 1;
            const mine = !!myId && r.userId === myId;
            const w = who(r, mine);
            const art = heroThumb(rowArt(r, p, mine));
            return (
              <div role="row" key={r.userId || r.author} className={`phl-row${mine ? ' me' : ''}`} ref={mine ? mineRef : undefined}>
                <button type="button" className="phl-rowbtn" onClick={() => p.onOpen(r)} aria-label={`${place}. ${w.handle}. View their career`}>
                  <RowPlace place={place} />
                  <span className="phl-thumb">{art && <FadeImg src={art} alt="" draggable={false} decoding="sync" loading="lazy" />}</span>
                  <span className="phl-who">
                    <span className="phl-name">{shownName(w.handle)}{w.title}</span>
                  </span>
                  <RankCell rank={rankPositionOf(r.rank)} />
                  <Num v={r.rating} unit="MMR" gold />
                  <Num v={r.gamesPlayed} unit="Games" />
                  <span className="phl-go" aria-hidden="true">›</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
      {!meOnBoard && p.myRank && (
        <div className="phl-mepin" role="note" aria-label="Your standing">
          <span className="phl-who">
            <span className="phl-name">{shownName(displayHandle(p.myName, p.myDisc, p.myId))}</span>
            <span className="phl-sub">Outside the top {Math.min(p.rowsShown, rows.length)}</span>
          </span>
          <RankCell rank={p.myRank} />
          <Num v={scalarCaption(p.myRank)} unit="MMR" gold />
        </div>
      )}
    </>
  );
}

const handleOf = (c: DuosPlayerCard | null): string | null => (c?.name ? shownName(displayHandle(c.name, c.discriminator, c.userId)) : null);
/** A team with no name and no named players reads as an unnamed team, never "Player & Player". */
export function teamLabel(r: DuosLeaderboardRow): { name: string; sub: string } {
  const [a, b] = r.players;
  const ha = handleOf(a), hb = handleOf(b);
  // The players are named once: under a team's own name, or as the name itself. The games are their own column.
  if (r.name) return { name: r.name, sub: ha && hb ? `${ha} and ${hb}` : '' };
  if (ha && hb) return { name: duosTeamLabel(null, a, b), sub: '' };
  if (ha || hb) return { name: `${ha ?? hb} and a partner`, sub: '' };
  return { name: 'Unnamed team', sub: '' };
}

/** A Duos player's face, Solo's `rowArt` rule (owner 2026-12-04: "show the player portraits not the heroes ... just like
 *  ranked does"): the chosen profile picture (yours always, theirs through "Show opponent cosmetics"), else the favourite
 *  hero; undefined with neither (the row shows the rank crest). An older `duos_leaderboard` sends no `avatar`: the hero. */
export function duosFace(c: DuosPlayerCard | null, p: Pick<PhLeaderboardProps, 'myId' | 'myAvatar' | 'showOpp'>): string | undefined {
  if (!c) return undefined;
  const mine = !!p.myId && c.userId === p.myId;
  const pic = mine ? avatarSrc(p.myAvatar ?? c.avatar ?? null) : p.showOpp ? avatarSrc(c.avatar ?? null) : undefined;
  return heroThumb(pic ?? heroPortrait(c.hero, null));
}

function DuosBoard(p: Pick<PhLeaderboardProps, 'myId' | 'myAvatar' | 'showOpp'>) {
  const { myId } = p;
  const rows = useSocial<DuosLeaderboardRow[]>(DUOS_RANKINGS_KEY, loadDuosRankings) ?? null;
  if (rows === null) return <PhEmpty title="Loading the teams" sub="Fetching the top Ranked Duos teams." />;
  if (rows.length === 0) return <PhEmpty title="No ranked teams yet" sub="Team up with a friend in Ranked Duos." />;
  const podium = rows.length >= 3 ? rows.slice(0, 3) : [];
  const rest = rows.slice(podium.length);
  const faces = (r: DuosLeaderboardRow) => r.players.map((c) => duosFace(c, p));
  return (
    <>
      {podium.length > 0 && (
        <div className="phl-podium" role="list" aria-label="Top three teams">
          {[1, 0, 2].map((i) => {
            const r = podium[i]!;
            const mine = !!myId && r.players.some((c) => c?.userId === myId);
            const label = teamLabel(r);
            const arts = faces(r).filter((a): a is string => !!a);
            return (
              <div role="listitem" key={r.teamId} className={`phl-pod p${i + 1}${mine ? ' me' : ''}`}>
                <div className="phl-podbtn static">
                  {arts.length > 0
                    ? <span className={`phl-podpair n${arts.length}`} aria-hidden="true">{arts.map((a, k) => <FadeImg key={k} className="phl-podhalf" src={a} alt="" draggable={false} decoding="sync" />)}</span>
                    : <span className="phl-podcrest" aria-hidden="true"><RankCrest divisionIndex={r.division} size="big" /></span>}
                  <span className="phl-podplace"><PodTrophy place={i + 1} /></span>
                  <span className="phl-podwho">
                    <span className="phl-podname">{label.name}</span>
                    {label.sub && <span className="phl-podhero">{label.sub}</span>}
                  </span>
                  <span className="phl-podfoot">
                    <span className="phl-podrank"><RankCrest divisionIndex={r.division} size="row" /><span>{rankLabel(r.division)}</span></span>
                    <Num v={r.points} unit="Points" gold />
                    <Num v={r.games} unit="Games" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {rest.length > 0 && (
        <div className="phl-table duos" role="table" aria-label="Top Ranked Duos teams">
          <div className="phl-head" role="row"><span>#</span><span /><span>Team</span><span>Rank</span><span className="r">Points</span><span className="r">Games</span></div>
          {rest.map((r, j) => {
            const [a, b] = r.players;
            const mine = !!myId && (a?.userId === myId || b?.userId === myId);
            const artA = duosFace(a, p);
            const artB = duosFace(b, p);
            const label = teamLabel(r);
            // No portrait and no hero for a player: the team's rank crest stands in, never an empty box.
            const face = (art: string | undefined) => art
              ? <span className="phl-thumb"><FadeImg src={art} alt="" draggable={false} decoding="sync" loading="lazy" /></span>
              : <span className="phl-thumb crest"><RankCrest divisionIndex={r.division} size="row" /></span>;
            return (
              <div role="row" className={`phl-row${mine ? ' me' : ''}`} key={r.teamId}>
                <span className="phl-rowbtn static">
                  <RowPlace place={j + podium.length + 1} />
                  <span className="phl-pair" aria-hidden="true">
                    {face(artA)}
                    {face(artB)}
                  </span>
                  <span className="phl-who">
                    <span className="phl-name">{label.name}</span>
                    {label.sub && <span className="phl-sub">{label.sub}</span>}
                  </span>
                  <RankCell rank={{ divisionIndex: r.division, points: r.points }} />
                  <Num v={r.points} unit="Points" gold />
                  <Num v={r.games} unit="Games" />
                </span>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

export function PhLeaderboard(p: PhLeaderboardProps) {
  // TWO SECTIONS (owner 2026-12-02): RANKED (the Solo and Duos boards, picked under it) and the weekly AETHER CUP.
  const cup = p.board === 'cup';
  const duos = !cup && p.versusOn && p.board === 'duos';
  let body: ReactNode;
  if (cup) body = <CupStandings myId={p.myId} showOpp={p.showOpp} />;
  else if (!p.remote) body = <PhEmpty title="Leaderboard unavailable" sub="This build has no backend configured." />;
  else if (duos) body = <DuosBoard myId={p.myId} myAvatar={p.myAvatar} showOpp={p.showOpp} />;
  else if (p.rows === null) body = <PhEmpty title="Loading the ladder" sub="Fetching the top players." />;
  // A NEW SEASON nobody has finished a Ranked game in yet (R-RANK-SEASON-01): the read answered and the board is empty.
  else if (p.rows.length === 0 && p.readAnswered) body = (
    <PhSection className="phl-off">
      <PhEmpty title="No ranked players yet this season" sub="Finish a Ranked game to take the first spot." />
    </PhSection>
  );
  // Otherwise an empty answer is a failed or timed-out read (`fetchTopPlayers` answers [] on any failure): the framed
  // "not available" panel with Retry, never a false "no players yet".
  else if (p.rows.length === 0) body = (
    <PhSection className="phl-off">
      <PhEmpty title="The leaderboard is not available right now" sub="Check your connection and try again."
        action={<PhButton variant="plate" onClick={p.onRetry}>Retry</PhButton>} />
    </PhSection>
  );
  else body = <SoloBoard {...p} rows={p.rows} />;
  // The Cup's head carries nothing beside the tabs (owner round 2: "there is a ton of fluff").
  const count = cup ? undefined
    : duos ? <span className="phl-count">Top Ranked Duos teams</span>
    : p.rows && p.rows.length > 0 ? <span className="phl-count">{p.rows.length < p.rowsShown ? 'Top players by MMR' : `Top ${p.rowsShown} players by MMR`}</span> : undefined;
  return (
    <SidebarHost className="lbpage rankpage phl-page">
      <MenuSidebar current="rankings" />
      <PhPage
        wide
        className={cup ? "phl-pg cup" : "phl-pg"}
        eyebrow={cup ? 'Weekly' : RANK_SEASON_NAME}
        title="Leaderboard"
        tabs={<PhTabs tabs={[{ id: 'ranked', label: 'Ranked' }, { id: 'cup', label: 'Aether Cup' }]} value={cup ? 'cup' : 'ranked'} onChange={(t) => p.onBoard(t === 'cup' ? 'cup' : 'solo')} label="Leaderboard" />}
        actions={(
          <span className="phl-actions">
            {!cup && p.versusOn && (
              <PhSegmented label="Ranked board" value={p.board} onPick={(b) => p.onBoard(b)} options={[{ value: 'solo' as PhBoard, label: 'Solo' }, { value: 'duos' as PhBoard, label: 'Duos' }]} />
            )}
            {count}
          </span>
        )}
      >
        {body}
      </PhPage>
    </SidebarHost>
  );
}
