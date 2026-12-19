/**
 * ONE MATCH-HISTORY LOOK (owner 2026-11-03: "i like the style of the recent games way more than the recent career games.
 * please make them match and use the recent games look"). The list and the open game shared by Recent Games
 * (RecentGamesPh.tsx) and the Career's Match History and Practice tabs (career/PhCareer.tsx). Each page turns its own rows
 * into these plain props; nothing here reads a feed. Styles: gamesPages.css, under an `.rgp` ancestor.
 *
 *   <GameList>     one rail slice per game: the band edge, the placement as bold coloured text (a crown on a win), a title
 *                  + sub line, the hero art fading in, and the rank, rating change and date at the right.
 *   <GameDetail>   the open game: a banner (placement, player, hero, record, rank, Replay, Career), the facts as tiles, the
 *                  board as the real cards with whose board it is, the runes, and the lobby grid (pick one to show it above).
 *
 *   useHeldKey + useNearPrefetch   THE OPEN GAME ARRIVES WHOLE (see below): any page with a lobby read to wait for uses them.
 *
 * PERFORMANCE: static paint; only the open game's board mounts; its card FX stay still until pointed at.
 */
import { memo, useMemo, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import type { BoardSnapshot, BuffRow, MatchAncient, MatchDetails, RuneLiveState } from '@game/sim';
import { usePhLayer } from '../shell/usePhLayer';
import { sfx } from '../../sfx';
import type { RunCosmeticSnapshot } from '@game/progression';
import { GildedCrown, ReplayEye } from '../../menuIcons';
import { GameRank } from '../../gameRank';
import { StoredTeam } from '../../StoredTeam';
import { LbRunes } from '../../LadderBits';
import { bandOf, placeText, type GameBand } from '../../GameCard';
import { LobbyTiles, MiniBoard, SeatBoard, SeatRuneRow, ShowingLine, useLobbySeat } from '../../matchDetails/LobbyPicker';
import { SeatPower } from '../../matchDetails/SeatPower';
import { isPhone } from '../../deviceClass';
import { PhButton, PhFact, PhSelectList } from '../kit';
import './gamesPages.css';

/** The words for a placement: "Victory", "4th place", "No placement". */
export function placeWords(place: number | null): string {
  if (place === null || !(place > 0)) return 'No placement';
  return place === 1 ? 'Victory' : `${placeText(place)} place`;
}

/** THE PLACEMENT (owner ruling 2026-11-03: "for the ui overhaul i prefer this style placement", the production Recent
 *  Games list's): the ordinal as plain bold text in its band's colour (gold a win, green the top 4, rose after), a small
 *  gilded crown before a 1st, and the same colour as the row's left edge bar. No crest. The band, not the number, picks
 *  the colour, so a Duos team's 2nd of 2 reads as the loss it is. */
export function Place({ place, band, big }: { place: number | null; band: GameBand; big?: boolean }) {
  return (
    <span className={`rgp-ord b-${band}${big ? ' big' : ''}`} aria-label={placeWords(place)}>
      {band === 'won' && <span className="rgp-crown" aria-hidden="true"><GildedCrown /></span>}
      {placeText(place)}
    </span>
  );
}

/** The longest an open game waits for its lobby before it opens anyway (with ghost tiles). A cold read takes 0.4 to 0.9 s. */
export const HOLD_MS = 500;

/**
 * THE OPEN GAME ARRIVES WHOLE (round 11 critic: "board and lobby should arrive together with the banner"). The list moves
 * at once; the detail keeps showing the OLD game until the new one's data is in hand, then swaps in one frame. `null` = the
 * very first game, nothing to keep: the host shows an empty plate (`<GameDetailHold />`). After `holdMs` it opens anyway.
 *   wanted   the picked key
 *   ready    is this key's data in hand, synchronously?
 *   load     read it (cached and safe to call again)
 */
export function useHeldKey(wanted: string, ready: (key: string) => boolean, load: (key: string) => Promise<unknown>, holdMs = HOLD_MS): string | null {
  const [shown, setShown] = useState<string | null>(() => (ready(wanted) ? wanted : null));
  const fns = useRef({ ready, load });
  fns.current = { ready, load };
  useEffect(() => {
    if (fns.current.ready(wanted)) { setShown(wanted); return undefined; }
    let live = true;
    const open = (): void => { if (live) setShown(wanted); };
    const timer = window.setTimeout(open, holdMs);
    void fns.current.load(wanted).finally(open);
    return () => { live = false; window.clearTimeout(timer); };
  }, [wanted, holdMs]);
  return ready(wanted) ? wanted : shown;
}

/** Read the games around the selection ahead of the click, so a step to a neighbour opens at once. `load` must be cached. */
export function useNearPrefetch(keys: readonly string[], selected: string, load: (key: string) => unknown, radius = 2): void {
  const fn = useRef(load);
  fn.current = load;
  useEffect(() => {
    const at = keys.indexOf(selected);
    if (at < 0) return;
    for (let i = Math.max(0, at - radius); i <= Math.min(keys.length - 1, at + radius); i++) if (i !== at) fn.current(keys[i]!);
  }, [keys, selected, radius]);
}

/** The first game's place while it is held: the plate alone, so the banner, board and lobby then land together. */
export function GameDetailHold() {
  return <article className="rgp-detail rgp-hold" aria-busy="true" aria-label="Opening the game" />;
}

/**
 * A row's or banner's hero art. One hero: the plain picture, as it always was. TWO heroes (a Duos team; owner 2026-12-03:
 * "duos should show both heroes where the hero art is shown"): the same box, the same outer fade, holding both pictures,
 * the first player's on the left and the teammate's on the right, each faded into the other down a soft diagonal so both
 * faces show and the seam never reads as two pasted images. Static pictures decoded with the frame (`decoding="sync"`), the
 * box unchanged in size: no layout shift, nothing animated.
 */
export function HeroArt({ className, art, art2 }: { className: string; art?: string; art2?: string }) {
  if (!art) return null;
  if (!art2) return <img className={className} src={art} alt="" draggable={false} decoding="sync" />;
  return (
    <span className={`${className} rgp-pairart`} aria-hidden="true">
      <img className="rgp-pairart-a" src={art} alt="" draggable={false} decoding="sync" />
      <img className="rgp-pairart-b" src={art2} alt="" draggable={false} decoding="sync" />
    </span>
  );
}

export interface ListItem {
  key: string; place: number | null; band: GameBand; title: string; sub?: string; when?: string;
  rank?: number | null; delta?: number | null; art?: string; label: string;
  /** A DUOS row's second hero (the teammate's): the art is then the two heroes side by side (`HeroArt`). */
  art2?: string;
}

/** The rows in the first paint: a screenful and a little. The rest follow a moment later, off the page's first frame. */
export const FIRST_ROWS = 14;

/** The history: one rail slice per game, in the kit's keyboard list (Up / Down / Home / End). */
export const GameList = memo(function GameList({ items, selected, onPick, label, onNear }: {
  items: readonly ListItem[]; selected: string; onPick: (key: string) => void; label: string;
  /** The pointer came to rest on a row: read it ahead of the click. */
  onNear?: (key: string) => void;
}) {
  // Keep the picked row in view when the pick comes from OUTSIDE the list (a filter change). Never on mount (the first row
  // is in view, and a layout read in the commit cost 48 ms on open) and never for a press in the list (it is in view too;
  // the kit list scrolls its own keyboard moves). Scrolls only the list, never the phone's page.
  const ref = useRef<HTMLDivElement | null>(null);
  const [allRows, setAllRows] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setAllRows(true), 350); return () => window.clearTimeout(t); }, []);
  const at = items.findIndex((it) => it.key === selected);
  const rows = allRows ? items : items.slice(0, Math.max(FIRST_ROWS, at + 4));
  const prev = useRef(selected);
  const local = useRef(false);
  useEffect(() => {
    if (prev.current === selected) return;
    prev.current = selected;
    if (local.current) { local.current = false; return; }
    const box = ref.current;
    if (box && items[0]?.key === selected) { box.scrollTop = 0; return; } // a new feed or filter opens on its first game: no read
    const on = box?.querySelector<HTMLElement>('.rgp-item.sel')?.parentElement;
    if (!box || !on) return;
    const top = on.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top + on.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + on.offsetHeight - box.clientHeight;
  }, [selected, items]);
  return (
    <div className="rgp-listwrap" ref={ref}>
      <PhSelectList
        className="rgp-list" label={label} items={rows} keyOf={(it) => it.key} selected={selected}
        onSelect={(it) => { if (it.key !== selected) { local.current = true; onPick(it.key); } }}
        render={(it, on) => (
          <div className={`phk-row rgp-item b-${it.band}${on ? ' sel' : ''}`} aria-label={it.label} onPointerEnter={onNear ? () => onNear(it.key) : undefined}>
            <HeroArt className="phk-rowart rgp-itemart" art={it.art} art2={it.art2} />
            <Place place={it.place} band={it.band} />
            <span className="phk-rowwho">
              <span className="phk-rowtitle">{it.title}</span>
              {it.sub && <span className="phk-rowsub">{it.sub}</span>}
              {/* The date under the hero line; the rank and MMR change are the game's own to show (owner 2026-11-06: "remove the
                  date from the right and place it under the left column, delete the other stuff in that column"). */}
              {it.when && <span className="rgp-when">{isPhone() ? it.when.replace(/, \d.*$/, '') : it.when}</span>}
            </span>
          </div>
        )}
      />
    </div>
  );
});

