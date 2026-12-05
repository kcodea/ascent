/**
 * THE CHAT WINDOW (owner 2026-10-29, R-DM-CHAT-01: "the chat should open as a larger overlay in the center of the
 * screen, and should have tabs that hold all conversations"; R-DM-CHAT-02: "let me move the chat panel around, resize
 * it, and pin it so that it stays while i play if i want it up"). Pressing a friend in the dock (or a new-message toast)
 * opens it on that friend; the friends list collapses, so one surface is up at a time.
 *
 *  - THE TABS, across the top: one per conversation, every friend I opened this session (in the order I opened them)
 *    and then every friend with unread messages. Each shows the friend's portrait, name and unread count, and has its
 *    own close. Closing a tab with unread messages reads them (I chose to put that conversation away). Closing the
 *    last tab closes the window.
 *  - THE CONVERSATION: the friend's header (portrait, name, live status, their game line), Watch / Invite, then the
 *    messages and the composer (`DmConversation`, R-DM-03), all much bigger than the old card beside the list.
 *  - MOVE: press and hold anywhere in the window and drag (owner 2026-11-11; not the resize grips, the composer, a
 *    message's text or the scrollbar; a press that moves less than a few px is still a click on a tab or a button). RESIZE: the four edges and four corners. Both stay inside the screen, and the window is put back
 *    inside it when the screen shrinks. Where I leave it, its size and the pin are kept on this device
 *    (`chatWindowPrefs.ts`).
 *  - PIN: pinned, the window stays up while I play: no veil, Escape and a press outside leave it alone, the game takes
 *    every press outside its rect, and it rides through shop / combat and every screen change (it lives in the dock's
 *    shell, the one instance in `Game`). It sits under the Friends button, the dock's list and the toast, so they stay
 *    reachable. Unpinned is the overlay of R-DM-CHAT-01: the close button, Escape (capture: it never also opens the
 *    Esc menu) or a press on the veil (caught: it never reaches the board or a menu button) closes it; in a game the veil
 *    barely dims.
 *  - A PHONE keeps the full-screen window: no move, no resize, no pin (a pinned full-screen window would hide the game).
 *
 * The frame (move, resize, grips, the remembered place) and the pin are the shared chat window parts (`../../chat/`),
 * which the lobby chat panel uses too (R-LOBBY-CHAT-02).
 *
 * THE LOBBY CHAT'S LOOK (owner 2026-12-04, R-DM-CHAT-LOBBY-LOOK-01: "it should look more like lobby chat ... cohesive
 * throughout i think with tabs still"): the window wears the lobby chat view's dark glass, its tab pill, its message rows
 * (each speaker's name inline in their colour, the bubble edged in it), its history card and its chat bar
 * (`dmLobbyLook.css`). The tabs, Watch / Mute and the live game line stay, restyled in the same idiom.
 *
 * COST: a drag moves the frame by `transform` only, written straight to the element (no React render, no layout read);
 * a resize draws a ghost outline and commits the size once, on release. Messages arriving re-render this window only,
 * never the game. Motion: one-shot transform + opacity on open; nothing loops. Cursors: the gauntlet (CLAUDE.md).
 */
import { memo, useEffect, useMemo, type ReactNode } from 'react';
import { setDmFriendMuted, useDmPopPrefs } from './dmInGame';
import { GameScroll } from '../../GameScroll';
import { sfx } from '../../sfx';
import { ChatFrame, ChatPinButton, phoneChat } from '../../chat/ChatFrame';
import { closeChatTab, closeDm, openDm, swallowNextClick, useFriendsDock } from '../dock/dockStore';
import { useFriendMenu } from '../FriendMenu';
import { FriendGame, FriendPortrait, handleOf, statusText } from '../friendBits';
import type { Friend } from '../friendsRemote';
import { useFriends, useFriendsListLoop } from '../friendsStore';
import { DmConversation, dmEmotePickerOpen } from './DmConversation';
import { liveFriend, markRead, noteDmSeen, useDm } from './dmStore';
import { FriendActions } from '../dock/FriendsDock';
import { defaultChatGeom, DM_CHAT_LIMITS, dmChatPrefs, setChatPinned, useChatWindow } from './chatWindowPrefs';
import './dm.css';
import './dmLobbyLook.css';

