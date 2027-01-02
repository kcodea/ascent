/**
 * THE COMMAND RAIL's DRAWERS (owner 2026-12-04, Concept C, R-PH-RAIL-01 / -02): what Friends, Chat and Alerts show beside the
 * rail on desktop menus. Built from the shell kit and the friends surfaces' existing data and actions only:
 *
 *  - FRIENDS: tabs (Friends with the online count | Requests with a badge), your own card (hero art faded from the left,
 *    name, status, Name#tag with a copy button, rank crest), your party strip (round portraits, empty "+" seats that open
 *    the home's invite picker where the mode takes a party), the search / add field, then the friends grouped by what you
 *    can do with them now: In your party, In a game, Online, Offline (collapsed). Rows wear the Live Games art strip: faded
 *    hero art on the left edge, a status colour edge, the name and the richest presence the data has. Message, Spectate
 *    and Invite show on hover / focus; right-click keeps the friend menu.
 *  - CHAT: the open conversations, newest first, each opening the existing chat window.
 *  - ALERTS: friend requests waiting and open invites, with Accept / Decline.
 *
 * Guests, a build without the online service, loading and empty each get one clear line. Rows are memoized; nothing here
 * ticks or reads layout. Motion is CSS only (rail.css), one-shot transform / opacity.
 */
