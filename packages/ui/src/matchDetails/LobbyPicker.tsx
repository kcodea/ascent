/**
 * THE LOBBY PICKER (owner 2026-10-16 on the old standings: "it is not obvious how to view it and is ugly. please
 * iterate on this"; the owner picked the tile table, "i like option 2"). The open game's lobby, as a chooser for WHOSE
 * board the game card's big board shows. The default is your own board; picking a seat tile swaps that seat's board in
 * (a quick crossfade), a "Showing" line above the board says whose it is and when, and "Back to yours" returns. The
 * tiles are a 4 x 2 table under the card: portrait + frame, the place, the name, a mini board (minion art, no badges)
 * and the round they went out, the seat that knocked you out marked with a sword. Picking a tile below the fold brings
 * the big board back into view.
 *
 * A pure renderer over the recorded `MatchDetails` (the same data the end screen's Match details dialog reads); it
 * never computes an outcome. Skins follow the scoreboard's rule (your seat as recorded, others through "Show opponent
 * cosmetics").
 */
import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import { isPhone } from '../deviceClass';
import { ANCIENTS, type MatchDetails, type MatchSeat } from '@game/sim';
import type { BoardMinion } from '@game/core';
import type { RunCosmeticSnapshot } from '@game/progression';
import { RUNE_INDEX } from '@game/content';
import { Icon } from '../Icon';
import { artFor } from '../art';
import { StoredTeam } from '../StoredTeam';
import { RuneEmblem } from '../RuneEmblem';
import { opponentSkins } from '../skins/skins';
import { SeatPortrait } from './MatchScoreboard';
import { SeatAncientBadge } from './SeatPower';
import { FINAL_BOARD_STRENGTH_LABEL, MID_GAME_NONE_VALUE, MID_GAME_STRENGTH_LABEL, ordinalOf, seatStrengthParts, strengthLabel } from './matchDetailsText';
import { useShowOpponentCosmetics } from '../cosmetics/opponentCosmetics';

/** The seat's place as a real place: "1st" ... "8th", or "Still in" for a seat standing when your game ended whose
 *  final place is not known. Your own seat reads your finish. */
export function seatPlace(seat: MatchSeat, d: MatchDetails): string {
  if (seat.self) return d.placement > 0 ? ordinalOf(d.placement) : 'Still in';
  return seat.placement !== undefined ? ordinalOf(seat.placement) : 'Still in';
}
const bandOfPlace = (seat: MatchSeat, d: MatchDetails): 'won' | 'top4' | 'lost' | 'in' => {
  const p = seat.self ? d.placement : seat.placement;
  if (p === undefined || !(p > 0)) return 'in';
  return p === 1 ? 'won' : p <= 4 ? 'top4' : 'lost';
};
/** "Out in round 10" / "Still in" / "Winner". */
function seatOut(seat: MatchSeat, d: MatchDetails): string {
  const p = seat.self ? d.placement : seat.placement;
  if (p === 1) return 'Winner';
  const r = seat.self ? (d.eliminated ? seat.eliminatedRound ?? d.endRound : undefined) : seat.eliminatedRound;
  return r !== undefined ? `Out in round ${r}` : 'Still in';
}
/**
 * WHOSE GAME THIS IS (R-LOBBY-PICKER-VIEWER-01). A recorded lobby marks the seat of the player who recorded it (`self`), and
 * that is "you" ONLY when the viewer is that player (`own`). Viewing someone else's game (Recent Games, another player's
 * Career), that seat is named by its recorded name, the same as every other seat.
 */
export const ownerNameOf = (d: MatchDetails): string => d.seats.find((s) => s.self)?.name || 'This player';
export const seatName = (seat: MatchSeat, own: boolean): string => (seat.self && own ? 'You' : seat.name);

/** The tile's small fate beside the place ("Out on Round 10", "Winner"), or null when the place already says it: a seat still
 *  standing when the game ended reads "Still in" once, never twice (R-LOBBY-TILE-STILL-IN-01). */
export function seatFate(seat: MatchSeat, d: MatchDetails): string | null {
  const out = seatOut(seat, d).replace('Out in round ', 'Out on Round ');
  return out === seatPlace(seat, d) ? null : out;
}

/** The tile's screen-reader sentence: short plain sentences. */
function seatTip(seat: MatchSeat, d: MatchDetails, own: boolean): string {
  const parts = [`${seatOut(seat, d)}.`];
  const strength = strengthLabel(seat, '. ');
  if (strength) parts.push(`${strength}.`);
  const anc = seat.ancient ? ANCIENTS[seat.ancient.id] : undefined;
  if (anc) parts.push(`${anc.name}.`);
  if (seat.health > 0) parts.push(`${seat.health} Health${seat.armor > 0 ? `, ${seat.armor} Armor` : ''}.`);
  if (seat.id === d.knockedOutBy) parts.push(own ? 'Knocked you out.' : `Knocked ${ownerNameOf(d)} out.`);
  return parts.join(' ');
}