const low = (s: string): string => s.toLowerCase();

/**
 * The window's tabs, in order: this session's conversations (as opened), then friends with unread messages not already
 * there. Only friends still on my list (a removed friend's tab goes).
 */
export function chatTabOrder(session: readonly string[], unread: Readonly<Record<string, number>>, friends: readonly Pick<Friend, 'userId'>[] | null | undefined): string[] {
  const known = new Map((friends ?? []).map((f) => [low(f.userId), f.userId]));
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (id: string): void => {
    const k = low(id);
    const real = known.get(k);
    if (!real || seen.has(k)) return;
    seen.add(k);
    out.push(real);
  };
  session.forEach(add);
  Object.entries(unread).filter(([, n]) => n > 0).forEach(([id]) => add(id));
  return out;
}

export function ChatWindow({ inGame = false, conversation }: { inGame?: boolean; conversation?: (friend: Friend) => ReactNode }): JSX.Element | null {
  const dmWith = useFriendsDock((s) => s.dmWith);
  const session = useFriendsDock((s) => s.chatTabs);
  const friends = useFriends((s) => s.list?.friends ?? null);
  const unread = useDm((s) => s.unread);
  const peers = useDm((s) => s.peers);
  const pinPref = useChatWindow((s) => s.pinned);
  const phone = phoneChat();
  const pinned = pinPref && !phone;
  // Opened from a toast before any friends surface read the list: read it now (the shared loop, only while needed).
  useFriendsListLoop(!!dmWith && !friends);
  const tabs = useMemo(() => chatTabOrder(session, unread, friends), [session, unread, friends]);
  const active = dmWith ? friends?.find((f) => low(f.userId) === low(dmWith)) ?? null : null;
  const live = useMemo(() => (active ? liveFriend(active, peers) : null), [active, peers]);

  // Escape closes the unpinned window (capture: the same press must not also open the Esc menu underneath). Pinned, it
  // is left alone: Escape is the game's again.
  useEffect(() => {
    if (!dmWith || pinned) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      if (useFriendMenu.getState().friend || dmEmotePickerOpen()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeDm();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [dmWith, pinned]);

  if (!dmWith) return null;
  const closeTab = (id: string): void => {
    sfx.pulse();
    if ((unread[low(id)] ?? 0) > 0) void markRead(id);
    closeChatTab(id, tabs);
  };
  return (
    <>
      {!pinned && (
        <div className={`dmchat-veil${inGame ? ' ingame' : ''}`}
          onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); swallowNextClick(); closeDm(); }}
          onContextMenu={(e) => { e.preventDefault(); closeDm(); }} />
      )}
      {/* A press or focus anywhere in the window says I am looking at it: what arrived while I was away is read
          (R-DM-READ-01; no write when nothing is unread). */}
      <ChatFrame prefs={dmChatPrefs} limits={DM_CHAT_LIMITS} defaultGeom={defaultChatGeom} phone={phone} pinned={pinned} className="dmchat-at"
        frameProps={{ onPointerDownCapture: noteDmSeen, onFocusCapture: noteDmSeen }}>
        {(drag) => (
          <section className="dmchat vspanel" role="dialog" aria-label="Messages" {...drag}>
            <div className="dmchat-top">
              <GameScroll axis="x" className="dmchat-tabs" outerClassName="dmchat-tabs-wrap" role="tablist" aria-label="Conversations">
                {tabs.map((id) => {
                  const f = friends?.find((x) => x.userId === id);
                  return f ? <ChatTab key={id} f={f} on={low(id) === low(dmWith)} unread={unread[low(id)] ?? 0} onClose={closeTab} /> : null;
                })}
              </GameScroll>
              {!phone && <ChatPinButton pinned={pinned} onToggle={setChatPinned} what="the chat" />}
              <button type="button" className="fdock-x dmchat-close pressable" aria-label="Close messages" onClick={() => { sfx.pulse(); closeDm(); }}>
                <span aria-hidden="true">✕</span>
              </button>
            </div>
            {live ? <ChatPane f={live} conversation={conversation} pinned={pinned} /> : <div className="fdock-convo-empty dmchat-wait">{friends ? 'This conversation is not available.' : 'Finding your friends…'}</div>}
          </section>
        )}
      </ChatFrame>
    </>
  );
}

