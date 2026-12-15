// @vitest-environment jsdom
/**
 * REPORT A PLAYER (R-PLAYER-REPORT-01, owner 2026-12-14: "build the report a player feature"; reasons "Name, chat,
 * cheating, other"; "Everywhere a player has a card or menu"; "Signed-in players only").
 * Pins:
 *  - the pure rules: who can be reported (another player with an id, never yourself), which lobby seats have somebody
 *    behind them, and how the server's answer is read;
 *  - the call: the reason, the trimmed note, where it was made and the name seen go to `player_report`;
 *  - the window: Send stays disabled until a reason is picked; a sent report thanks the player; an already-reported
 *    player and the day's limit say so; a failed send keeps the form and the typed note; a guest is told to sign in
 *    and nothing is sent;
 *  - the openers: nothing on yourself; the host shows the window for whoever was named;
 *  - the friend menu offers Report player above Remove friend and Block, and pressing it opens the window;
 *  - every entry point is wired, and the UI rules hold (no rendered `title`, no bare cursor).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mount, type Mounted } from '../renderedText.mount';

vi.mock('../remoteBoards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../remoteBoards')>()),
  remoteEnabled: () => false,
  claimHandle: async () => null,
}));

import { useGame } from '../store';
import {
  REPORT_OUTCOME_TEXT, REPORT_REASONS, canReportPlayer, closeReportPlayer, reportOutcome, seatOwnerId, sendPlayerReport,
  useReportPlayer, type ReportOutcome, type ReportReason, type ReportTarget,
} from './reportPlayer';
import { PhReportPlayer, ReportPlayerDialog, ReportPlayerHost, ReportPlayerLink } from './ReportPlayerDialog';
import { FRIEND_MENU_HARM, friendMenuEntries, runFriendMenu } from '../friends/friendsGo';
import type { Friend } from '../friends/friendsRemote';

const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
const BO: ReportTarget = { userId: 'u-bo', name: 'Bo', source: 'career' };
let ui: Mounted | null = null;
const prev = { account: useGame.getState().account };

const flush = async (): Promise<void> => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const text = (): string => document.body.textContent ?? '';
const button = (label: string): HTMLButtonElement | undefined =>
  Array.from(document.body.querySelectorAll<HTMLButtonElement>('button')).find((b) => (b.textContent ?? '').trim() === label);
const click = (label: string): void => { act(() => { button(label)!.click(); }); };
const type = (v: string): void => {
  const el = document.body.querySelector<HTMLInputElement>('.phk-fieldinput')!;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => { setter.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
};
const sender = (answer: ReportOutcome) => {
  const calls: { t: ReportTarget; reason: ReportReason; note: string }[] = [];
  return { calls, send: async (t: ReportTarget, reason: ReportReason, note: string): Promise<ReportOutcome> => { calls.push({ t, reason, note }); return answer; } };
};

beforeEach(() => {
  act(() => { useGame.setState({ account: { userId: 'u-me', email: 'a@example.test', anonymous: false, discriminator: '4821' } }); });
});
afterEach(() => {
  ui?.unmount(); ui = null;
  act(() => { closeReportPlayer(); useGame.setState({ account: prev.account }); });
});

describe('the rules', () => {
  it('another player with an id can be reported; yourself, nobody and a signed-out session cannot', () => {
    expect(canReportPlayer('u-bo', 'u-me')).toBe(true);
    expect(canReportPlayer('u-me', 'u-me')).toBe(false);
    expect(canReportPlayer(null, 'u-me')).toBe(false);
    expect(canReportPlayer('u-bo', null)).toBe(false);
  });

  it('the four reasons the owner chose, in order', () => {
    expect(REPORT_REASONS.map((r) => [r.value, r.label])).toEqual([
      ['name', 'Offensive name'], ['behaviour', 'Abusive behaviour'], ['cheating', 'Cheating'], ['other', 'Something else'],
    ]);
  });

  it('a bot, a generated opponent, a tutorial seat, your own seat and an unknown run have nobody to report', () => {
    for (const kind of ['bot', 'hybrid', 'authored', 'player'] as const) expect(seatOwnerId({ kind, runKey: 'x|h|1' })).toBeNull();
    expect(seatOwnerId({ kind: 'snapshot' })).toBeNull();
    expect(seatOwnerId({ kind: 'snapshot', runKey: 'nobody|no-hero|0' })).toBeNull();
  });

  it('reads the server: sent, already, the limit, a guest, a missing function, anything else', () => {
    expect(reportOutcome({ reported: true, already: false }, null)).toBe('sent');
    expect(reportOutcome({ reported: true, already: true }, null)).toBe('already');
    expect(reportOutcome(null, { message: 'too_many' })).toBe('too_many');
    expect(reportOutcome(null, { message: 'guest' })).toBe('guest');
    expect(reportOutcome(null, { message: 'not_signed_in' })).toBe('guest');
    expect(reportOutcome(null, { message: 'x', code: 'PGRST202' })).toBe('unavailable');
    expect(reportOutcome(null, { message: 'self_report' })).toBe('failed');
    expect(reportOutcome({}, null)).toBe('failed');
    expect(reportOutcome(null, null)).toBe('failed');
  });

  it('the call carries the player, the reason, the trimmed note, where it was made and the name seen', async () => {
    const rpc = vi.fn(async (_fn: string, _args: Record<string, unknown>) => ({ data: { reported: true, already: false }, error: null }));
    expect(await sendPlayerReport({ userId: 'u-bo', name: 'Bo', source: 'lobby' }, 'name', '  rude name  ', { rpc } as never)).toBe('sent');
    expect(rpc).toHaveBeenCalledWith('player_report', { p_user: 'u-bo', p_reason: 'name', p_note: 'rude name', p_source: 'lobby', p_seen_name: 'Bo' });
    await sendPlayerReport(BO, 'other', '   ', { rpc } as never);
    expect(rpc.mock.calls[1]![1]).toMatchObject({ p_note: null });
    expect(await sendPlayerReport(BO, 'other', '', null)).toBe('unavailable');
    expect(await sendPlayerReport(BO, 'other', '', { rpc: async () => { throw new Error('offline'); } } as never)).toBe('failed');
  });
});

describe('the window', () => {
  it('Send is disabled until a reason is picked; sending thanks the player and says they are not named', async () => {
    const s = sender('sent');
    const onClose = vi.fn();
    ui = mount(<ReportPlayerDialog target={BO} guest={false} send={s.send} onClose={onClose} />);
    expect(text()).toContain('Report player');
    expect(text()).toContain('Bo');
    expect(button('Send report')!.disabled).toBe(true);
    click('Cheating');
    expect(button('Send report')!.disabled).toBe(false);
    type('walked through walls');
    click('Send report');
    await flush();
    expect(s.calls).toEqual([{ t: BO, reason: 'cheating', note: 'walked through walls' }]);
    expect(text()).toContain('Report sent');
    expect(text()).toContain('is not told who reported them');
    expect(button('Send report')).toBeUndefined();
    click('Close');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('an already-reported player and the day\'s limit say so and close the form', async () => {
    for (const o of ['already', 'too_many'] as const) {
      ui = mount(<ReportPlayerDialog target={BO} guest={false} send={sender(o).send} onClose={() => {}} />);
      click('Offensive name');
      click('Send report');
      await flush();
      expect(text()).toContain(REPORT_OUTCOME_TEXT[o]);
      expect(button('Send report')).toBeUndefined();
      ui.unmount(); ui = null;
    }
  });

  it('a failed send keeps the form, the reason and the typed note, and says so', async () => {
    const s = sender('failed');
    ui = mount(<ReportPlayerDialog target={BO} guest={false} send={s.send} onClose={() => {}} />);
    click('Something else');
    type('keep me');
    click('Send report');
    await flush();
    expect(text()).toContain(REPORT_OUTCOME_TEXT.failed);
    expect(document.body.querySelector<HTMLInputElement>('.phk-fieldinput')!.value).toBe('keep me');
    expect(button('Send report')!.disabled).toBe(false);
    click('Send report');
    await flush();
    expect(s.calls).toHaveLength(2);
  });

  it('a guest is told to sign in and nothing can be sent', () => {
    const s = sender('sent');
    ui = mount(<ReportPlayerDialog target={BO} guest send={s.send} onClose={() => {}} />);
    expect(text()).toContain(REPORT_OUTCOME_TEXT.guest);
    expect(button('Send report')).toBeUndefined();
    expect(s.calls).toHaveLength(0);
  });
});

describe('the openers and the host', () => {
  it('nothing on yourself or on a player with no id; a press opens the window for that player', () => {
    ui = mount(<><PhReportPlayer userId="u-me" name="Me" source="career" /><ReportPlayerLink userId={null} name="Bot" source="lobby" /><ReportPlayerHost /></>);
    expect(button('Report player')).toBeUndefined();
    ui.unmount();
    ui = mount(<><PhReportPlayer userId="u-bo" name="Bo" source="career" /><ReportPlayerHost /></>);
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    click('Report player');
    expect(useReportPlayer.getState().target).toEqual(BO);
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.body.querySelector('.ph-tokens [role="dialog"]')).not.toBeNull();
    click('Cancel');
    expect(useReportPlayer.getState().target).toBeNull();
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it('the lobby link opens it with the name on the tile', () => {
    ui = mount(<><ReportPlayerLink userId="u-zed" name="Zed the Bold" source="lobby" /><ReportPlayerHost /></>);
    click('Report player');
    expect(useReportPlayer.getState().target).toEqual({ userId: 'u-zed', name: 'Zed the Bold', source: 'lobby' });
  });
});

describe('the friend menu', () => {
  const friend = { userId: 'u-amy', author: 'Amy', discriminator: '1234', status: 'offline', lastSeen: null } as unknown as Friend;
  const ctx = { versus: true, inGame: false, playing: false, room: null, spectate: null };

  it('offers Report player on every friend, above Remove friend and Block, with no second press of its own', () => {
    const e = friendMenuEntries(friend, ctx);
    expect(e.slice(-3).map((x) => x.id)).toEqual(['report', ...FRIEND_MENU_HARM.map((h) => h.id)]);
    expect(e.find((x) => x.id === 'report')).toMatchObject({ label: 'Report player', apart: true });
    expect(e.find((x) => x.id === 'report')!.confirm).toBeUndefined();
  });

  it('running it opens the window for that friend', async () => {
    expect(await runFriendMenu('report', friend)).toBe(true);
    expect(useReportPlayer.getState().target).toEqual({ userId: 'u-amy', name: 'Amy', source: 'friend' });
  });
});

describe('wiring and the UI rules', () => {
  it('every entry point names its source, and the host is mounted once in the game root', () => {
    expect(here('../Game.tsx')).toContain('<ReportPlayerHost />');
    expect(here('../Career.tsx')).toMatch(/<PhReportPlayer userId=\{viewing\.userId\}[^>]*source="career"/);
    expect(here('../partyHome/PartyHome.tsx')).toMatch(/label: 'Report player'[^\n]*source: 'party'/);
    expect(here('../partyHome/versusRoomHome.tsx')).toMatch(/label: 'Report player'[^\n]*source: 'versus-room'/);
    expect(here('../LobbyPanel.tsx')).toMatch(/pinned && ownerId && <ReportPlayerLink[^>]*source="lobby"/);
    expect(here('../friends/friendsGo.ts')).toMatch(/case 'report': openReportPlayer\(\{[^}]*source: 'friend'/);
  });

  it('no rendered title attribute and no bare cursor', () => {
    ui = mount(<><ReportPlayerLink userId="u-bo" name="Bo" source="lobby" /><ReportPlayerDialog target={BO} guest={false} onClose={() => {}} /></>);
    expect(document.body.querySelector('[title]')).toBeNull();
    expect(here('./reportPlayer.css')).not.toMatch(/cursor\s*:/);
    expect(here('./reportPlayer.css')).not.toMatch(/\d(vw|vh)\b/);
  });
});
