/**
 * SETTINGS THAT FOLLOW THE ACCOUNT (R-SETTINGS-SYNC-01): the sync service against an in-memory server with the SQL's
 * merge rule. A DEVICE is its own setting values, its own stored sync state and its own clock, as on a real computer.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { SEED_T, createSettingsSync, parseSyncState, type SettingsSync, type SyncedSetting } from './settingsSync';
import { fakeSettingsServer, type FakeSettingsServer } from './settingsSyncFake';
import { parseSettingsMap } from './settingsSyncRemote';

const DEFAULTS = { spectatorMessages: false, lobbyChat: true, volume: 0.5 };
type Values = typeof DEFAULTS;

interface Device {
  values: Values;
  user: string | null;
  now: number;
  stored: string | null;
  applied: string[][];
  timers: Array<() => void>;
  sync: SettingsSync;
}

let server: FakeSettingsServer;

function device(start: Partial<Values> = {}, user: string | null = 'ann'): Device {
  const d = { values: { ...DEFAULTS, ...start }, user, now: 1_000_000, stored: null, applied: [], timers: [] } as unknown as Device;
  const settings: SyncedSetting[] = [
    { id: 'social.spectatorMessages', def: false, get: () => d.values.spectatorMessages, set: (v) => { d.values.spectatorMessages = v as boolean; }, parse: (r) => (typeof r === 'boolean' ? r : undefined) },
    { id: 'social.lobbyChat', def: true, get: () => d.values.lobbyChat, set: (v) => { d.values.lobbyChat = v as boolean; }, parse: (r) => (typeof r === 'boolean' ? r : undefined) },
    { id: 'audio.music', def: 0.5, get: () => d.values.volume, set: (v) => { d.values.volume = v as number; }, parse: (r) => (typeof r === 'number' && r >= 0 && r <= 1 ? r : undefined) },
  ];
  d.sync = createSettingsSync({
    api: server.apiFor(() => d.user),
    userId: () => d.user,
    settings: () => settings,
    now: () => d.now,
    load: () => d.stored,
    save: (raw) => { d.stored = raw; },
    setTimer: (fn) => { d.timers.push(fn); return fn; },
    clearTimer: (h) => { d.timers = d.timers.filter((t) => t !== h); },
    onApplied: (ids) => { d.applied.push(ids); },
  });
  // The app's first look happens at startup (installSettingsSyncTriggers), before the player can change anything.
  d.sync.noteInput();
  return d;
}

/** The player changes a setting on a device at a time, and the device notices. */
async function change(d: Device, at: number, patch: Partial<Values>): Promise<void> {
  d.now = at;
  Object.assign(d.values, patch);
  d.sync.noteInput();
  await d.sync.sync();
}

beforeEach(() => { server = fakeSettingsServer(); });

describe('settings follow the account', () => {
  it('the report: a switch turned on at one computer is on at the other', async () => {
    const home = device();
    await home.sync.sync(); // signed in, nothing changed yet
    await change(home, 2_000_000, { spectatorMessages: true });

    const work = device(); // a second computer, every setting at its default
    await work.sync.sync();
    expect(work.values.spectatorMessages).toBe(true);
    expect(work.applied).toEqual([['social.spectatorMessages']]);
    // ...and it stays that way: the second computer did not send its default back over it.
    await home.sync.sync();
    expect(home.values.spectatorMessages).toBe(true);
  });

  it('two computers that changed different settings both keep their change', async () => {
    const home = device();
    const work = device();
    await home.sync.sync();
    await work.sync.sync();
    await change(home, 2_000_000, { volume: 0.2 });
    await change(work, 2_000_500, { lobbyChat: false });
    await home.sync.sync();
    expect(home.values).toEqual({ spectatorMessages: false, lobbyChat: false, volume: 0.2 });
    expect(work.values).toEqual({ spectatorMessages: false, lobbyChat: false, volume: 0.2 });
  });

  it('the same setting changed on both: the most recent change wins, whichever computer syncs last', async () => {
    const home = device();
    const work = device();
    await change(work, 3_000_000, { volume: 0.9 }); // the later change, sent first
    await change(home, 2_000_000, { volume: 0.1 }); // the earlier change, sent second
    expect(home.values.volume).toBe(0.9);
    await work.sync.sync();
    expect(work.values.volume).toBe(0.9);
  });

  it('a change made offline is kept and sent when the server answers again', async () => {
    const home = device();
    await home.sync.sync();
    server.online = false;
    await change(home, 2_000_000, { lobbyChat: false });
    expect(parseSyncState(home.stored).dirty).toBe(true);
    expect(home.timers).toHaveLength(1); // one retry armed, never two
    server.online = true;
    home.timers.shift()!();
    await home.sync.sync();
    expect(server.rows.get('ann')!['social.lobbyChat']).toEqual({ v: false, t: 2_000_000 });
    expect(parseSyncState(home.stored).dirty).toBe(false);
  });

  it('a guest never uploads; what they changed as a guest goes up once they sign in', async () => {
    const d = device({}, null);
    await change(d, 2_000_000, { spectatorMessages: true });
    expect(server.calls).toHaveLength(0);
    d.user = 'ann';
    await d.sync.sync();
    expect(server.rows.get('ann')!['social.spectatorMessages']).toEqual({ v: true, t: 2_000_000 });
  });

  it('a setting changed while a call is in flight is not overwritten, and is sent next', async () => {
    const other = device();
    await change(other, 2_000_000, { volume: 0.3 });
    const d = device();
    d.now = 5_000_000;
    server.duringNextCall = () => { d.values.volume = 0.8; };
    await d.sync.sync();
    expect(d.values.volume).toBe(0.8);
    expect(server.rows.get('ann')!['audio.music']).toEqual({ v: 0.8, t: 5_000_000 });
  });
});