import { FadeImg } from '../../FadeImg';
import { memo, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { avatarSrc, heroThumb } from '../../art';
import { Icon } from '../../Icon';
import { remoteEnabled } from '../../remoteBoards';
import { RankCrest } from '../../rank/RankBar';
import { rankLabel } from '../../rank/rankFormat';
import { useCurrentRank } from '../../rank/rankSource';
import { heroPortrait, opponentSkins } from '../../skins/skins';
import { sfx } from '../../sfx';
import { anyPageOpen, useGame, tempHandle } from '../../store';
import { playerCardArt } from '../../versus/versusSeatCard';
import { cardSkins, handleOf, sortFriends } from '../../friends/friendBits';
import {
  acceptRequest, addFriendByHandle, answerInvite, blockPlayer, cancelRequest, declineRequest, friendsAccount, iAmPlaying, inviteFriend, lastSeenText, modeText,
  openInvites, useFriends, useFriendsListLoop,
} from '../../friends/friendsStore';
import { activityText, ORD } from '../../friends/gameStatus';
import type { Friend, FriendCard, FriendInvite } from '../../friends/friendsRemote';
import { inviteText } from '../../friends/InviteNotice';
import { friendMenuEatsClick, friendMenuHandlers } from '../../friends/FriendMenu';
import { FINISH_FIRST, runFriendMenu } from '../../friends/friendsGo';
import { liveFriends, useDm } from '../../friends/dm/dmStore';
import { openDm, useFriendsDock } from '../../friends/dock/dockStore';
import { isDuosParty, useVersus } from '../../versus/versusStore';
import { versusRoomRef } from '../../versus/versusRemote';
import { useShowOpponentCosmetics } from '../../cosmetics/opponentCosmetics';
import { PhButton, PhEmpty, PhTabs } from '../kit';
import { sampleChats, sampleFriends, sampleRequests } from '../sample';
import { usePartyDemo, usePartyRoom } from '../partyHomeFlag';
import { closeRail, usePhShell, type PhInvite } from './shellStore';

/** The sample data stands in for a backend (`?partydemo=1` / the sample room switch, DEV). */
export function useSocialDemo(): boolean {
  const room = usePartyRoom();
  const demo = usePartyDemo();
  return demo || room;
}

/** Friends as shown now: the live list with the hub's presence laid over it, else the sample. */
export function useSocialFriends(demo: boolean): Friend[] {
  const list = useFriends((s) => s.list);
  const peers = useDm((s) => s.peers);
  return useMemo(() => (demo ? sampleFriends() : sortFriends(liveFriends(list?.friends, peers))), [demo, list, peers]);
}

/** The art strip's picture for a card (their chosen picture through "Show opponent cosmetics", else their hero). */
function cardArt(c: FriendCard, showOpp: boolean): string | undefined {
  return heroThumb((showOpp ? avatarSrc(c.avatar) : undefined) ?? heroPortrait(c.favoriteHero, opponentSkins(showOpp, cardSkins(c))));
}

/** The richest presence the data carries, as [lead, rest]: "Ranked" + "Round 7 · 3rd place", "Online" + "Main menu". */
export function presenceParts(f: Pick<Friend, 'status' | 'mode' | 'lastSeen' | 'activity' | 'game'>, now = Date.now()): [string, string | null] {
  if (f.status === 'in_game') {
    const lead = modeText(f.mode ?? f.game?.mode) ?? 'In a game';
    const g = f.game;
    if (!g) return [lead, null];
    const bits = [`Round ${g.round}`];
    if (g.place) bits.push(`${ORD(g.place.rank)} place`);
    else bits.push(g.phase === 'combat' ? 'Fighting' : g.phase === 'hero' ? 'Picking a hero' : 'Shop');
    return [lead, bits.join(' · ')];
  }
  if (f.status === 'online') {
    if (f.activity) {
      const [line, detail] = activityText(f.activity, modeText);
      return [line, detail ?? null];
    }
    if (f.mode === 'versus_room') return ['In a Versus room', null];
    return ['Online', null];
  }
  return [lastSeenText(f.lastSeen, now), null];
}

// ── THE DRAWER'S HEAD ─────────────────────────────────────────────────────────────────────────────────────

/** A drawer's title row: the title, then a close chevron (it points at the rail the drawer slides back into). */
export function RailHead({ title, onClose, closeLabel }: { title: ReactNode; onClose?: () => void; closeLabel?: string }): JSX.Element {
  return (
    <div className="phr-head">
      <span className="phr-title">{title}</span>
      {onClose && (
        <button type="button" className="phr-x" aria-label={closeLabel ?? 'Close'} onClick={() => { sfx.pulse(); onClose(); }}>
          <Icon name="chevron" />
        </button>
      )}
    </div>
  );
}

/** A group header: a gold label, the count, a hairline. Collapsible when `open` is given. */
export function RailGroup({ label, count, open, onToggle, muted }: { label: string; count?: number; open?: boolean; onToggle?: () => void; muted?: boolean }): JSX.Element {
  const inner = (
    <>
      <span className="phr-grplbl">{label}</span>
      {count != null && <span className="phr-grpcount">{count}</span>}
      <i className="phr-grpline" aria-hidden="true" />
      {onToggle && <span className={`phr-grpchev${open ? ' open' : ''}`} aria-hidden="true"><Icon name="chevron" /></span>}
    </>
  );
  return onToggle
    ? <button type="button" className={`phr-grp press${muted ? ' muted' : ''}`} aria-expanded={!!open} onClick={() => { sfx.tick(); onToggle(); }}>{inner}</button>
    : <div className={`phr-grp${muted ? ' muted' : ''}`} role="heading" aria-level={3}>{inner}</div>;
}

// ── FRIENDS ───────────────────────────────────────────────────────────────────────────────────────────────

interface DrawerProps { onClose?: () => void; closeLabel?: string; /** Draw the title row (the home's docked drawer has its own, which holds still). */ head?: boolean }

type FriendsTab = 'friends' | 'requests';

export function FriendsDrawer({ onClose, closeLabel, head = true }: DrawerProps): JSX.Element {
  const demo = useSocialDemo();
  const sampleRoomOn = usePartyRoom();
  const account = friendsAccount();
  const live = remoteEnabled() && account && !demo;
  useFriendsListLoop(!!live);
  const list = useFriends((s) => s.list);
  const failed = useFriends((s) => s.listFailed);
  const flash = useFriends((s) => s.flash);
  const openAccountPanel = useGame((s) => s.openAccountPanel);
  const invite = usePhShell((s) => s.invite);
  const pulse = usePhShell((s) => s.friendsPulse);
  const room = useVersus((s) => s.room);
  const friends = useSocialFriends(demo);
  const incoming = demo ? sampleRequests() : list?.incoming ?? [];
  const outgoing = demo ? [] : list?.outgoing ?? [];
  const [tab, setTab] = useState<FriendsTab>('friends');
  const [query, setQuery] = useState('');
  const online = friends.filter((f) => f.status !== 'offline').length;
  const versusRoom = room && !isDuosParty(room) && room.status === 'open' ? room : null;
  const roomMembers = sampleRoomOn ? invite.members : versusRoom ? versusRoom.members.map((m) => m.userId) : [];

  let body: ReactNode;
  if (!demo && !remoteEnabled()) body = <PhEmpty title="Friends are offline" sub="The online service is not connected on this build, so invites are off." />;
  else if (!demo && !account) {
    body = <PhEmpty title="Sign in to add friends" sub="Friends and invites need a saved account."
      action={<PhButton variant="primary" onClick={() => { sfx.pulse(); closeRail(); openAccountPanel(); }}>Sign in</PhButton>} />;
  } else if (!demo && !list) body = <PhEmpty title={failed ? 'Friends are not available right now' : 'Finding your friends'} />;
  else if (tab === 'requests') body = <RequestsList incoming={incoming} outgoing={outgoing} demo={demo} />;
  else body = <FriendGroups friends={friends} query={query} invite={invite} roomMembers={roomMembers} versusRoom={versusRoom} demo={demo} />;

  const ready = demo || (live && !!list);
  return (
    <div className="phr-friends">
      {pulse > 0 && <span key={pulse} className="ph-fpulse" aria-hidden="true" />}
      {head && <RailHead title="Friends" onClose={onClose} closeLabel={closeLabel ?? 'Close friends'} />}
      {ready && (
        <div className="phr-tabs">
          <PhTabs label="Friends view" value={tab} onChange={(t) => { sfx.pulse(); setTab(t); }}
            tabs={[
              { id: 'friends', label: <span className="phr-tablbl">Friends<i className="phr-online">{online}</i></span> },
              { id: 'requests', label: 'Requests', count: incoming.length },
            ]} />
        </div>
      )}
      {/* The search / add field is the list's filter: pinned right under the tabs, never in the middle of the list (owner
          2026-12-04, round 2). The self card is first in the list; the party shows only when there is one, above the groups. */}
      {ready && tab === 'friends' && <AddField disabled={demo} value={query} onChange={setQuery} />}
      <div className="phr-scroll">
        <SelfCard demo={demo} invite={demo || account ? invite : null} />
        {(demo || account) && (invite.party?.length ?? 0) > 0 && <PartyStrip invite={invite} />}
        {flash && !demo && <div className="ph-fflash phr-flash" role="status">{flash}</div>}
        {body}
        {versusRoom && <div className="ph-fnote">Invites go to your Versus room, {versusRoom.name}.</div>}
      </div>
    </div>
  );
}

/** Your own card: hero art faded from the left, name, status, Name#tag with copy, rank crest. */
function SelfCard({ demo, invite }: { demo: boolean; invite: PhInvite | null }): JSX.Element {
  const openSeat = useOpenSeat(invite);
  const free = invite ? Math.max(0, (invite.slots ?? 1) - 1 - (invite.party?.length ?? 0)) : 0;
  const playerName = useGame((s) => s.playerName);
  const playerAvatar = useGame((s) => s.playerAvatar);
  const userId = useGame((s) => s.account.userId);
  const discriminator = useGame((s) => s.account.discriminator);
  const signedIn = useGame((s) => !s.account.anonymous && !!s.account.userId);
  const rank = useCurrentRank();
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!copied) return undefined; const t = window.setTimeout(() => setCopied(false), 1600); return () => window.clearTimeout(t); }, [copied]);
  const name = playerName || tempHandle(userId);
  const tag = discriminator ? `#${discriminator}` : demo ? '#4821' : null;
  const art = playerCardArt({ avatar: playerAvatar ?? null, favoriteHero: null, cosmetics: null });
  const copy = (): void => {
    sfx.pulse();
    const text = `${name}${tag ?? ''}`;
    void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => setCopied(false));
  };
  return (
    <div className="phr-me" aria-label={`You, ${name}${tag ?? ''}`}>
      {art && <FadeImg className="phr-meart" src={art} alt="" draggable={false} decoding="sync" />}
      <div className="phr-mein">
        <span className="phr-mename">{name}</span>
        <span className="phr-meline">
          <span className="phr-mestatus"><i className="phr-dot" aria-hidden="true" />{signedIn || demo ? 'Online' : 'Guest'}</span>
          {tag && (
            <button type="button" className="phr-metag" onClick={copy} aria-label={copied ? 'Copied your name and tag' : `Copy your name and tag, ${name}${tag}`}>
              <span>{copied ? 'Copied' : tag}</span><Icon name="copy" />
            </button>
          )}
        </span>
        {/* Alone in a mode with room for more: one quiet Invite to party, folded into the self card (owner 2026-12-04: "the
            party section is not important if you're alone and shouldnt disrupt the flow of the friends list"). */}
        {invite && free > 0 && (invite.party?.length ?? 0) === 0 && invite.can && invite.pick && (
          <button type="button" className="phr-meinvite" aria-label={`Invite to party, ${invite.modeLabel}`} onClick={openSeat}>
            <Icon name="plus" /><span>Invite</span>
          </button>
        )}
      </div>
      {rank && (
        <span className="phr-merank">
          <RankCrest divisionIndex={rank.divisionIndex} size="row" />
          <b>{rankLabel(rank)}</b>
        </span>
      )}
    </div>
  );
}