/** `muted` greys the tile out: a fact the game does not have (a run that ended before round 9 has no Mid Game Strength). */
/** PHONES (owner 2026-12-16: "look more like the metric cards"): each fact is a card, so its name is one or two words. */
const PHONE_FACT_LABEL: Readonly<Record<string, string>> = { 'Gold spent': 'Gold', 'Final Health': 'Health', Health: 'Setting', Opponents: 'Versus', 'Mid Game Strength': 'Mid strength', 'Final Board Strength': 'Final strength' };
/** The date and the mode are already on the game's row and tab, and a Practice game's normal Health setting says nothing. */
export const phoneFacts = (facts: readonly GameFact[]): GameFact[] => facts.filter((f) => f.label !== 'Played' && f.label !== 'Mode' && !(f.label === 'Health' && String(f.value).startsWith('Normal'))).map((f) => ({ ...f, label: PHONE_FACT_LABEL[f.label] ?? f.label }));
/** Cards a row: up to five on one line, more split over two even lines (a last short line stretches to fill). */
export const factColumns = (n: number): number => (n <= 5 ? Math.max(1, n) : Math.ceil(n / 2));

export interface GameFact { label: string; value: ReactNode; tip?: string; muted?: boolean }

export interface GameDetailProps {
  place: number | null;
  /** The band, when the placement's own split does not fit. Absent = `bandOf(place)`. */
  band?: GameBand;
  who: string; heroName: string; art?: string;
  /** A Duos game's second hero (the teammate's): the banner shows both heroes, split down a soft diagonal (`HeroArt`). */
  art2?: string;
  /** The game's hero, for its hero power beside the runes (R-RESULTS-ANCIENT-01). Absent = the lobby's own seat's. */
  heroId?: string;
  /** The game's picked Ancient, read off the stored final board (`BoardSnapshot.ancient`) when the lobby has none. */
  ancient?: MatchAncient | null;
  record: string; recordTone: 'up' | 'down' | '';
  rank: number | null;
  facts: readonly GameFact[];
  /** A note beside the facts (a partial recording). */
  notice?: ReactNode;
  /** The lobby; absent until it lands, or when none was recorded (no lobby section). */
  match: MatchDetails | null | undefined;
  /** The lobby is still being read: its space is held by quiet ghost tiles, and it fades in when it lands. */
  matchPending?: boolean;
  /** Is this the viewer's own game ("Your board", "You" in the lobby)? */
  own: boolean;
  minions?: BoardSnapshot['minions']; skins: RunCosmeticSnapshot | null;
  runes: readonly string[]; runeLive?: RuneLiveState;
  /** Every run-wide buff the player had when the game ended (R-MATCH-SHOPBUFF-01, `finalBoardBuffs`). Null on a game that
   *  recorded none of it: then there is no button. */
  buffs?: readonly BuffRow[] | null;
  /** Null hides the button. */
  replay: { watchable: boolean; busy: boolean; unplayable: boolean; onWatch: (e: MouseEvent) => void; label: string } | null;
  /** Null hides the button (the Career page is already that player's). */
  career?: { disabled: boolean; onOpen: () => void; label: string } | null;
  /** A DUOS game (Recent Games' Duos tab, owner 2026-12-03: "give duos recent games this same appearance"): the board
   *  section shows its "Showing" line and both teammates' boards (each with its runes), and the lobby is the teams grouped
   *  (`useDuosParts`), in this detail's own sections. `match` is then null. */
  duos?: { showing: ReactNode; board: ReactNode; boardKey: string; lobby: ReactNode };
  /** Replaces the banner's hero name on its line (a Duos team: each player's medallion, name and hero). */
  whoLine?: ReactNode;
}