export function seatSkinsOf(seat: MatchSeat, own: boolean, showOpponents: boolean): RunCosmeticSnapshot | null {
  return own && seat.self ? seat.cosmetics ?? null : opponentSkins(showOpponents, seat.cosmetics);
}

/** The picked seat (null = your own board, the card's default). Reset when the game changes (the host is keyed). */
export function useLobbySeat(details: MatchDetails | null | undefined): { seat: MatchSeat | null; pick: (id: string | null) => void } {
  const [id, setId] = useState<string | null>(null);
  const seat = details && id ? details.seats.find((s) => s.id === id && !s.self) ?? null : null;
  // Silent: picking a seat is selection, not an action (owner 2026-10-16: "remove the blip sound effect").
  const pick = useCallback((next: string | null) => { setId(next); }, []);
  return { seat, pick };
}

/** The picked seat's board in the card's big board slot (full cards, the badge slot rules of the board CSS). */
export function SeatBoard({ seat, own, noReveal }: { seat: MatchSeat; own: boolean; noReveal?: boolean }) {
  const showOpp = useShowOpponentCosmetics();
  const skins = useMemo(() => seatSkinsOf(seat, own, showOpp), [seat, own, showOpp]);
  return seat.board && seat.board.minions.length > 0
    ? <StoredTeam minions={seat.board.minions} skins={skins} label={`${seat.name}'s board`} noReveal={noReveal} />
    : <div className="cv2-row-none">{seat.board ? 'This board was empty.' : 'No board was recorded for this player.'}</div>;
}

/** The picked seat's runes, for the card's runes row. */
export function SeatRuneRow({ seat }: { seat: MatchSeat }) {
  const known = (seat.board?.runes ?? []).filter((id) => RUNE_INDEX[id]);
  return known.length > 0
    ? <div className="cv2-runes" aria-label={`${seat.name}'s runes`}>{known.map((id, i) => <RuneEmblem runeId={id} live={seat.board?.runeLive} key={`${id}#${i}`} />)}</div>
    : <div className="cv2-row-none cv2-norunes">No runes</div>;
}

/** "Showing: Your board" / "Showing: LazerLemon's board, knocked out in round 10" + "Back to yours". Someone else's game
 *  (`own` false) reads "IonLime's board" and "Back to IonLime's" (R-LOBBY-PICKER-VIEWER-01). */
/** `finalBoard` (the party home, owner 2026-11-06: "instead just right. Your final board"): with no seat picked the line drops
 *  "Showing" and reads "Your final board" / "Name's final board". */
export function ShowingLine({ seat, details, onBack, own = true, finalBoard = false }: { seat: MatchSeat | null; details: MatchDetails; onBack: () => void; own?: boolean; finalBoard?: boolean }) {
  const owner = ownerNameOf(details);
  const board = finalBoard ? 'final board' : 'board';
  let what = own ? `Your ${board}` : `${owner}'s ${board}`;
  if (seat) {
    const out = seatOut(seat, details);
    const round = seat.board?.round ?? details.endRound;
    what = `${seat.name}'s board, ${out === 'Winner' ? `the winner, round ${round}` : out === 'Still in' ? `round ${round}` : out.replace('Out in', 'knocked out in')}`;
  }
  return (
    <div className="lp-showing" aria-live="polite">
      {!(finalBoard && !seat) && !isPhone() && <span className="lp-showing-l">Showing</span>}
      <span className="lp-showing-v">{what}</span>
      {/* A phone has no Back button (owner 2026-12-16): the lit tile, or the player's own, goes back. */}
      {seat && !isPhone() && <button type="button" className="cv2-btn lp-back pressable" onClick={onBack}><span aria-hidden="true">‹</span>{own ? 'Back to yours' : `Back to ${owner}'s`}</button>}
      {!seat && <span className="lp-hint">Pick a player in the lobby below to see their board</span>}
    </div>
  );
}

interface PickerProps { details: MatchDetails; selectedId: string | null; onPick: (id: string | null) => void; own: boolean }

/** A board as seven small portraits: minion art only, no stat badges, a Gilded minion in a gold rim with a star.
 *  Shared by the lobby tiles and the Career MMR chart's hover tip. Memoised on the minions array (a stored board's
 *  array is a stable reference), so a hover that moves a tooltip never rebuilds it. */
export const MiniBoard = memo(function MiniBoard({ minions, className = '' }: { minions: readonly BoardMinion[]; className?: string }) {
  return (
    <span className={`lp-mini ${className}`.trim()} aria-hidden="true">
      {Array.from({ length: 7 }, (_, i) => {
        const m = minions[i];
        const art = m ? artFor(m.cardId) : undefined;
        return (
          <span key={i} className={`lp-mini-m${m ? '' : ' empty'}${m?.golden ? ' golden' : ''}`}>
            {art && <img decoding="sync" src={art} alt="" draggable={false} />}
            {m?.golden && <span className="lp-mini-star">★</span>}
          </span>
        );
      })}
    </span>
  );
});