/** Open the invite picker for a free seat: from a page, back to the home first (the picker lives there). */
function useOpenSeat(invite: PhInvite | null): () => void {
  const goTo = useGame((s) => s.goTo);
  const paged = useGame(anyPageOpen);
  return (): void => {
    sfx.pulse();
    if (!invite?.pick) return;
    closeRail();
    if (paged) goTo('menu');
    invite.pick();
  };
}

/** Your party (shown only when you are in one): your portrait, the members', then an empty "+" seat per free place. */
function PartyStrip({ invite }: { invite: PhInvite }): JSX.Element {
  const playerAvatar = useGame((s) => s.playerAvatar);
  const openSeat = useOpenSeat(invite);
  const me = playerCardArt({ avatar: playerAvatar ?? null, favoriteHero: null, cosmetics: null });
  const party = invite.party ?? [];
  const slots = Math.max(invite.slots ?? 1, party.length + 1);
  const free = Math.max(0, slots - 1 - party.length);
  const line = `${invite.modeLabel} · ${party.length + 1} of ${slots}`;
  return (
    <div className="phr-party" role="group" aria-label="Your party">
      <span className="phr-partywho">
        <span className="phr-partylbl">Your party</span>
        <span className="phr-partymode">{line}</span>
      </span>
      <span className="phr-slot me">{me && <FadeImg src={me} alt="" draggable={false} decoding="sync" />}</span>
      {party.map((m) => <span key={m.id} className="phr-slot" aria-label={m.name}>{m.art && <FadeImg src={m.art} alt="" draggable={false} decoding="sync" />}</span>)}
      {Array.from({ length: free }, (_, i) => (
        <button key={`free-${i}`} type="button" className="phr-slot empty" disabled={!invite.can || !invite.pick}
          aria-label={invite.can ? 'Invite a friend to this seat' : invite.reason ?? 'Invites are off right now'} onClick={openSeat}>
          <Icon name="plus" />
        </button>
      ))}
    </div>
  );
}

