/**
 * ONE FINISHED DUOS GAME in Recent Games' DUOS tab (R-DUOS-HISTORY-01): the shared GameCard in its detail layout.
 *
 *   PLACE   your TEAM's placement ("2nd of 4 teams"), banded by the team table (2nd of 4 a good finish, 2nd of 2 the loss).
 *   HERO    both teammates' heroes; the title is the team's name (or its players, "You and Lemon"), and under it the team
 *           line: each player's hero medallion with "Name · Hero". Place and Rank lead the fact pills.
 *   STATS   the fact pills ABOVE the boards, as on the Ranked page (Place, Rank, Played, Length, Rounds, Mode, Points).
 *   BOARD   one "Team" row, then your board AND your teammate's, each its own seat card with its runes. Picking any player
 *           (or a team's card) in the lobby below shows THAT TEAM's two boards the same way, its card lit, until Back
 *           (owner 2026-12-04, R-DUOS-GAME-TEAM-BOARDS-01). The stats then show that team's place.
 *   LOBBY   every team, in table order: its placement, name and the round it went out (or Still in / Winner), and its two
 *           players as the lobby picker's tiles (portrait, name, mini board).
 *
 * SOMEONE ELSE'S GAME (the public Ranked Duos feed, R-DUOS-RECENT-FEED-01): the card features the team that played it live
 * (`duosGameView`'s spectator view) and names its two players where it would say "You" and "your teammate".
 *
 * A pure renderer over the stored record: nothing is recomputed. Recorded Duos boards carry no cosmetics, so every
 * portrait wears the hero's own art.
 */
import { isPhone } from '../deviceClass';
import { memo, useMemo, useState, type ReactNode } from 'react';
import type { DuosHistoryMember, DuosHistoryTeam } from '@game/sim';
import { RUNE_INDEX } from '@game/content';
import { getHero } from '@game/sim';
import { GameCard, placeText } from '../GameCard';
import { rankLabel } from '../rank/types';
import { LbHeroFrame } from '../LadderBits';
import { StoredTeam } from '../StoredTeam';
import { RuneEmblem } from '../RuneEmblem';
import { MiniBoard } from '../matchDetails/LobbyPicker';
import { SeatPortrait } from '../matchDetails/MatchScoreboard';
import { lengthText } from '../activePlayClock';
import { playedAtText } from '../leaderboardData';
import { heroThumb } from '../art';
import { heroPortrait } from '../skins/skins';
import { duosBand, duosGameView, duosLengthMs, duosModeLabel, duosRowText, teamFate, teamPlaceText, type DuosGameRow } from './duosHistoryData';
import './duosHistory.css';

const heroName = (id: string): string => (id ? getHero(id).name : 'Unknown hero');
const keyOf = (t: DuosHistoryTeam, m: DuosHistoryMember): string => `${t.team}:${m.seat}`;

/** One member's board with its label and runes (the card's board slot). */
export function MemberBoard({ m, label, medal }: { m: DuosHistoryMember; label: string; medal?: boolean }) {
  const runes = (m.board?.runes ?? []).filter((id) => RUNE_INDEX[id]);
  return (
    <div className="dh-board">
      <div className="dh-board-l">
        {medal && <HeroMedal heroId={m.heroId} />}
        <span className="dh-board-who">{label}</span><span className="dh-board-hero">{heroName(m.heroId)}</span>
      </div>
      {m.board && m.board.minions.length > 0
        ? <StoredTeam minions={m.board.minions} skins={null} label={`${label}'s board`} />
        : <div className="cv2-row-none">{m.board ? 'This board was empty.' : 'No board was recorded for this player.'}</div>}
      {runes.length > 0 && <div className="cv2-runes dh-runes" aria-label={`${label}'s runes`}>{runes.map((id, i) => <RuneEmblem runeId={id} live={m.board?.runeLive} key={`${id}#${i}`} />)}</div>}
    </div>
  );
}

/** A player's round hero medallion (the party home's team line and board labels): the hero's art in a gold ring, or an
 *  empty ring when no hero was picked. Static, decoded with the frame. */
