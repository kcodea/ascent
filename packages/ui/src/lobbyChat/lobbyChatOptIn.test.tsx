// @vitest-environment jsdom
/**
 * SPECTATORS AND THE PLAYER (R-LOBBY-CHAT-OPTIN-01), NO LINKS (R-LOBBY-CHAT-LINKS-01), REPORT (R-LOBBY-CHAT-REPORT-01):
 *  - a player with "Let spectators message me" OFF (the default) never sees a spectator's message or typing; in a live
 *    lobby game the whole chat is hidden from them; ON, they see everyone; a spectator always sees everyone;
 *  - in a Versus room only a SEATED player is gated (a player who left their seat sees the stands again);
 *  - a link is refused before the wire, and by the object (`link`);
 *  - Report sends the message and the few before it, never for mine, a pending one or a non-account sender.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });

import { LobbyChat, type LobbyChatSender } from '@game/versus-cf/lobbyChat';
import {
  LOBBY_CHAT_ERROR_TEXT, hasChatLink, lobbyChatHiddenForPlayer, receiveLobbyChatEvent, sendLobbyChat, setLobbyChatClockForTests, setLobbyChatSession,
  setSpectatorMessagesOn, useLobbyChat, type ChatGate, type ShownChatMsg,
} from './lobbyChatStore';
import { canReportLobby, reportArgs, reportLobbyChat, setLobbyChatReportRpcForTests } from './lobbyChatReport';

const ME = '00000000-0000-4000-8000-000000000001';
const FAN = '00000000-0000-4000-8000-000000000002';
const RIVAL = '00000000-0000-4000-8000-000000000003';
const T0 = Date.UTC(2026, 11, 3, 12);

let server: LobbyChat;
let sent: { event: string; payload: unknown }[];
const senders: Record<string, LobbyChatSender> = {
  [ME]: { userId: ME, role: 'player', name: 'Me', guest: false },
  [FAN]: { userId: FAN, role: 'spectator', name: 'Fan', guest: false },
  [RIVAL]: { userId: RIVAL, role: 'player', name: 'Rival', guest: false },
};
const install = (gate?: ChatGate): void => {
  sent = [];
  setLobbyChatSession('test', { send: (event, payload) => sent.push({ event, payload }), gameKey: `g:${Math.random()}`, me: ME, ...(gate ? { gate } : {}) });
  act(() => { receiveLobbyChatEvent('lobby_chat_sync', JSON.parse(JSON.stringify(server.sync(senders[ME]!)))); });
};
const deliver = (from: string, body: string): void => {
  const r = server.post(senders[from]!, { body }, T0);
  act(() => { receiveLobbyChatEvent(r.ok ? 'lobby_chat' : 'lobby_chat_refused', r.ok ? JSON.parse(JSON.stringify(r.msg)) : { reason: r.reason }); });
};
const bodies = (): string[] => useLobbyChat.getState().msgs.map((m) => m.body);

beforeEach(() => { server = new LobbyChat(); setLobbyChatClockForTests(() => T0); setSpectatorMessagesOn(false); });
afterEach(() => { setLobbyChatSession('test', null); setLobbyChatClockForTests(null); setSpectatorMessagesOn(false); setLobbyChatReportRpcForTests(null); });

describe('the player opt-in (default OFF)', () => {
  it('a live lobby player: the whole chat is hidden and spectators never reach them until they opt in', () => {
    install({ kind: 'hide-chat' });
    expect(useLobbyChat.getState().spectatorMsgs).toBe(false);
    expect(lobbyChatHiddenForPlayer(useLobbyChat.getState())).toBe(true);
    deliver(FAN, 'hello streamer');
    expect(bodies()).toEqual([]);
    act(() => setSpectatorMessagesOn(true));
    expect(lobbyChatHiddenForPlayer(useLobbyChat.getState())).toBe(false);
    deliver(FAN, 'gl');
    expect(bodies()).toEqual(['gl']);
  });
  it('a seated Versus player sees the other players but not the stands; unseated, everyone', () => {
    let seated = true;
    install({ kind: 'hide-spectators', seated: () => seated });
    expect(lobbyChatHiddenForPlayer(useLobbyChat.getState())).toBe(false); // the chat itself shows (other players)
    deliver(RIVAL, 'nice board');
    deliver(FAN, 'spectator here');
    expect(bodies()).toEqual(['nice board']);
    seated = false;
    deliver(FAN, 'now you see me');
    expect(bodies()).toEqual(['nice board', 'now you see me']);
  });
  it('a spectator (no gate) sees everyone; the sync backlog is gated the same way', () => {
    server.post(senders[FAN]!, { body: 'earlier' }, T0);
    install({ kind: 'hide-spectators', seated: () => true });
    expect(bodies()).toEqual([]);
    install();
    expect(bodies()).toEqual(['earlier']);
  });
});

describe('no links', () => {
  it('spots links and bare domains, not ordinary words', () => {
    for (const s of ['go to https://x.y', 'www.site.example', 'free gold at scam.gg', 'visit EVIL.COM now']) expect(hasChatLink(s)).toBe(true);
    for (const s of ['gg wp', 'nice.', 'Tier 6. Gold', 'e.g. a triple', 'lol...ok']) expect(hasChatLink(s)).toBe(false);
  });
  it('refused before the wire, and by the object', () => {
    install();
    expect(sendLobbyChat('join scam.gg now')).toBe(LOBBY_CHAT_ERROR_TEXT.link);
    expect(sent.filter((s) => s.event === 'lobby_chat')).toEqual([]);
    const r = server.post(senders[FAN]!, { body: 'http://x.io' }, T0);
    expect(r).toMatchObject({ ok: false, reason: 'link' });
  });
});

describe('report', () => {
  const msg = (id: string, from: string, body: string, o: Partial<ShownChatMsg> = {}): ShownChatMsg => ({ id, from, name: 'N', role: 'spectator', body, at: T0, ...o });
  it('only someone else\x27s stored message from an account', () => {
    expect(canReportLobby(msg('a', FAN, 'x'), ME.toLowerCase())).toBe(true);
    expect(canReportLobby(msg('a', ME, 'x'), ME.toLowerCase())).toBe(false);
    expect(canReportLobby(msg('a', FAN, 'x', { state: 'sending' }), ME.toLowerCase())).toBe(false);
    expect(canReportLobby(msg('local:1', FAN, 'x'), ME.toLowerCase())).toBe(false);
    expect(canReportLobby(msg('a', 'anon:3', 'x'), ME.toLowerCase())).toBe(false);
  });
  it('sends the message with up to six before it', async () => {
    const msgs = Array.from({ length: 9 }, (_, i) => msg(`m${i}`, FAN, `b${i}`));
    const args = reportArgs('lobby:g', msgs[8]!, msgs);
    expect(args.p_context.map((c) => c.body)).toEqual(['b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8']);
    expect(args).toMatchObject({ p_game: 'lobby:g', p_message: 'm8', p_reported: FAN, p_body: 'b8', p_reason: 'abuse' });
    const calls: string[] = [];
    setLobbyChatReportRpcForTests(async (fn) => { calls.push(fn); return { error: null }; });
    expect(await reportLobbyChat('lobby:g', msgs[8]!, msgs)).toBe(true);
    expect(calls).toEqual(['lobby_chat_report']);
    setLobbyChatReportRpcForTests(async () => ({ error: 'too_many' }));
    expect(await reportLobbyChat('lobby:g', msgs[8]!, msgs)).toBe(false);
  });
});