/** Search the list as you type; Enter (or the gold +) sends a friend request to a Name#1234. */
function AddField({ disabled, value, onChange }: { disabled: boolean; value: string; onChange: (v: string) => void }): JSX.Element {
  const ref = useRef<HTMLInputElement>(null);
  const busy = useFriends((s) => Object.keys(s.busy).some((k) => k.startsWith('handle:')));
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (disabled || busy) return;
    if (!value.trim()) { ref.current?.focus(); return; }
    sfx.pulse();
    void addFriendByHandle(value).then((ok) => { if (ok) onChange(''); });
  };
  return (
    <form className="phr-add" onSubmit={submit}>
      <label className="phr-field">
        <Icon name="search" />
        <input ref={ref} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Search or add Name#1234"
          aria-label="Search your friends, or add one by name and tag" maxLength={45} spellCheck={false} autoComplete="off" />
      </label>
      <button type="submit" className="phr-addbtn" disabled={disabled || busy} aria-label="Send a friend request"><Icon name="plus" /></button>
    </form>
  );
}

function FriendGroups({ friends, query, invite, roomMembers, versusRoom, demo }: {
  friends: Friend[]; query: string; invite: PhInvite; roomMembers: readonly string[];
  versusRoom: ReturnType<typeof useVersus.getState>['room']; demo: boolean;
}): JSX.Element {
  const [showOffline, setShowOffline] = useState(false);
  const unread = useDm((s) => s.unread);
  const sent = useFriends((s) => s.list?.sent ?? null);
  const sampleInvites = usePhShell((s) => s.sampleInvites);
  const q = query.trim().toLowerCase().replace(/#.*$/, '');
  const shown = q ? friends.filter((f) => handleOf(f).toLowerCase().includes(q) || (f.author ?? '').toLowerCase().includes(q)) : friends;
  if (friends.length === 0) return <PhEmpty title="No friends yet" sub="Add one by name and tag, like Name#1234." />;
  if (shown.length === 0) return <PhEmpty title="No friend by that name" sub="Press Enter to send a friend request to a Name#1234." />;
  const inParty = (f: Friend): boolean => roomMembers.includes(f.userId) || (!versusRoom && invite.members.includes(f.userId));
  const party = shown.filter(inParty);
  const rest = shown.filter((f) => !inParty(f));
  const ingame = rest.filter((f) => f.status === 'in_game');
  const on = rest.filter((f) => f.status === 'online');
  const off = rest.filter((f) => f.status === 'offline');
  const target = versusRoom ? versusRoomRef(versusRoom) : null;
  const row = (f: Friend, where: 'party' | 'game' | 'online' | 'offline'): JSX.Element => {
    const s = target ? sent?.find((x) => x.to === f.userId && x.target === target) : undefined;
    const invited = s?.status === 'pending' || (demo && sampleInvites.includes(f.userId));
    const inviteLabel = invited ? 'Invited' : s?.status === 'declined' ? 'Declined' : 'Invite';
    const canInvite = where === 'online' && (versusRoom ? true : invite.can && !!invite.send);
    return (
      <FriendRow key={f.userId} f={f} where={where} unread={unread[f.userId.toLowerCase()] ?? (demo && f.userId === 'sample-1' ? 2 : 0)}
        inRoom={roomMembers.includes(f.userId)} invite={canInvite ? inviteLabel : null} inviteBusy={invited} demo={demo}
        onInvite={canInvite ? () => {
          if (versusRoom) { sfx.pulse(); void inviteFriend(f.userId, 'versus_room', versusRoomRef(versusRoom)); } else invite.send?.(f);
        } : undefined} />
    );
  };
  return (
    <div className="phr-groups">
      {party.length > 0 && <><RailGroup label={versusRoom ? 'In your room' : 'In your party'} count={party.length} /><div className="phr-rows" role="list">{party.map((f) => row(f, 'party'))}</div></>}
      {ingame.length > 0 && <><RailGroup label="In a game" count={ingame.length} /><div className="phr-rows" role="list">{ingame.map((f) => row(f, 'game'))}</div></>}
      {on.length > 0 && <><RailGroup label="Online" count={on.length} /><div className="phr-rows" role="list">{on.map((f) => row(f, 'online'))}</div></>}
      {off.length > 0 && (
        <>
          <RailGroup label="Offline" count={off.length} muted open={showOffline || !!q} onToggle={q ? undefined : () => setShowOffline((v) => !v)} />
          {(showOffline || !!q) && <div className="phr-rows" role="list">{off.map((f) => row(f, 'offline'))}</div>}
        </>
      )}
    </div>
  );
}

/** One friend in the art strip. Memoized: a row re-renders only when its own friend, counts or invite state change. */
const FriendRow = memo(function FriendRow({ f, where, unread, inRoom, invite, inviteBusy, onInvite, demo }: {
  f: Friend; where: 'party' | 'game' | 'online' | 'offline'; unread: number; inRoom: boolean;
  invite: string | null; inviteBusy: boolean; onInvite?: () => void; demo: boolean;
}) {
  const showOpp = useShowOpponentCosmetics();
  const art = cardArt(f, showOpp);
  const [lead, rest] = inRoom ? ['In this room', null] : where === 'party' ? ['Ready', modeText(f.mode) ?? null] : presenceParts(f);
  const handle = handleOf(f);
  const menu = friendMenuHandlers(f);
  const watchable = f.status === 'in_game' && !!f.watchId && (f.watchKind === 'live' || f.watchKind === 'versus');
  const playing = watchable && !demo && iAmPlaying();
  const message = (): void => { if (friendMenuEatsClick()) return; sfx.pulse(); if (!demo) openDm(f.userId); };
  return (
    <div role="listitem" className={`phr-row s-${f.status}${where === 'party' ? ' s-party' : ''}`}>
      <div role="button" tabIndex={0} className="phr-rowmain" aria-label={unread > 0 ? `Message ${handle}, ${unread} unread` : `Message ${handle}`}
        {...menu} onClick={message} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); message(); } }}>
        {art && <FadeImg className="phr-rowart" src={art} alt="" draggable={false} decoding="sync" />}
        <span className="phr-rowwho">
          <span className="phr-rowname">{f.author ?? handle}</span>
          <span className="phr-rowpres">{f.status !== 'in_game' && f.status !== 'offline' && <i className="phr-dot" aria-hidden="true" />}<span className="phr-rowlead">{lead}</span>{rest && <em> · {rest}</em>}</span>
        </span>
        {unread > 0 && <span className="phr-unread" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </div>
      <div className="phr-acts">
        {watchable && (
          <button type="button" className="phr-ab" disabled={playing} aria-label={playing ? `Spectate ${handle}. ${FINISH_FIRST}` : `Spectate ${handle}`}
            onClick={() => { sfx.pulse(); if (demo) return; closeRail(); void runFriendMenu('spectate', f); }}><Icon name="eye" /></button>
        )}
        {f.status !== 'offline' || unread > 0 ? (
          <button type="button" className="phr-ab" aria-label={`Message ${handle}`} onClick={message}><Icon name="chat" /></button>
        ) : null}
        {invite && onInvite && (
          <button type="button" className="phr-ab gold" disabled={inviteBusy} aria-label={`Invite ${handle}`} onClick={onInvite}>
            <Icon name="plus" /><span>{invite}</span>
          </button>
        )}
      </div>
    </div>
  );
});

