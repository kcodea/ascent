/**
 * ONE FINISHED DUOS GAME in Recent Games' DUOS tab (R-DUOS-HISTORY-01): the shared GameCard in its detail layout.
 *
 *   PLACE   your TEAM's placement ("2nd of 4 teams"), banded by the team table (2nd of 4 a good finish, 2nd of 2 the loss).
 *   HERO    both teammates' heroes; the title is the team's name (or its players, "You and Lemon"), and under it the team
 *           line: each player's hero medallion with "Name · Hero". Place and Rank lead the fact pills.
 *   BOARD   one "Team" row, then your board AND your teammate's, each its own seat card with its runes. Picking a player in
 *           the lobby below shows that player's board alone until Back (the lobby picker's language).
 *   LOBBY   every team, in table order: its placement, name and the round it went out (or Still in / Winner), and its two
 *           players as the lobby picker's tiles (portrait, name, mini board).
 *   META    when, the mode, the length, the rounds, and a rated game's rating change.
 *
 * SOMEONE ELSE'S GAME (the public Ranked Duos feed, R-DUOS-RECENT-FEED-01): the card features the team that played it live
 * (`duosGameView`'s spectator view) and names its two players where it would say "You" and "your teammate".
 *
 * A pure renderer over the stored record: nothing is recomputed. Recorded Duos boards carry no cosmetics, so every
 * portrait wears the hero's own art.
 */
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