/** THE BUFFS BUTTON (R-MATCH-SHOPBUFF-01; owner 2026-11-16: "i dont want just shop buffs. i want gamewide buffs like gem buffs,
 *  shop buffs, spell buffs. everything that can show in the run-wide buffs section of a game"): a press opens a small plate
 *  with every run-wide buff the player had when the game ended, the same rows the in-game Buffs panel shows, biggest first. A second
 *  press, Escape or a press elsewhere closes it. */
/** A buff row's size: its numbers added up ("+5/+4" is 9, "+3" is 3). */
const buffAmount = (r: BuffRow): number => (r.value.match(/[0-9]+/g) ?? []).reduce((n, d) => n + Number(d), 0);
/** THE PLATE'S ORDER (owner 2026-11-16: "sort from highest amount to lowest amount"): biggest buff first, ties in the
 *  panel's own order. A Shop Stats source stays under Shop Stats, the sources biggest first among themselves. */
export function sortBuffRows(rows: readonly BuffRow[]): BuffRow[] {
  const big = (a: BuffRow, b: BuffRow): number => buffAmount(b) - buffAmount(a);
  const isSrc = (r: BuffRow): boolean => r.key.startsWith('tavern:');
  const srcs = rows.filter(isSrc).sort(big);
  return rows.filter((r) => !isSrc(r)).sort(big).flatMap((r) => (r.key === 'tavern' ? [r, ...srcs] : [r]));
}