// ── REQUESTS (the Friends drawer's second tab, and Alerts) ──────────────────────────────────────────────────

function RequestsList({ incoming, outgoing, demo }: { incoming: readonly FriendCard[]; outgoing: readonly FriendCard[]; demo: boolean }): JSX.Element {
  if (incoming.length === 0 && outgoing.length === 0) return <PhEmpty title="No friend requests" sub="Requests you get and send show here." />;
  return (
    <div className="phr-groups">
      {incoming.length > 0 && <><RailGroup label="Wants to be friends" count={incoming.length} /><div className="phr-rows" role="list">{incoming.map((c) => <RequestRow key={c.userId} c={c} incoming demo={demo} />)}</div></>}
      {outgoing.length > 0 && <><RailGroup label="Sent" count={outgoing.length} muted /><div className="phr-rows" role="list">{outgoing.map((c) => <RequestRow key={c.userId} c={c} incoming={false} demo={demo} />)}</div></>}
    </div>
  );
}

/** An incoming request (Accept / Decline / Block, which asks once more) or a sent one (Cancel): the dock's actions. */
const RequestRow = memo(function RequestRow({ c, incoming, demo }: { c: FriendCard; incoming: boolean; demo: boolean }) {
  const busy = useFriends((s) => !!s.busy[c.userId]);
  const showOpp = useShowOpponentCosmetics();
  const [armed, setArmed] = useState(false);
  const art = cardArt(c, showOpp);
  const run = (f: (id: string) => Promise<unknown>) => (): void => { sfx.pulse(); if (!demo) void f(c.userId); };
  return (
    <div role="listitem" className="phr-row s-request">
      <div className="phr-rowmain">
        {art && <FadeImg className="phr-rowart" src={art} alt="" draggable={false} decoding="sync" />}
        <span className="phr-rowwho">
          <span className="phr-rowname">{handleOf(c)}</span>
          <span className="phr-rowpres"><span className="phr-rowlead">{incoming ? 'Wants to be friends' : 'Request sent'}</span></span>
        </span>
      </div>
      <div className="phr-acts on">
        {incoming ? (
          <>
            <PhButton variant="primary" size="s" disabled={busy} onClick={run(acceptRequest)}>Accept</PhButton>
            <PhButton size="s" disabled={busy} onClick={run(declineRequest)}>Decline</PhButton>
            <PhButton variant="ghost" size="s" disabled={busy} onBlur={() => setArmed(false)} aria-label={armed ? `Block ${handleOf(c)}? Press again` : `Block ${handleOf(c)}`}
              onClick={() => { sfx.pulse(); if (!armed) { setArmed(true); return; } setArmed(false); if (!demo) void blockPlayer(c.userId); }}>{armed ? 'Block?' : 'Block'}</PhButton>
          </>
        ) : (
          <PhButton size="s" disabled={busy} onClick={run(cancelRequest)}>Cancel</PhButton>
        )}
      </div>
    </div>
  );
});

