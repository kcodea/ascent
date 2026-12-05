/**
 * THE LOBBY INSPECTOR (owner pick 2026-12-04, mockup "Concept C"; R-VERSUS-LOBBY-INSPECTOR-01): the Versus lobby browser.
 * It opens from the Versus side panel's Open rooms tab (no new nav tab: the owner's "limit our menus") and covers the home
 * until it closes (Back, Esc, or a join).
 *
 *   LEFT    the public lobbies, grouped Friends / Open seats / In progress (`pages/versusLobbies.ts`), a mode filter, and
 *           Quick join + Create lobby. One row per lobby: the seated players' portraits with the open seats, the name, its
 *           tags, the seat count and the watchers. Arrow keys move through the list.
 *   RIGHT   the selected lobby in full: the party home's own showcase cards (record, title, rank, Host badge) laid out as
 *           the room lays them out, the rules (mode and modifier), who is watching, and Join for the open seat or team. A
 *           running lobby is watched through the Live Games path (`versus:<ref>`, `watchGame`), never joined.
 *
 * DEGRADES CLEANLY against a Worker without the listing's seat data: the row shows the host, the preview the host's card and
 * "N of M seats taken", Join lands in the room and takes a free seat from the room itself, and the Friends group is hidden.
 *
 * PERFORMANCE: static paint, one-shot transitions only. The rows are memoised on primitive props (the list re-renders on
 * every 5 s poll with fresh objects); only the one selected lobby reads records and titles (`useSeatData`).
 */