export function RunBuffsButton({ rows: given, who }: { rows: readonly BuffRow[]; who: string }) {
  const rows = useMemo(() => sortBuffRows(given), [given]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  usePhLayer(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: PointerEvent): void => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('pointerdown', onDown, true); window.removeEventListener('keydown', onKey, true); };
  }, [open]);
  return (
    <div className="rgp-shopbuff" ref={ref}>
      <PhButton size="s" aria-expanded={open} aria-label={`${who}'s buffs`} onClick={() => { sfx.pulse(); setOpen((o) => !o); }}>
        <ReplayEye />Show Buffs
      </PhButton>
      {open && (
        <div className="rgp-sbpanel" role="dialog" aria-label="Buffs">
          <div className="rgp-sbhead">Buffs at the end of the game</div>
          {rows.length === 0
            ? <div className="rgp-sbnone">No buffs this game.</div>
            : rows.map((r) => (
              <div key={r.key} className={`rgp-sbrow${r.key.startsWith('tavern:') ? ' rgp-sbsrc' : ''}`}><span>{r.label}</span><b>{r.value}</b></div>
            ))}
        </div>
      )}
    </div>
  );
}

/** One fact tile (the kit's), with the game's hover tip when it has one. */
function Fact({ label, children, tip, muted }: { label: string; children: ReactNode; tip?: string; muted?: boolean }) {
  const tile = <PhFact label={label} value={children} />;
  if (!tip) return muted ? <span className="rgp-muted">{tile}</span> : tile;
  return <span className={`gtip rgp-tip${muted ? ' rgp-muted' : ''}`} data-tip={tip}>{tile}</span>;
}

const NO_MINIONS: never[] = [];
const GHOST_SEATS = [0, 1, 2, 3, 4, 5, 6, 7];

/** The lobby's place while it is read: the real grid and tile shape with nothing in it, so nothing moves when it lands. */
function LobbyGhost() {
  return (
    <div className="lp-tiles" aria-hidden="true">
      {GHOST_SEATS.map((i) => (
        <div key={i} className="lp-tile rgp-ghost">
          <span className="lp-tile-head">
            <span className="lp-chip-portrait"><i className="rgp-ghostface" /></span>
            <span className="lp-chip-txt"><span className="lp-chip-place">&nbsp;<span className="lp-tile-out">&nbsp;</span></span><span className="lp-chip-name">&nbsp;</span></span>
          </span>
          <MiniBoard minions={NO_MINIONS} />
        </div>
      ))}
    </div>
  );
}