// ── CHAT ──────────────────────────────────────────────────────────────────────────────────────────────────

interface ChatItem { id: string; unread: number; last: string | null; at: number }

/** The open conversations: every chat tab of this session, every friend with unread messages, every conversation loaded.
 *  Newest first (by the last message), unread ones before quiet ones of the same age. */
export function chatItems(st: { tabs: readonly string[]; unread: Record<string, number>; convos: Record<string, { msgs: readonly { body: string; at: string }[] }> }): ChatItem[] {
  const ids = new Map<string, string>();
  const add = (id: string): void => { const k = id.toLowerCase(); if (!ids.has(k)) ids.set(k, id); };
  st.tabs.forEach(add);
  for (const [k, v] of Object.entries(st.unread)) if (v > 0) add(k);
  for (const [k, c] of Object.entries(st.convos)) if (c.msgs.length > 0) add(k);
  return [...ids.entries()].map(([k, id]) => {
    const msgs = st.convos[k]?.msgs ?? st.convos[id]?.msgs ?? [];
    const last = msgs[msgs.length - 1];
    const at = last ? Date.parse(last.at) : 0;
    return { id, unread: st.unread[k] ?? 0, last: last?.body ?? null, at: Number.isFinite(at) ? at : 0 };
  }).sort((a, b) => b.at - a.at || b.unread - a.unread);
}