const ChatTab = memo(function ChatTab({ f, on, unread, onClose }: { f: Friend; on: boolean; unread: number; onClose: (id: string) => void }) {
  const name = handleOf(f);
  return (
    <div className={`dmchat-tab fr-${f.status}${on ? ' on' : ''}`}>
      <button type="button" role="tab" className="dmchat-tabmain" aria-selected={on}
        aria-label={unread > 0 ? `${name}, ${unread} unread` : name}
        onClick={() => { if (!on) { sfx.pulse(); openDm(f.userId); } }}>
        <span className="dmchat-tabportrait"><FriendPortrait card={f} /><span className="fr-dot" aria-hidden="true" /></span>
        <span className="dmchat-tabname">{name}</span>
        {unread > 0 && <span className="dm-unread" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>
      <button type="button" className="dmchat-tabx pressable" aria-label={`Close the conversation with ${name}`} onClick={() => onClose(f.userId)}>
        <span aria-hidden="true">✕</span>
      </button>
    </div>
  );
});

/** MUTE THIS FRIEND'S POP-UPS (R-DM-INGAME-01): their messages still arrive and count, but never pop up (toast or
 *  in-game bubble). This device only; the friend is never told. Block (the friends menu) stops messages entirely. */
function MuteFriend({ f }: { f: Friend }): JSX.Element {
  const muted = useDmPopPrefs((s) => s.muted.includes(f.userId.toLowerCase()));
  return (
    <button type="button" className={`lb-btn pressable fr-small dmchat-mute${muted ? ' on' : ''}`} aria-pressed={muted}
      aria-label={muted ? `Unmute pop-ups from ${handleOf(f)}` : `Mute pop-ups from ${handleOf(f)}`}
      onClick={(e) => { e.stopPropagation(); sfx.pulse(); setDmFriendMuted(f.userId, !muted); }}>
      {muted ? 'Muted' : 'Mute'}
    </button>
  );
}

/** One conversation: the friend's header and actions, then the messages and the composer. */
function ChatPane({ f, conversation, pinned }: { f: Friend; conversation?: (friend: Friend) => ReactNode; pinned: boolean }): JSX.Element {
  return (
    <div className="dmchat-pane" aria-label={`Messages with ${handleOf(f)}`}>
      <header className={`fdock-dmhead dmchat-head fr-${f.status}`}>
        <span className="fdock-portrait"><FriendPortrait card={f} /></span>
        <span className="fr-who">
          <span className="fr-name">{handleOf(f)}</span>
          <span className="fr-status"><span className="fr-dot" aria-hidden="true" /><span className="fr-statustext">{statusText(f)}</span></span>
          {f.status === 'in_game' && f.game && <FriendGame game={f.game} />}
        </span>
        {/* Watch leaves for their game: the unpinned window closes FROM the button's own handler, after the watch has
            started; a pinned one comes along. Never from a capture handler on this row (owner 2026-11-08, R-DM-WATCH-01:
            "clicking watch game from the friends chat box doesnt work"): a real click lets React re-render between the
            capture and bubble phases, so closing here unmounted the button before its own click could run. */}
        <div className="dmchat-actions">
          <FriendActions f={f} compact onWatch={pinned ? undefined : closeDm} />
          <MuteFriend f={f} />
        </div>
      </header>
      {conversation ? <GameScroll className="fdock-convo" outerClassName="fdock-convo-wrap" role="log" aria-label="Conversation">{conversation(f)}</GameScroll> : <DmConversation friend={f} names />}
    </div>
  );
}