export const GameDetail = memo(function GameDetail(p: GameDetailProps) {
  const band = p.band ?? bandOf(p.place);
  // Fades only when it was waited for: a revisit (the answer already in hand) paints as it always did.
  const waited = useRef(!!p.matchPending);
  const { seat, pick } = useLobbySeat(p.match);
  const selfSeat = p.match?.seats.find((x) => x.self);
  // A pick in the lobby (below the board) brings the board back into view; nothing moves when it is already on screen.
  const boardRef = useRef<HTMLElement | null>(null);
  // Only on a real change of seat (StrictMode runs effects twice), and it scrolls only the detail column, never the page.
  const shownSeat = useRef<string | null>(null);
  // A Duos game picks a TEAM (R-DUOS-GAME-TEAM-BOARDS-01): its boards come back into view the same way.
  const duosKey = p.duos && p.duos.boardKey !== 'own' ? p.duos.boardKey : null;
  useEffect(() => {
    const id = p.duos ? duosKey : seat?.id ?? null;
    if (id === shownSeat.current) return;
    shownSeat.current = id;
    const el = boardRef.current;
    const col = el?.closest<HTMLElement>('.rgp-detailcol');
    if (!el || !col || typeof col.scrollTo !== 'function') return;
    const top = el.getBoundingClientRect().top - col.getBoundingClientRect().top;
    if (top < 0) col.scrollTo({ top: col.scrollTop + top, behavior: 'smooth' });
  }, [seat?.id, duosKey]);
  const rp = p.replay;
  // PHONES (R-PHONE-MENUS-05): the facts are cards, and the Buffs button sits on the board's own line.
  const phone = isPhone();
  const facts = phone ? phoneFacts(p.facts) : p.facts;
  const buffs = p.buffs && !seat ? <RunBuffsButton rows={p.buffs} who={p.who} /> : null;
  const replayText = rp && (rp.busy ? 'Loading' : rp.unplayable || !rp.watchable ? 'No replay' : 'Replay');

  return (
    <article className={`rgp-detail b-${band}`} aria-label={`${p.who}, ${p.heroName}: ${placeWords(p.place)}`}>
      <header className="rgp-banner">
        <HeroArt className="rgp-bannerart" art={p.art} art2={p.art2} />
        <Place place={p.place} band={band} big />
        <div className="rgp-bannerwho">
          {(band === 'won' || band === 'none') && <span className={`rgp-verdict b-${band}`}>{placeWords(p.place)}</span>}
          <h2 className="rgp-name">{p.who}</h2>
          <span className="rgp-line">
            {p.whoLine ?? <span>{p.heroName}</span>}
            {p.record && <span className={`rgp-record ${p.recordTone}`}>{p.record}</span>}
            {p.rank != null && <GameRank divisionIndex={p.rank} />}
          </span>
        </div>
        <div className="rgp-bannerbtns">
          {rp && (
            <PhButton variant="primary" onClick={rp.onWatch} disabled={!rp.watchable || rp.busy || rp.unplayable} aria-label={rp.label}>
              <ReplayEye />{replayText}
            </PhButton>
          )}
          {p.career && (
            <PhButton onClick={p.career.onOpen} disabled={p.career.disabled} aria-label={p.career.label}>
              Career<span className="rgp-go" aria-hidden="true">›</span>
            </PhButton>
          )}
        </div>
      </header>

      <div className="rgp-facts" style={phone ? { '--fact-cols': factColumns(facts.length) } as CSSProperties : undefined}>
        {facts.map((f) => <Fact key={f.label} label={f.label} tip={f.tip} muted={f.muted}>{f.value}</Fact>)}
        {p.notice}
        {!phone && buffs}
      </div>

      {p.duos ? (
        <section className="rgp-boardsec rgp-duosboards" aria-label="The team's final boards" ref={boardRef}>
          {phone && buffs}
          {p.duos.showing}
          <div className="rgp-board"><div className={`rgp-boardin${p.duos.boardKey !== 'own' ? ' swap' : ''}`} key={p.duos.boardKey}>{p.duos.board}</div></div>
        </section>
      ) : (
      <section className="rgp-boardsec" aria-label="Final board" ref={boardRef}>
        {phone && buffs}
        {p.match
          ? <ShowingLine seat={seat} details={p.match} onBack={() => pick(null)} own={p.own} finalBoard />
          : (
            // The same line the lobby's arrival keeps, so the words do not change when it lands.
            <div className="lp-showing">
              <span className="lp-showing-v">{p.own ? 'Your final board' : `${p.who}'s final board`}</span>
              {p.matchPending && <span className="lp-hint">Pick a player in the lobby below to see their board</span>}
            </div>
          )}
        <div className="rgp-board"><div className={`rgp-boardin${seat ? ' swap' : ''}`} key={seat?.id ?? 'own'}>
          {seat ? <SeatBoard seat={seat} own={p.own} noReveal /> : p.minions && p.minions.length > 0
            ? <StoredTeam minions={p.minions} skins={p.skins} noReveal />
            : p.matchPending
              ? <div className="rgp-boardghost" aria-hidden="true" />
              : <div className="rgp-none">No board recorded for this game</div>}
        </div></div>
        <div className="rgp-runes">
          {/* WHOSE POWER, WITH ITS ANCIENT (R-RESULTS-ANCIENT-01): the shown board's hero power, ahead of its runes. */}
          {seat
            ? <SeatPower heroId={seat.heroId} ancient={seat.ancient} who={seat.name} />
            : <SeatPower heroId={p.heroId ?? selfSeat?.heroId} ancient={selfSeat?.ancient ?? p.ancient} who={p.who} />}
          {seat ? <SeatRuneRow seat={seat} /> : <LbRunes runes={p.runes} live={p.runeLive} empty="No runes taken" />}
        </div>
      </section>
      )}

      {p.duos && (
        <section className="rgp-lobby" aria-label="Teams in this game">
          <header className="rgp-lobbyhead"><h3>Lobby</h3></header>
          {p.duos.lobby}
        </section>
      )}

      {(p.match || p.matchPending) && (
        <section className={`rgp-lobby${p.match && waited.current ? ' fadein' : ''}`} aria-label="Players in this lobby" aria-busy={!p.match}>
          <header className="rgp-lobbyhead"><h3>Lobby</h3></header>
          {p.match ? <LobbyTiles details={p.match} selectedId={seat?.id ?? null} onPick={pick} own={p.own} /> : <LobbyGhost />}
        </section>
      )}
    </article>
  );
});