export function ChatDrawer({ onClose, closeLabel, head = true }: DrawerProps): JSX.Element {
  const demo = useSocialDemo();
  const account = friendsAccount();
  const tabs = useFriendsDock((s) => s.chatTabs);
  const unread = useDm((s) => s.unread);
  const convos = useDm((s) => s.convos);
  const friends = useSocialFriends(demo);
  const openAccountPanel = useGame((s) => s.openAccountPanel);
  const items = useMemo<ChatItem[]>(() => (demo ? sampleChats().map((c, i) => ({ ...c, at: -i })) : chatItems({ tabs, unread, convos })), [demo, tabs, unread, convos]);
  const byId = useMemo(() => new Map(friends.map((f) => [f.userId.toLowerCase(), f])), [friends]);
  let body: ReactNode;
  if (!demo && !remoteEnabled()) body = <PhEmpty title="Messages are offline" sub="The online service is not connected on this build." />;
  else if (!demo && !account) body = <PhEmpty title="Sign in to chat" sub="Messages need a saved account." action={<PhButton variant="primary" onClick={() => { sfx.pulse(); closeRail(); openAccountPanel(); }}>Sign in</PhButton>} />;
  else if (items.length === 0) body = <PhEmpty title="No chats yet" sub="Press a friend in Friends to start one." />;
  else {
    body = (
      <div className="phr-rows" role="list">
        {items.map((c) => <ChatRow key={c.id} item={c} friend={byId.get(c.id.toLowerCase()) ?? null} demo={demo} />)}
      </div>
    );
  }
  return (
    <div className="phr-chat">
      {head && <RailHead title="Chat" onClose={onClose} closeLabel={closeLabel ?? 'Close chat'} />}
      <div className="phr-scroll">{body}</div>
    </div>
  );
}

const ChatRow = memo(function ChatRow({ item, friend, demo }: { item: ChatItem; friend: Friend | null; demo: boolean }) {
  const showOpp = useShowOpponentCosmetics();
  const art = friend ? cardArt(friend, showOpp) : undefined;
  const name = friend ? (friend.author ?? handleOf(friend)) : 'A friend';
  const open = (): void => { sfx.pulse(); if (demo) return; closeRail(); openDm(item.id); };
  return (
    <div role="listitem" className={`phr-row s-${friend?.status ?? 'offline'}${item.unread > 0 ? ' s-unread' : ''}`}>
      <button type="button" className="phr-rowmain" onClick={open} aria-label={item.unread > 0 ? `Open your chat with ${name}, ${item.unread} unread` : `Open your chat with ${name}`}>
        {art && <FadeImg className="phr-rowart" src={art} alt="" draggable={false} decoding="sync" />}
        <span className="phr-rowwho">
          <span className="phr-rowname">{name}</span>
          <span className="phr-rowpres"><span className="phr-rowlast">{item.last ?? 'Open the chat'}</span></span>
        </span>
        {item.unread > 0 && <span className="phr-unread" aria-hidden="true">{item.unread > 99 ? '99+' : item.unread}</span>}
      </button>
    </div>
  );
});

// ── ALERTS ────────────────────────────────────────────────────────────────────────────────────────────────