import { memo, useCallback, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { parseCosmeticSnapshot } from '@game/progression';
import type { VersusGroupSeat } from '@game/sim';
import { heroThumb } from '../art';
import arenaBlur from '../art/versus/arena-blur.webp';
import { absoluteCssUrl } from '../floatConfig';
import { useShowOpponentCosmetics } from '../cosmetics/opponentCosmetics';
import { watchGame } from '../friends/friendsGo';
import { useFriends } from '../friends/friendsStore';
import { Icon } from '../Icon';
import { currentUserId } from '../identity';
import { liveWatchTargetOf, VERSUS_LIVE_PREFIX } from '../live/liveTargets';
import { sfx } from '../sfx';
import { opponentSkins } from '../skins/skins';
import { versusModifierName } from '../versus/versusOptionsUi';
import { versusRoomRef, type VersusRoomSeatSummary, type VersusRoomSummary } from '../versus/versusRemote';
import { playerCardArt, useSeatData } from '../versus/versusSeatCard';
import { joinRoom, takeSeat, useVersus } from '../versus/versusStore';
import { PhButton, PhEmpty, PhPage, PhSegmented, PhShowcaseCard, PhShowcaseGhost, PhShowcaseInvite, type PhCardSize } from './kit';
import { normalizeVersusOptions } from '@game/sim';
import {
  joinSeatLabel, lobbyAction, lobbyCountText, lobbyFree, lobbyGroups, lobbyHasFriend, lobbySeats, lobbyStatusTag, pickJoinSeat, quickJoinPick,
} from './pages/versusLobbies';
import { roomCounts, roomModeOf, roomModeShort, roomTitleOf, seatCap, seatTeams, seatText, VERSUS_OFFLINE_TEXT, VERSUS_ROOM_MODES, type RoomFilter } from './pages/versusPh';
import { usePartyRoom } from './partyHomeFlag';
import { sampleFriends } from './sample';
import { sampleJoin, useSampleRoom } from './sampleRoom';
import { usePhLayer } from './shell/usePhLayer';
import { HOST_BADGE, recordEyebrow, roomMirrored, useFace, useVersusRoomList } from './versusRoomHome';
import './pages/versusLobbies.css';

const FILTERS: readonly { value: RoomFilter; short: string }[] = [
  { value: 'all', short: 'All' }, { value: 'duel', short: '1v1' }, { value: 'group', short: 'Group' }, { value: 'duos', short: 'Duos' },
];

/** A seat's portrait for a list row (the 256 px thumbnail). */
const seatArt = (avatar: string | null): string => heroThumb(playerCardArt({ avatar, favoriteHero: null, cosmetics: null })) ?? '';

/** The row's portraits as one string (stable for the row's memo): seat arts in seat order, '' for an open seat, and where
 *  the VS mark sits. Without seat data: the host's portrait alone. */
function miniOf(r: VersusRoomSummary, showOpp: boolean): { arts: string; vsAt: number } {
  const mode = roomModeOf(r.options);
  const seats = lobbySeats(r);
  if (!seats) {
    const prof = r.hostProfile ?? {};
    const art = heroThumb(playerCardArt({ avatar: typeof prof.avatar === 'string' && prof.avatar ? prof.avatar : null, favoriteHero: null, cosmetics: opponentSkins(showOpp, parseCosmeticSnapshot(prof.cosmetics) ?? null) })) ?? '';
    return { arts: art, vsAt: -1 };
  }
  return { arts: [...seats.values()].map((s) => (s ? seatArt(s.avatar) : '')).join('|'), vsAt: mode === 'duel' ? 1 : mode === 'duos' ? 2 : -1 };
}

export function VersusLobbyInspector({ onClose, onCreate }: { onClose: () => void; onCreate: () => void }) {
  usePhLayer(true, onClose);
  const sampleOn = usePartyRoom();
  const { rooms, loading, offline, retrying, retry } = useVersusRoomList(true);
  const friendsList = useFriends((s) => s.list);
  const friendIds = useMemo(() => new Set((sampleOn ? sampleFriends() : friendsList?.friends ?? []).map((f) => f.userId)), [sampleOn, friendsList]);
  const isFriend = useCallback((id: string) => friendIds.has(id), [friendIds]);
  const [filter, setFilter] = useState<RoomFilter>('all');
  const groups = useMemo(() => lobbyGroups(rooms, filter, isFriend), [rooms, filter, isFriend]);
  const order = useMemo(() => groups.flatMap((g) => g.rooms), [groups]);
  const counts = useMemo(() => roomCounts(rooms), [rooms]);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = order.find((r) => r.id === picked) ?? order[0] ?? null;
  const liveHeld = useVersus((s) => s.room);
  const sampleHeld = useSampleRoom((s) => s.room);
  const held = sampleOn ? sampleHeld : liveHeld;
  const error = useVersus((s) => s.error);
  const [busy, setBusy] = useState(false);
  const showOpp = useShowOpponentCosmetics();
  const listRef = useRef<HTMLDivElement>(null);

  const select = useCallback((id: string) => { sfx.tick(); setPicked(id); }, []);
  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    if (order.length === 0) return;
    const at = Math.max(0, order.findIndex((r) => r.id === selected?.id));
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? order.length - 1 : Math.min(order.length - 1, Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1)));
    const id = order[next]!.id;
    select(id);
    listRef.current?.querySelector<HTMLElement>(`[data-lobby="${CSS.escape(id)}"]`)?.focus();
  };

  /** Join: into the room through the store's own join, then the seat (the wanted one, else a free one on its team). */
  const join = async (r: VersusRoomSummary, wanted: VersusGroupSeat | null): Promise<void> => {
    sfx.pulse();
    if (sampleOn) { sampleJoin(r); onClose(); return; }
    setBusy(true);
    try {
      await joinRoom(r.id, 'player');
      const room = useVersus.getState().room;
      if (room?.id !== r.id) return; // refused: the store's error line says why
      // Already seated (the stands were full, so the join took a seat): stay there.
      const me = room.members.find((m) => m.userId === currentUserId());
      const seat = room.status === 'open' && me?.role === 'spectator' ? pickJoinSeat(roomModeOf(room.options), room.members, wanted) : null;
      if (seat) await takeSeat(seat);
      onClose();
    } finally { setBusy(false); }
  };
  /** Watch: a running lobby through the Live Games path (`versus:<ref>`); an open, full one from its stands. */
  const watch = async (r: VersusRoomSummary): Promise<void> => {
    sfx.pulse();
    if (sampleOn) { sampleJoin(r); onClose(); return; }
    setBusy(true);
    try {
      if (r.status === 'open') {
        await joinRoom(r.id, 'spectator');
        if (useVersus.getState().room?.id === r.id) onClose();
      } else if (await watchGame(liveWatchTargetOf(VERSUS_LIVE_PREFIX + versusRoomRef(r)))) onClose();
    } finally { setBusy(false); }
  };
  const quick = quickJoinPick(groups, held?.id ?? null);

  let left: JSX.Element;
  if (offline) {
    left = <PhEmpty title={VERSUS_OFFLINE_TEXT} sub="Your other modes still work."
      action={<PhButton variant="primary" disabled={retrying} onClick={() => { sfx.pulse(); retry(); }}>{retrying ? 'Trying' : 'Retry'}</PhButton>} />;
  } else if (order.length === 0) {
    left = <PhEmpty title={loading ? 'Looking for lobbies' : 'No lobbies open'} sub={loading ? undefined : 'Create one and invite a friend. This list updates by itself.'} />;
  } else {
    left = (
      // A listbox of option buttons: one tab stop (the selected row), arrow keys move the selection.
      <div ref={listRef} className="vli-list" role="listbox" aria-label="Versus lobbies" onKeyDown={onKey}>
        {groups.map((g) => (
          <div key={g.id} className="vli-group" role="group" aria-label={g.label}>
            <div className="vli-grp" aria-hidden="true">{g.label}</div>
            {g.rooms.map((r) => {
              const mode = roomModeOf(r.options);
              const tag = lobbyStatusTag(r);
              const mini = miniOf(r, showOpp);
              return (
                <LobbyRow key={r.id} id={r.id} title={roomTitleOf(r.name, mode)} tag={tag.text} tone={tag.tone} modeShort={roomModeShort(mode)}
                  friend={lobbyHasFriend(r, isFriend)} friendsOnly={!!r.friendsOnly} mine={held?.id === r.id} players={r.players} cap={seatCap(r)}
                  watching={r.spectators} arts={mini.arts} vsAt={mini.vsAt} free={lobbyFree(r)} selected={selected?.id === r.id} onSelect={select} />
              );
            })}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="vli" role="region" aria-label="Versus lobbies">
      <PhPage wide className="vli-page" title="Versus Lobbies" back={{ label: 'Back', onClick: () => { sfx.pulse(); onClose(); } }}
        actions={<>
          <span className="vli-sub">Pick a lobby to see who is in it.</span>
          {!offline && <span className="vli-count"><i aria-hidden="true" />{lobbyCountText(rooms)}</span>}
        </>}>
        <div className="vli-body">
          <div className="vli-left">
            <PhSegmented label={undefined} value={filter} onPick={(v) => { sfx.tick(); setFilter(v); }}
              options={FILTERS.map((f) => ({ value: f.value, label: <span className="vli-segl">{f.short}<em>{counts[f.value]}</em></span> }))} />
            {left}
            <div className="vli-leftfoot">
              <PhButton size="m" disabled={!quick || !!held || busy} onClick={() => { if (quick) void join(quick, null); }}>Quick join</PhButton>
              <PhButton size="m" variant="primary" disabled={!!held} onClick={() => { sfx.pulse(); onCreate(); }}>Create lobby</PhButton>
            </div>
          </div>
          {selected
            ? <LobbyPreview key={selected.id} r={selected} friend={lobbyHasFriend(selected, isFriend)} mine={held?.id === selected.id} blocked={!!held} busy={busy}
                error={sampleOn ? null : error} onJoin={(seat) => void join(selected, seat)} onWatch={() => void watch(selected)} />
            : <section className="vli-prev vli-prevempty" style={{ '--vli-bg': absoluteCssUrl(arenaBlur) } as CSSProperties} aria-label="Lobby preview">
                <PhEmpty title="Pick a lobby" sub="Its players and rules show here." />
              </section>}
        </div>
      </PhPage>
    </div>
  );
}

/** One lobby in the list. Every prop is a primitive (or the stable `onSelect`), so the memo holds across polls. */
const LobbyRow = memo(function LobbyRow({ id, title, tag, tone, modeShort, friend, friendsOnly, mine, players, cap, watching, arts, vsAt, free, selected, onSelect }: {
  id: string; title: string; tag: string; tone: 'seats' | 'full' | 'live'; modeShort: string; friend: boolean; friendsOnly: boolean; mine: boolean;
  players: number; cap: number; watching: number; arts: string; vsAt: number; free: number; selected: boolean; onSelect: (id: string) => void;
}) {
  const list = arts.split('|');
  return (
    <button type="button" role="option" aria-selected={selected} tabIndex={selected ? 0 : -1} data-lobby={id}
      className={`vli-row${selected ? ' sel' : ''}`} onClick={() => onSelect(id)} onFocus={() => { if (!selected) onSelect(id); }}
      aria-label={`${title}. ${modeShort}. ${tag}. ${players} of ${cap} seats taken. ${watching} watching${friend ? '. A friend is here' : ''}`}>
      <span className="vli-mini" aria-hidden="true">
        {list.map((a, i) => (
          <span key={i} className="vli-minislot">
            {i === vsAt && <span className="vli-v">VS</span>}
            {a ? <img src={a} alt="" draggable={false} decoding="sync" /> : <i>+</i>}
          </span>
        ))}
        {vsAt < 0 && list.length === 1 && free > 0 && <i>+</i>}
      </span>
      <span className="vli-tx">
        <b>{title}</b>
        <span className="vli-tags">
          <span className={`vli-tag t-${tone}`}>{tone === 'live' && <span className="vli-dot" />}{tag}</span>
          <span className="vli-tag t-mode">{modeShort}</span>
          {mine && <span className="vli-tag t-yours"><Icon name="crown" />Yours</span>}
          {friend && <span className="vli-tag t-friend"><Icon name="friends" />Friend</span>}
          {friendsOnly && <span className="vli-tag t-lock"><Icon name="lock" />Friends only</span>}
        </span>
      </span>
      <span className="vli-side" aria-hidden="true">
        <span className="vli-cnt">{players}<small>/{cap}</small></span>
        <span className="vli-watch"><Icon name="eye" />{watching}</span>
      </span>
    </button>
  );
});

/** The selected lobby in full. */
function LobbyPreview({ r, friend, mine, blocked, busy, error, onJoin, onWatch }: {
  r: VersusRoomSummary; friend: boolean; mine: boolean; blocked: boolean; busy: boolean; error: string | null;
  onJoin: (seat: VersusGroupSeat | null) => void; onWatch: () => void;
}) {
  const mode = roomModeOf(r.options);
  const seats = lobbySeats(r);
  const title = roomTitleOf(r.name, mode);
  const tag = lobbyStatusTag(r);
  const action = lobbyAction(r);
  const modifier = normalizeVersusOptions(r.options).modifiers[0] ?? null;
  // ONE batched read for the selected lobby only: every seated account (or the host's alone, without seat data).
  const ids = seats ? [...seats.values()].flatMap((s) => (s ? [s.userId] : [])) : r.hostUserId ? [r.hostUserId] : [];
  const data = useSeatData(ids, ids.join(','));
  const canJoin = action.kind === 'join' && !blocked && !busy;
  const size: PhCardSize = mode === 'duel' || !seats ? 'half' : 'compact';

  const card = (seat: VersusGroupSeat, s: VersusRoomSeatSummary | null, i: number): JSX.Element => s
    ? <PreviewSeat key={seat} s={s} i={i} size={size} mirrored={roomMirrored(mode, seat)} host={s.userId === r.hostUserId} server={data.get(s.userId)} />
    : (
      <PhShowcaseGhost key={seat} size={size} index={i} className="vli-open"
        label={canJoin ? `Open seat. ${joinSeatLabel(mode, seat)}` : 'Open seat'} onClick={canJoin ? () => onJoin(seat) : undefined}>
        <PhShowcaseInvite label="Open seat" sub={r.status !== 'open' ? undefined : canJoin ? joinSeatLabel(mode, seat) : 'Waiting for a player'} />
      </PhShowcaseGhost>
    );

  let lineup: JSX.Element;
  if (!seats) {
    // An older Worker: the host only, and the count.
    const host: VersusRoomSeatSummary = { seat: 'p1', userId: r.hostUserId ?? `host:${r.id}`, name: r.hostName ?? 'Host', avatar: typeof r.hostProfile?.avatar === 'string' ? r.hostProfile.avatar : null };
    lineup = (
      <div className="vli-lineup phs-lineup">
        <PreviewSeat s={host} i={0} size="half" mirrored={false} host server={r.hostUserId ? data.get(r.hostUserId) : undefined} />
        <div className="vli-unknown"><b>{seatText(r)}</b><span>See everyone once you join.</span></div>
      </div>
    );
  } else {
    const teams = seatTeams(mode);
    let k = 0;
    const cards = teams.map((t) => t.map((s) => card(s, seats.get(s) ?? null, k++)));
    lineup = mode === 'duos' ? (
      <div className="vli-lineup phs-lineup teams">
        <div className="phs-team" role="group" aria-label="Team 1"><span className="ph-pairlbl vli-teamlbl">Team 1</span>{cards[0]}</div>
        <span className="phs-vs" aria-hidden="true">VS</span>
        <div className="phs-team" role="group" aria-label="Team 2"><span className="ph-pairlbl vli-teamlbl">Team 2</span>{cards[1]}</div>
      </div>
    ) : mode === 'duel' ? (
      <div className="vli-lineup phs-lineup duel">{cards[0]}<span className="phs-vs" aria-hidden="true">VS</span>{cards[1]}</div>
    ) : <div className="vli-lineup phs-lineup grid">{cards[0]}</div>;
  }

  return (
    <section className="vli-prev" style={{ '--vli-bg': absoluteCssUrl(arenaBlur) } as CSSProperties} aria-label={`${title}, preview`}>
      <header className="vli-hd">
        <div>
          <div className="vli-tags">
            <span className={`vli-tag t-${tag.tone}`}>{tag.tone === 'live' && <span className="vli-dot" />}{tag.text}</span>
            <span className="vli-tag t-mode">{roomModeShort(mode)}</span>
            {friend && <span className="vli-tag t-friend"><Icon name="friends" />Friend</span>}
            {r.friendsOnly && <span className="vli-tag t-lock"><Icon name="lock" />Friends only</span>}
          </div>
          <h2>{title}</h2>
          <p>{VERSUS_ROOM_MODES.find((m) => m.id === mode)?.desc}</p>
        </div>
        <span className="vli-watch big"><Icon name="eye" />{r.spectators} watching</span>
      </header>
      <div className="vli-stage">{lineup}</div>
      <footer className="vli-ft">
        <div className="vli-rules">
          <span className="vli-rule">Mode<b>{roomModeShort(mode)}</b></span>
          <span className="vli-rule">Modifier<b>{modifier ? versusModifierName(modifier) : 'None'}</b></span>
          <span className="vli-rule">Watching<b>{r.spectators}</b></span>
        </div>
        {(error || (blocked && !mine && action.kind === 'join')) && (
          <span className="vli-note" role="status">{error ?? 'Leave your room to join another.'}</span>
        )}
        <div className="vli-btns">
          {mine ? <span className="vli-note">This is your lobby.</span> : action.kind === 'watch_live' ? (
            <PhButton variant="primary" size="l" disabled={busy} onClick={onWatch}><Icon name="eye" />Watch</PhButton>
          ) : (
            <>
              <PhButton size="l" disabled={busy || blocked} onClick={onWatch}><Icon name="eye" />Watch</PhButton>
              {action.kind === 'join' && (
                <PhButton variant="primary" size="l" className="vli-join" disabled={!canJoin} onClick={() => onJoin(action.seat)}>{action.label}</PhButton>
              )}
            </>
          )}
        </div>
      </footer>
    </section>
  );
}

/** A seated player's showcase card, read-only (out of the tab order: the list and Join are the controls). */
function PreviewSeat({ s, i, size, mirrored, host, server }: {
  s: VersusRoomSeatSummary; i: number; size: PhCardSize; mirrored: boolean; host: boolean; server: Parameters<typeof useFace>[1];
}) {
  const member = useMemo(() => ({ userId: s.userId, displayName: s.name, profile: s.avatar ? { avatar: s.avatar } : {} }), [s.userId, s.name, s.avatar]);
  const face = useFace(member, server, false);
  return (
    <div className="vli-cardwrap" ref={(el) => { el?.setAttribute('inert', ''); }}>
      <PhShowcaseCard size={size} index={i} mirrored={mirrored} label={`${face.name}${host ? ', host' : ''}`} name={face.name} art={face.art}
        eyebrow={recordEyebrow(face.record) || ' '} titleId={face.titleId} rank={face.rank} badge={host ? HOST_BADGE : undefined} />
    </div>
  );
}
