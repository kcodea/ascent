/**
 * TEST DOUBLE for the `account_settings` server (supabase/migrations/2026-12-30-account-settings.sql): the same merge
 * as `sync_account_settings`, in memory, one map per user. `online = false` answers `unavailable`; `deployed = false`
 * answers `absent` (the SQL not run yet).
 */
import type { SettingsMap, SettingsSyncApi } from './settingsSync';

export interface FakeSettingsServer {
  rows: Map<string, SettingsMap>;
  online: boolean;
  deployed: boolean;
  /** The server's clock (ms): a claimed time is capped at this plus one minute. */
  clock: number;
  /** What each call sent. */
  calls: SettingsMap[];
  /** Runs inside the next call, before it answers (a setting changed while the call is in flight). */
  duringNextCall: (() => void) | null;
  apiFor(userId: () => string | null): SettingsSyncApi;
}

const KEY = /^[a-z][A-Za-z0-9_.]{0,47}$/;

export function fakeSettingsServer(): FakeSettingsServer {
  const srv: FakeSettingsServer = {
    rows: new Map(),
    online: true,
    deployed: true,
    clock: Date.parse('2026-12-08T12:00:00Z'),
    calls: [],
    duringNextCall: null,
    apiFor(userId) {
      return {
        async sync(changes) {
          srv.calls.push(structuredClone(changes));
          const mid = srv.duringNextCall;
          srv.duringNextCall = null;
          mid?.();
          if (!srv.deployed) return { status: 'absent' };
          const uid = userId();
          if (!srv.online || !uid) return { status: 'unavailable' };
          const merged: SettingsMap = { ...(srv.rows.get(uid) ?? {}) };
          const cap = srv.clock + 60_000;
          for (const [k, e] of Object.entries(changes)) {
            if (!KEY.test(k) || typeof e?.t !== 'number' || !('v' in e)) continue;
            const t = Math.min(Math.floor(e.t), cap);
            if (t < 1) continue;
            if (t > (merged[k]?.t ?? 0)) merged[k] = { v: structuredClone(e.v), t };
          }
          if (Object.keys(changes).length || srv.rows.has(uid)) srv.rows.set(uid, merged);
          return { status: 'ok', settings: structuredClone(merged) };
        },
      };
    },
  };
  return srv;
}