/** A page's games as one list + detail: the two columns of `.rgp-split`. */
export interface GameSplitView {
  items: readonly ListItem[]; selected: string; onPick: (key: string) => void; label: string;
  /** Any listed game's detail: the panel may still be showing the old one while the new one's lobby is read. */
  detailOf: (key: string) => GameDetailProps | null;
  /** Is this game's lobby in hand, synchronously? */
  ready: (key: string) => boolean;
  /** Read it (cached and safe to call again). */
  load: (key: string) => Promise<unknown>;
}

export function GameSplitPh({ view }: { view: GameSplitView }) {
  // The open game arrives whole, and its neighbours are read ahead: the same rule as Recent Games.
  const shownKey = useHeldKey(view.selected, view.ready, view.load);
  const sig = view.items.map((it) => it.key).join('|');
  const keys = useMemo(() => (sig ? sig.split('|') : []), [sig]);
  useNearPrefetch(keys, view.selected, view.load);
  const detail = shownKey ? view.detailOf(shownKey) : null;
  return (
    <div className="rgp-split">
      <GameList items={view.items} selected={view.selected} onPick={view.onPick} label={view.label} onNear={view.load} />
      <div className="rgp-detailcol">{detail ? <GameDetail key={shownKey} {...detail} /> : <GameDetailHold />}</div>
    </div>
  );
}

const GHOST_ROWS = [0, 1, 2, 3, 4, 5, 6, 7];
/** A first read: the list + detail's final layout with nothing in it, so nothing jumps when the games land. */
export function GameSplitGhost({ label }: { label: string }) {
  return (
    <div className="rgp-split" role="status" aria-busy="true" aria-label={label}>
      <div className="rgp-listwrap"><div className="rgp-list phk-selist" aria-hidden="true">{GHOST_ROWS.map((i) => <div key={i} className="phk-row rgp-item rgp-rowghost" />)}</div></div>
      <div className="rgp-detailcol" aria-hidden="true">
        <div className="rgp-detail">
          <div className="rgp-banner" />
          <div className="rgp-facts rgp-factsghost" />
          <section className="rgp-boardsec"><div className="rgp-board"><div className="rgp-boardghost" /></div></section>
          <section className="rgp-lobby"><header className="rgp-lobbyhead"><h3>Lobby</h3></header><LobbyGhost /></section>
        </div>
      </div>
    </div>
  );
}
