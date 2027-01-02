/**
 * MUTED BY A MODERATOR, on the Versus Worker (R-MOD-SANCTION-01, owner 2026-12-15: "build the ban and mute tools").
 * The mute rides inside the sign-in token (`app_metadata.muted_until`, written by moderation.sanction_sync), so the
 * Worker reads it from the token it already verifies: no database read per message. Pins:
 *  - the token rule: a future time is muted; a past time, junk or nothing is not;
 *  - lobby chat: a muted sender never posts and never shows as typing, still reads the backlog, and the refusal
 *    names the mute (so the game can say why);
 *  - the Worker stamps the mute on every lobby chat route, and both chat hosts carry it to the sender;
 *  - a refused direct message is read as `muted`.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tokenMuted, verifyCaller } from '../src/auth';
import { LobbyChat, lobbyChatCanSend, lobbyChatTypingNotice, type LobbyChatSender } from '../src/lobbyChat';
import { dmErrorOf } from '../src/core/hubCore';

const src = (f: string): string => readFileSync(fileURLToPath(new URL(`../src/${f}`, import.meta.url)), 'utf8');
const T0 = Date.UTC(2026, 11, 15, 12, 0, 0);
const U1 = '00000000-0000-0000-0000-000000000001';
const fan: LobbyChatSender = { userId: 's', role: 'spectator', name: 'Bo', guest: false };

describe('the token rule', () => {
  it('a future muted_until is muted; a past one, junk or nothing is not', () => {
    expect(tokenMuted({ muted_until: '2026-12-16T12:00:00Z' }, T0)).toBe(true);
    expect(tokenMuted({ muted_until: '2999-01-01T00:00:00Z' }, T0)).toBe(true);
    expect(tokenMuted({ muted_until: '2026-12-15T11:59:59Z' }, T0)).toBe(false);
    expect(tokenMuted({ muted_until: 'soon' }, T0)).toBe(false);
    expect(tokenMuted({ muted_until: 9_999_999_999_999 }, T0)).toBe(false);
    expect(tokenMuted({ provider: 'email' }, T0)).toBe(false);
    expect(tokenMuted(null, T0)).toBe(false);
    expect(tokenMuted(undefined, T0)).toBe(false);
  });

  it('a dev token ending .muted is a muted account; a plain one is not', async () => {
    expect(await verifyCaller(`dev.${U1}.muted`, { DEV_AUTH: '1' } as never)).toMatchObject({ userId: U1, muted: true, anonymous: false });
    expect(await verifyCaller(`dev.${U1}`, { DEV_AUTH: '1' } as never)).toMatchObject({ userId: U1, muted: false });
  });
});

describe('lobby chat', () => {
  it('a muted sender never posts, is told why, and still reads the backlog', () => {
    const c = new LobbyChat();
    c.post(fan, { body: 'hello' }, T0);
    const muted = { ...fan, userId: 'm', muted: true };
    expect(c.post(muted, { cid: 'c9', body: 'x' }, T0)).toEqual({ ok: false, reason: 'muted', cid: 'c9' });
    expect(c.sync(muted)).toMatchObject({ canSend: false, msgs: [{ body: 'hello' }] });
    expect(lobbyChatCanSend(muted)).toBe(false);
    expect(lobbyChatCanSend(fan)).toBe(true);
  });

  it('a muted sender never shows as typing', () => {
    expect(lobbyChatTypingNotice({ userId: 'm', role: 'player', guest: false, muted: true }, { on: true })).toBeNull();
    expect(lobbyChatTypingNotice({ userId: 'p', role: 'player', guest: false }, { on: true })).toMatchObject({ from: 'p', on: true });
  });

  it('a guest is still refused as a guest first', () => {
    expect(new LobbyChat().post({ ...fan, guest: true, muted: true }, { body: 'x' }, T0)).toMatchObject({ ok: false, reason: 'guest' });
  });
});

describe('wiring', () => {
  it('the Worker stamps the mute on both lobby chat routes, and both hosts carry it to the sender', () => {
    expect(src('index.ts').match(/headers\.set\(MUTED_HEADER, caller\.muted \? '1' : '0'\)/g)?.length).toBe(2);
    // Games hosted on the friends hub reach the same chat through its own door: it must stamp both headers too, from the
    // verified token, so a client's own header never survives (a muted player could chat there until 2027-01-01).
    const hub = src('hubWorker.ts');
    expect(hub).toContain("fwd.set(MUTED_HEADER, caller?.muted ? '1' : '0')");
    expect(hub.match(/set\(GUEST_HEADER/g)?.length).toBe(hub.match(/set\(MUTED_HEADER/g)?.length);
    for (const f of ['room.ts', 'liveHost.ts']) {
      const s = src(f);
      expect(s).toContain("muted: req.headers.get(MUTED_HEADER) === '1'");
      expect(s).not.toMatch(/guest: !!a\.guest \}/); // every sender built from an attachment names the mute too
      expect(s.match(/muted: !!a\.muted/g)?.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('a direct message the database refused for a mute is read as muted', () => {
    expect(dmErrorOf('{"code":"P0001","message":"muted"}')).toBe('muted');
    expect(dmErrorOf('{"message":"blocked"}')).toBe('blocked');
  });
});