/** The lobby: every team in table order, each its header and its two players' tiles. */
const DuosLobby = memo(function DuosLobby({ teams, myTeam, me, spectator, picked, onPick }: {
  teams: readonly DuosHistoryTeam[]; myTeam: DuosHistoryTeam | null; me: DuosHistoryMember | null; spectator: boolean;
  picked: string | null; onPick: (key: string | null) => void;
}) {
  const n = teams.length;
  return (
    <section className="lp-tilewrap dh-lobby" aria-label="Teams in this game">
      <span className="lp-tiles-l">The lobby</span>
      <div className={`dh-teams n${n}`}>
        {teams.map((t) => {
          const band = duosBand(t.placement ?? null, n);
          const mine = t === myTeam;
          return (
            <div key={t.team} className={`dh-team lp-${band === 'none' ? 'in' : band}${mine ? ' mine' : ''}`}>
              <div className="dh-team-head">
                <span className="lp-chip-place">{t.placement != null ? placeText(t.placement) : 'Still in'}</span>
                <span className="dh-team-name">{mine && !spectator ? (t.name ? `${t.name} (your team)` : 'Your team') : t.name ?? t.members.map((m) => m.name).join(' and ')}</span>
                <span className="lp-tile-out">{teamFate(t)}</span>
              </div>
              <div className="dh-team-tiles">
                {t.members.map((m) => {
                  const key = keyOf(t, m);
                  const self = m === me;
                  const on = self ? picked === null : picked === key;
                  const who = self && !spectator ? 'You' : m.name;
                  return (
                    <button
                      type="button" key={key} aria-pressed={on}
                      className={`lp-tile dh-tile${on ? ' on' : ''}${self ? ' self' : ''}`}
                      aria-label={`${who}, ${heroName(m.heroId)}. ${teamFate(t)}. Show this board`}
                      onClick={() => onPick(self ? null : key)}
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
  const pickedSeat = useMemo(() => {
    if (!picked) return null;
    for (const t of row.record.teams) for (const m of t.members) if (keyOf(t, m) === picked) return { t, m };
    return null;
  }, [picked, row]);
  const when = playedAtText(row.completedAt);
  const delta = row.rank?.delta ?? null;

  const seats = opts.medals ? ' dh-seats' : '';
  const board = pickedSeat
    ? <div className={`dh-boards${seats}`}><MemberBoard m={pickedSeat.m} label={pickedSeat.m.name} medal={opts.medals} /></div>
    : (
      <div className={`dh-boards${seats}`}>
        {v.me && <MemberBoard m={v.me} label={meLabel} medal={opts.medals} />}
        {v.mate && <MemberBoard m={v.mate} label={v.mate.name} medal={opts.medals} />}
      </div>
    );
  // THE TEAM ROW (both pages' board section): ONE header row in the Ranked "<name>'s final board" style: "Team" and the
  // hint, or the picked player's board, whose team it is and how it went, with Back.
  const pickedWhere = pickedSeat
    ? `${pickedSeat.t === v.myTeam ? (spectator ? pickedSeat.t.name ?? 'their teammate' : 'your teammate') : pickedSeat.t.name ?? pickedSeat.t.members.map((m) => m.name).join(' and ')}, ${teamFate(pickedSeat.t).toLowerCase()}`
    : '';
  const teamLine = (
    <div className="lp-showing rgp-teamline" aria-live="polite">
      <span className="lp-showing-v">{pickedSeat ? `${pickedSeat.m.name}'s board` : 'Team'}</span>
      {pickedSeat && <span className="lp-hint">{pickedWhere}</span>}
      {pickedSeat
        ? <button type="button" className="cv2-btn lp-back pressable" onClick={() => setPicked(null)}><span aria-hidden="true">‹</span>{spectator ? 'Back to theirs' : 'Back to yours'}</button>
        : <span className="lp-hint">Pick a player below to see their board</span>}
    </div>
  );
  const facts: DuosFact[] = [
    ...(when ? [{ key: 'when', label: 'Played', value: when }] : []),
    { key: 'mode', label: 'Mode', value: duosModeLabel(row.mode) },
    { key: 'length', label: 'Length', value: lengthText(duosLengthMs(row)) },
    ...(row.endRound > 0 ? [{ key: 'rounds', label: 'Rounds', value: row.endRound }] : []),
    ...(ranked && delta !== null ? [{ key: 'points', label: 'Points', value: <span className={`dh-delta ${delta >= 0 ? 'up' : 'down'}`}>{delta > 0 ? `+${delta}` : delta}</span> }] : []),
    ...(ranked && !row.rank ? [{ key: 'unrated', label: 'Rating', value: 'Unrated' }] : []),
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
  // The team's place and the rank it played at: the first fact pills (the team line holds the players).
  const placeFacts: DuosFact[] = [
    { key: 'place', label: 'Place', value: v.place !== null ? `${placeText(v.place)} of ${n}` : `${n} teams` },
    ...(ranked && row.rank ? [{ key: 'rank', label: 'Rank', value: rankLabel(row.rank.divisionBefore) }] : []),
  ];
  const lobby = <DuosLobby teams={row.record.teams} myTeam={v.myTeam} me={v.me} spectator={spectator} picked={picked} onPick={setPicked} />;
  return {
    v, n, band, ranked, spectator, title: text.title, place: v.place, record: teamPlaceText(v.place, n),
    rank: ranked && row.rank ? row.rank.divisionBefore : null, picked, board, teamLine, teamPlayers, placeFacts, facts, lobby,
    /** The banner's hero line: the two heroes ("Warden and Indy"). */
    heroes: v.mate ? `${heroName(v.me?.heroId ?? '')} and ${heroName(v.mate.heroId)}` : heroName(v.me?.heroId ?? ''),
  };
}

export const DuosGameCard = memo(function DuosGameCard({ row, myId }: { row: DuosGameRow; myId: string | null }) {
  // The party home's Duos detail, in the classic GameCard (round 3: "both pages match"): the team's name, the team line of
  // medallions, Place and Rank pills first, one "Team" row over the two seats, the lobby by team.
  const d = useDuosParts(row, myId, { medals: true });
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
      lobby={d.teamLine}
      boardKey={d.picked ?? undefined}
      board={d.board}
      meta={(
        <div className="lb-facts">
          {[...d.placeFacts, ...d.facts].map((f) => (f.key === 'when'
            ? <span key={f.key} className="lb-fact lb-fact-when"><span className="lb-when">{f.value}</span></span>
            : <span key={f.key} className="lb-fact"><span className="lb-fact-l">{f.label}</span><span className="lb-fact-v">{f.value}</span></span>))}
        </div>
      )}
      extra={d.lobby}
    />
  );
});