describe('the first time a device is seen', () => {
  it('a setting still at its default never overwrites the account', async () => {
    const home = device();
    await change(home, 2_000_000, { lobbyChat: false });
    const fresh = device();
    await fresh.sync.sync();
    expect(server.calls.at(-1)).toEqual({}); // it had nothing to say
    expect(fresh.values.lobbyChat).toBe(false);
  });

  it('a setting the player had already moved fills what the account lacks, and loses to a real change', async () => {
    const home = device();
    await change(home, 2_000_000, { volume: 0.2 });
    // A computer set up long before sync existed: chat off and its own volume.
    const old = device({ lobbyChat: false, volume: 0.7 });
    await old.sync.sync();
    expect(old.values.volume).toBe(0.2); // the account's real change wins
    expect(server.rows.get('ann')!['social.lobbyChat']).toEqual({ v: false, t: SEED_T }); // the account had none: filled
    await home.sync.sync();
    expect(home.values.lobbyChat).toBe(false);
  });

  it('two computers that each had their own value before sync existed both keep it, until one is changed', async () => {
    const home = device({ volume: 0.2 });
    const work = device({ volume: 0.7 });
    await home.sync.sync();
    await work.sync.sync();
    await home.sync.sync();
    expect([home.values.volume, work.values.volume]).toEqual([0.2, 0.7]);
    await change(work, 2_000_000, { volume: 0.4 });
    await home.sync.sync();
    expect(home.values.volume).toBe(0.4);
  });

  it('another account on the same computer takes its own settings; the device only fills what it lacks', async () => {
    const d = device();
    await change(d, 2_000_000, { volume: 0.2, lobbyChat: false });
    const bobHome = device({}, 'bob');
    await change(bobHome, 1_500_000, { volume: 0.9 });
    d.user = 'bob';
    await d.sync.sync();
    expect(d.values.volume).toBe(0.9); // bob's own, though ann changed this device's later
    expect(server.rows.get('bob')!['social.lobbyChat']).toEqual({ v: false, t: SEED_T });
    expect(server.rows.get('ann')!['audio.music']).toEqual({ v: 0.2, t: 2_000_000 }); // ann's row untouched
  });
});

describe('what is refused', () => {
  it('a value the setting does not accept is left alone, and unknown settings are ignored', async () => {
    server.rows.set('ann', { 'audio.music': { v: 7, t: 9_000_000 }, 'social.lobbyChat': { v: 'no', t: 9_000_000 }, 'future.setting': { v: 1, t: 9_000_000 } });
    const d = device();
    await d.sync.sync();
    expect(d.values).toEqual(DEFAULTS);
    expect(d.applied).toEqual([]);
    // The newer build's setting is still on the account afterwards.
    await change(d, 9_500_000, { spectatorMessages: true });
    expect(server.rows.get('ann')!['future.setting']).toEqual({ v: 1, t: 9_000_000 });
  });

  it('the SQL not run yet: the feature switches itself off for the session', async () => {
    server.deployed = false;
    const d = device();
    await change(d, 2_000_000, { volume: 0.1 });
    expect(d.sync.active()).toBe(false);
    await change(d, 2_100_000, { volume: 0.2 });
    expect(server.calls).toHaveLength(1);
    expect(d.timers).toHaveLength(0);
  });

  it('a clock running ahead cannot pin a setting: its time is capped near the server clock', async () => {
    const ahead = device();
    await change(ahead, server.clock + 10 * 365 * 86_400_000, { volume: 0.1 });
    expect(server.rows.get('ann')!['audio.music']!.t).toBe(server.clock + 60_000);
  });

  it('the server map is cleaned: only { v, t } entries with a real time survive', () => {
    expect(parseSettingsMap({ a: { v: true, t: 5 }, b: { v: 1 }, c: { t: 4 }, d: 'x', e: { v: null, t: 0 }, f: { v: null, t: 2 } }))
      .toEqual({ a: { v: true, t: 5 }, f: { v: null, t: 2 } });
    expect(parseSettingsMap(null)).toEqual({});
    expect(parseSettingsMap([1])).toEqual({});
  });
});