/** The lobby: a 4 x 2 table of seat tiles with mini boards. */
export const LobbyTiles = memo(function LobbyTiles({ details, selectedId, onPick, own }: PickerProps) {
  const showOpp = useShowOpponentCosmetics();
  return (
    <div className="lp-tiles" role="group" aria-label="Players in this lobby. Pick one to see their board">
      {details.seats.map((seat) => {
        const on = seat.self ? selectedId === null : selectedId === seat.id;
        const minions = seat.board?.minions ?? [];
        return (
          <button
            type="button" key={seat.id} data-seat={seat.id} aria-pressed={on}
            className={`lp-tile lp-${bandOfPlace(seat, details)}${on ? ' on' : ''}${seat.self && own ? ' self' : ''}`}
            aria-label={`${seatPlace(seat, details)}, ${seat.self && own ? 'you' : seat.name}.${seatFate(seat, details) === null ? seatTip(seat, details, own).replace(/^Still in\./, '') : ` ${seatTip(seat, details, own)}`}`}
            onClick={(e) => {
              onPick(seat.self || (on && isPhone()) ? null : seat.id);
              // The board is above the lobby: bring it into view when the pick happens below the fold (nothing moves
              // when it is already on screen).
              const head = e.currentTarget.closest('.gc')?.querySelector<HTMLElement>('.gc-lobby');
              if (head && typeof head.scrollIntoView === 'function') head.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }}
          >
            <span className="lp-tile-head">
              <span className="lp-chip-portrait"><SeatPortrait heroId={seat.heroId} skins={seatSkinsOf(seat, own, showOpp)} self={!!seat.self && own} /></span>
              <span className="lp-chip-txt">
                <span className="lp-chip-place">{seatPlace(seat, details)}{seatFate(seat, details) !== null && <span className="lp-tile-out">{isPhone() ? seatFate(seat, details)!.replace('Out on ', '') : seatFate(seat, details)}</span>}</span>
                <span className="lp-chip-name">{seatName(seat, own)}</span>
              </span>
              {/* The seat's Ancient: its face in the hero power frame, top right, the portrait's size (R-LOBBY-TILE-ANCIENT-01). */}
              <SeatAncientBadge ancient={seat.ancient} />
              {seat.id === details.knockedOutBy && <span className="lp-ko" aria-hidden="true"><Icon name="sword" /></span>}
            </span>
            <MiniBoard minions={minions} />
            {/* Hover darkens the tile and prints Mid Game Strength 90 over Final Board Strength 40 (two stacked lines) over it (owner 2026-11-03: the tip
                bubble under the tile was unnecessary; two named numbers since 2026-11-20, Mid Game and Final Board in place of Relevant and Run since 2026-12-01). Mid Game is first and larger.
                A part the seat lacks is omitted; a seat with neither shows nothing. */}
            {(() => {
              const p = seatStrengthParts(seat);
              if (p.mid === null && !p.midShort && p.final === null) return null;
              return (
                <span className="lp-tile-strength" aria-hidden="true">
                  {p.mid !== null && <span className="lp-ts-mid">{MID_GAME_STRENGTH_LABEL} <b>{p.mid}</b></span>}
                  {/* A run that ended before round 9: the same line, greyed out, no number (owner 2026-12-01). */}
                  {p.midShort && <span className="lp-ts-mid none">{MID_GAME_STRENGTH_LABEL} <b>{MID_GAME_NONE_VALUE}</b></span>}
                  {p.final !== null && <span className="lp-ts-final">{FINAL_BOARD_STRENGTH_LABEL} <b>{p.final}</b></span>}
                </span>
              );
            })()}
          </button>
        );
      })}
    </div>
  );
});

/** Everything a game card host needs from the lobby: the picked seat (null = yours), the node above the board (the
 *  Showing line), the node under the card (the lobby tiles), and the
 *  board key that crossfades a swap. No recorded details: `none` (when given) sits where the picker would. */
export function useLobbyParts(details: MatchDetails | null | undefined, own: boolean, none?: ReactNode): {
  seat: MatchSeat | null; lobby: ReactNode; extra: ReactNode; boardKey: string | undefined;
} {
  const { seat, pick } = useLobbySeat(details);
  if (!details) return { seat: null, lobby: none ?? null, extra: null, boardKey: undefined };
  const sel = seat?.id ?? null;
  const showing = <ShowingLine seat={seat} details={details} onBack={() => pick(null)} own={own} />;
  return {
    seat,
    boardKey: seat?.id,
    lobby: showing,
    extra: <section className="lp-tilewrap" aria-label="Players in this lobby"><span className="lp-tiles-l">The lobby</span><LobbyTiles details={details} selectedId={sel} onPick={pick} own={own} /></section>,
  };
}