export function AlertsDrawer({ onClose, closeLabel, head = true }: DrawerProps): JSX.Element {
  const demo = useSocialDemo();
  const account = friendsAccount();
  const live = remoteEnabled() && account && !demo;
  useFriendsListLoop(!!live);
  const list = useFriends((s) => s.list);
  const inbox = useFriends((s) => s.inbox);
  const answered = useFriends((s) => s.answered);
  const skew = useFriends((s) => s.skew);
  const openAccountPanel = useGame((s) => s.openAccountPanel);
  const incoming = demo ? sampleRequests() : list?.incoming ?? [];
  const invites = demo ? [] : openInvites({ inbox, answered }, Date.now(), skew);
  let body: ReactNode;
  if (!demo && !remoteEnabled()) body = <PhEmpty title="Alerts are offline" sub="The online service is not connected on this build." />;
  else if (!demo && !account) body = <PhEmpty title="Sign in for alerts" sub="Friend requests and invites need a saved account." action={<PhButton variant="primary" onClick={() => { sfx.pulse(); closeRail(); openAccountPanel(); }}>Sign in</PhButton>} />;
  else if (incoming.length === 0 && invites.length === 0) body = <PhEmpty title="Nothing new" sub="Friend requests and invites show here." />;
  else {
    body = (
      <div className="phr-groups">
        {invites.length > 0 && <><RailGroup label="Invites" count={invites.length} /><div className="phr-rows" role="list">{invites.map((i) => <InviteRow key={i.id} invite={i} />)}</div></>}
        {incoming.length > 0 && <><RailGroup label="Friend requests" count={incoming.length} /><div className="phr-rows" role="list">{incoming.map((c) => <RequestRow key={c.userId} c={c} incoming demo={demo} />)}</div></>}
      </div>
    );
  }
  return (
    <div className="phr-alerts">
      {head && <RailHead title="Alerts" onClose={onClose} closeLabel={closeLabel ?? 'Close alerts'} />}
      <div className="phr-scroll">{body}</div>
    </div>
  );
}

/** An open invite: the notice's own words and its Accept / Decline (Accept goes through the invite's registered path). */
const InviteRow = memo(function InviteRow({ invite }: { invite: FriendInvite }) {
  const showOpp = useShowOpponentCosmetics();
  const myRoom = useVersus((s) => s.room?.id ?? null);
  const [blocked, setBlocked] = useState(false);
  const art = cardArt(invite.from, showOpp);
  const accept = (): void => {
    sfx.pulse();
    if (invite.kind === 'versus_room' && myRoom && myRoom !== invite.target) { setBlocked(true); return; }
    closeRail();
    void answerInvite(invite, true);
  };
  return (
    <div role="listitem" className="phr-row s-online s-invite">
      <div className="phr-rowmain">
        {art && <FadeImg className="phr-rowart" src={art} alt="" draggable={false} decoding="sync" />}
        <span className="phr-rowwho">
          <span className="phr-rowname">{handleOf(invite.from)}</span>
          <span className="phr-rowpres"><span className="phr-rowlast">{blocked ? 'Leave your Versus room first.' : inviteText(invite)}</span></span>
        </span>
      </div>
      <div className="phr-acts on">
        <PhButton variant="primary" size="s" onClick={accept}>Accept</PhButton>
        <PhButton size="s" onClick={() => { sfx.pulse(); void answerInvite(invite, false); }}>Decline</PhButton>
      </div>
    </div>
  );
});

/** The rail's badge counts: friends on (online or in a game), unread messages, alerts waiting (requests + open invites). */
export function useRailCounts(): { online: number; unread: number; alerts: number } {
  const demo = useSocialDemo();
  const guest = useGame((s) => !s.account.userId || s.account.anonymous);
  const friends = useSocialFriends(demo);
  const inboxOnline = useFriends((s) => s.inbox?.online ?? 0);
  const listed = useFriends((s) => !!s.list);
  const peersOnline = useDm((s) => { let n = 0; for (const p of Object.values(s.peers)) if (p.presence) n++; return n; });
  const unread = useDm((s) => { let n = 0; for (const v of Object.values(s.unread)) if (v > 0) n += v; return n; });
  const incoming = useFriends((s) => s.list?.incoming.length ?? s.inbox?.incoming ?? 0);
  const invites = useFriends((s) => openInvites({ inbox: s.inbox, answered: s.answered }, Date.now(), s.skew).length);
  if (demo) return { online: friends.filter((f) => f.status !== 'offline').length, unread: sampleChats().reduce((a, c) => a + c.unread, 0), alerts: sampleRequests().length };
  if (guest) return { online: 0, unread: 0, alerts: 0 };
  const online = listed ? friends.filter((f) => f.status !== 'offline').length : Math.max(inboxOnline, peersOnline);
  return { online, unread, alerts: incoming + invites };
}