export function HeroMedal({ heroId }: { heroId: string | undefined }) {
  return heroId
    ? <img className="rgp-medal" src={heroThumb(heroPortrait(heroId, null))} alt="" draggable={false} decoding="sync" />
    : <span className="rgp-medal none" aria-hidden="true" />;
}

/** A team's name for the page: its own name, or its two players ("IonLime and Orangez"). */
const teamLabel = (t: DuosHistoryTeam): string => t.name ?? t.members.map((m) => m.name).join(' and ');

/** The lobby: every team in table order, each its header and its two players' tiles. A press on any player, or anywhere on
 *  a team's card, shows THAT TEAM's two boards (owner 2026-12-04, R-DUOS-GAME-TEAM-BOARDS-01); the shown team's card is lit
 *  whole. `picked` null = the featured team (yours). */
const DuosLobby = memo(function DuosLobby({ teams, myTeam, me, spectator, picked, onPick }: {
  teams: readonly DuosHistoryTeam[]; myTeam: DuosHistoryTeam | null; me: DuosHistoryMember | null; spectator: boolean;
  picked: string | null; onPick: (team: string | null) => void;
}) {
  const n = teams.length;
  return (
    <section className="lp-tilewrap dh-lobby" aria-label="Teams in this game">
      <span className="lp-tiles-l">The lobby</span>
      <div className={`dh-teams n${n}`}>
        {teams.map((t) => {
          const band = duosBand(t.placement ?? null, n);
          const mine = t === myTeam;
          const shown = mine ? picked === null : picked === t.team;
          const pick = (): void => onPick(mine ? null : t.team);
          return (
            // The whole card picks the team (a mouse convenience: its two player buttons do the same for the keyboard).
            <div key={t.team} className={`dh-team dh-pickable lp-${band === 'none' ? 'in' : band}${mine ? ' mine' : ''}${shown ? ' on' : ''}`} onClick={pick}>
              <div className="dh-team-head">
                <span className="lp-chip-place">{t.placement != null ? placeText(t.placement) : 'Still in'}</span>
                <span className="dh-team-name">{mine && !spectator ? (t.name ? `${t.name} (your team)` : 'Your team') : teamLabel(t)}</span>
                <span className="lp-tile-out">{teamFate(t)}</span>
              </div>
              <div className="dh-team-tiles">
                {t.members.map((m) => {
                  const key = keyOf(t, m);
                  const self = m === me;
                  const who = self && !spectator ? 'You' : m.name;
                  return (
                    <button
                      type="button" key={key} aria-pressed={shown}
                      className={`lp-tile dh-tile${shown ? ' on' : ''}${self ? ' self' : ''}`}
                      aria-label={`${who}, ${heroName(m.heroId)}. ${teamFate(t)}. Show this team's boards`}
                      onClick={(e) => { e.stopPropagation(); pick(); }}
                    >
                      <span className="lp-tile-head">
                        <span className="lp-chip-portrait"><SeatPortrait heroId={m.heroId} skins={null} self={self} /></span>
                        <span className="lp-chip-txt">
                          <span className="lp-chip-name">{who}</span>
                          <span className="dh-tile-hero">{heroName(m.heroId)}</span>
                        </span>
                      </span>
                      <MiniBoard minions={m.board?.minions ?? []} />
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
});

/** BOTH TEAMMATES' PORTRAITS (owner 2026-12-03: "duos should show both heroes where the hero art is shown"): the classic
 *  page's hero frame twice, the teammate's tucked behind and to the right of the first player's, so the pair reads as one
 *  mark in the same column. One hero when there is no teammate. */
export function DuosPairFrames({ heroId, mateHeroId, side, size }: { heroId: string | undefined; mateHeroId: string | undefined; side: 'self' | 'opp'; size?: 'row' | 'big' }) {
  if (!mateHeroId) return <LbHeroFrame heroId={heroId} side={side} size={size} />;
  return (
    <span className="dh-pairframes">
      <LbHeroFrame heroId={heroId} side={side} size={size} />
      <LbHeroFrame heroId={mateHeroId} side={side} size={size} />
    </span>
  );
}

/** One fact of the open game (both pages draw the same list: the classic card's pills, the party home's tiles). */
export interface DuosFact { label: string; value: ReactNode; key: string }

/**
 * THE OPEN DUOS GAME'S PARTS, shared by the classic card (`DuosGameCard`, the GameCard detail layout the Ranked tab's card
 * uses) and the party home page (`GameDetail` with Duos slots, the Ranked tab's detail there): the featured team, its
 * banner lines, the facts, the "Showing" line, the board slot (both boards, or the picked player's) and the lobby by team.
 */
export function useDuosParts(row: DuosGameRow, myId: string | null, opts: { medals?: boolean } = {}) {
  const v = useMemo(() => duosGameView(row.record, myId), [row, myId]);
  const [picked, setPicked] = useState<string | null>(null);
  const n = v.teamCount;
  const band = duosBand(v.place, n);
  const ranked = row.mode === 'ranked_duos';
  // Someone else's game (the public feed): name the featured team's players where it would say "You".
  const spectator = v.spectator;
  const text = duosRowText(row, v);
  const meLabel = spectator ? (v.me?.name ?? 'Player') : 'You';
  // THE SHOWN TEAM (owner 2026-12-04: "clicking on a player should just show the teams' boards instead of an individual";
  // R-DUOS-GAME-TEAM-BOARDS-01): the featured team (yours) until a press in the lobby picks another team, whose two boards
  // then stand in the same stacked seats.
  const pickedTeam = useMemo(() => (picked ? row.record.teams.find((t) => t.team === picked && t !== v.myTeam) ?? null : null), [picked, row, v.myTeam]);
  const when = playedAtText(row.completedAt);
  // The rating change belongs to the featured team (the record keeps no other team's): another team shows none.
  const delta = pickedTeam ? null : row.rank?.delta ?? null;

  const seats = opts.medals ? ' dh-seats' : '';
  const board = pickedTeam
    ? (
      <div className={`dh-boards${seats}`}>
        {pickedTeam.members.map((m) => <MemberBoard key={m.seat} m={m} label={m.name} medal={opts.medals} />)}
      </div>
    )
    : (
      <div className={`dh-boards${seats}`}>
        {v.me && <MemberBoard m={v.me} label={meLabel} medal={opts.medals} />}
        {v.mate && <MemberBoard m={v.mate} label={v.mate.name} medal={opts.medals} />}
      </div>
    );
  // THE TEAM ROW (both pages' board section): ONE header row in the Ranked "<name>'s final board" style: "Team" and the
  // hint, or "Showing" the picked team by name, how it went, with Back.
  const teamLine = (
    <div className="lp-showing rgp-teamline" aria-live="polite">
      {pickedTeam && !isPhone() && <span className="lp-showing-l">Showing</span>}
      <span className="lp-showing-v">{pickedTeam ? `${teamLabel(pickedTeam)}, ${teamFate(pickedTeam).toLowerCase()}` : 'Team'}</span>
      {pickedTeam
        ? !isPhone() && <button type="button" className="cv2-btn lp-back pressable" onClick={() => setPicked(null)}><span aria-hidden="true">‹</span>{spectator ? 'Back to theirs' : 'Back to yours'}</button>
        : <span className="lp-hint">Pick a team below to see their boards</span>}
    </div>
  );
  // THE STATS ROW, in the Ranked page's order where the two overlap (Played, Length, Rounds; owner 2026-12-04: "so the view
  // matches normal ranked"). Game-wide facts; the team's own (Place, Rank, Points) are `placeFacts` and Points below.
  const facts: DuosFact[] = [
    ...(when ? [{ key: 'when', label: 'Played', value: when }] : []),
    { key: 'length', label: 'Length', value: lengthText(duosLengthMs(row)) },
    ...(row.endRound > 0 ? [{ key: 'rounds', label: 'Rounds', value: row.endRound }] : []),
    { key: 'mode', label: 'Mode', value: duosModeLabel(row.mode) },
    ...(ranked && delta !== null ? [{ key: 'points', label: 'Points', value: <span className={`dh-delta ${delta >= 0 ? 'up' : 'down'}`}>{delta > 0 ? `+${delta}` : delta}</span> }] : []),
    ...(ranked && !row.rank && !pickedTeam ? [{ key: 'unrated', label: 'Rating', value: 'Unrated' }] : []),
  ];
  // THE TEAM LINE: each player as a hero medallion with "Name · Hero", side by side on one line (both pages' detail).
  const teamPlayers = (
    <span className="rgp-duosline">
      {[v.me, v.mate].filter((m): m is DuosHistoryMember => !!m).map((m, i) => (
        <span className="rgp-mate" key={m.seat}>
          <HeroMedal heroId={m.heroId || undefined} />
          <span className="rgp-matename">{i === 0 && !spectator ? 'You' : m.name}</span>
          <span className="rgp-matedot" aria-hidden="true">·</span>
          <span className="rgp-matehero">{m.heroId ? heroName(m.heroId) : 'No hero'}</span>
        </span>
      ))}
    </span>
  );
  // The SHOWN team's place and the rank it played at: the first fact pills (the team line holds the players). Another
  // team's rank was never recorded, so it shows its place alone.
  const shownPlace = pickedTeam ? pickedTeam.placement ?? null : v.place;
  const placeFacts: DuosFact[] = [
    { key: 'place', label: 'Place', value: shownPlace !== null ? `${placeText(shownPlace)} of ${n}` : `${n} teams` },
    ...(ranked && row.rank && !pickedTeam ? [{ key: 'rank', label: 'Rank', value: rankLabel(row.rank.divisionBefore) }] : []),
  ];
  const lobby = <DuosLobby teams={row.record.teams} myTeam={v.myTeam} me={v.me} spectator={spectator} picked={picked} onPick={(t) => setPicked((was) => (was === t && isPhone() ? null : t))} />;
  return {
    v, n, band, ranked, spectator, title: text.title, place: v.place, record: teamPlaceText(v.place, n),
    rank: ranked && row.rank ? row.rank.divisionBefore : null, picked: pickedTeam ? pickedTeam.team : null, board, teamLine, teamPlayers, placeFacts, facts, lobby,
    /** The banner's hero line: the two heroes ("Warden and Indy"). */
    heroes: v.mate ? `${heroName(v.me?.heroId ?? '')} and ${heroName(v.mate.heroId)}` : heroName(v.me?.heroId ?? ''),
  };
}

export const DuosGameCard = memo(function DuosGameCard({ row, myId }: { row: DuosGameRow; myId: string | null }) {
  // The party home's Duos detail, in the classic GameCard (round 3: "both pages match"): the team's name, the team line of
  // medallions, Place and Rank pills first, one "Team" row over the two seats, the lobby by team. The stats row sits ABOVE
  // the boards, as the Ranked page's does (owner 2026-12-04, R-DUOS-GAME-TEAM-BOARDS-01).
  const d = useDuosParts(row, myId, { medals: true });
  const stats = (
    <div className="lb-facts dh-stats">
      {[...d.placeFacts, ...d.facts].map((f) => (
        <span key={f.key} className="lb-fact"><span className="lb-fact-l">{f.label}</span><span className="lb-fact-v">{f.value}</span></span>
      ))}
    </div>
  );
  return (
    <GameCard
      as="div"
      place={d.place}
      band={d.band}
      label={d.record}
      resultClass="lb-verdict"
      className="lb-row rg-card gc-detail dh-card ph-tokens"
      rootProps={{ 'aria-label': `${duosModeLabel(row.mode)}: ${d.record}` }}
      hero={<DuosPairFrames heroId={d.v.me?.heroId} mateHeroId={d.v.mate?.heroId || undefined} side={d.spectator ? 'opp' : 'self'} />}
      title={<span className="lb-row-name">{d.title}</span>}
      subtitle={d.teamPlayers}
      lobby={<>{stats}{d.teamLine}</>}
      boardKey={d.picked ?? undefined}
      board={d.board}
      meta={null}
      extra={d.lobby}
    />
  );
});
