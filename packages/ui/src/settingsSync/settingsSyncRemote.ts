/**
 * SETTINGS THAT FOLLOW THE ACCOUNT: the Supabase side of `settingsSync.ts` (table `account_settings`, RPC
 * `sync_account_settings`; supabase/migrations/2026-12-30-account-settings.sql). Every call answers instead of
 * throwing: `absent` when the SQL has not been run yet (the feature then switches itself off for the session), and
 * `unavailable` for anything transient (offline, no session, a timeout, a guest).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { isMissing } from '../cloudSaveRemote';
import type { SettingsMap, SettingsSyncApi, SettingsSyncResult } from './settingsSync';

/** The server's map, cleaned: only `{ v, t }` entries with a real time survive. Pure. */
export function parseSettingsMap(raw: unknown): SettingsMap {
  const out: SettingsMap = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, e] of Object.entries(raw as Record<string, unknown>)) {
    if (!e || typeof e !== 'object' || !('v' in e)) continue;
    const t = Number((e as { t?: unknown }).t);
    if (Number.isFinite(t) && t > 0) out[k] = { v: (e as { v: unknown }).v, t };
  }
  return out;
}

export function supabaseSettingsSyncApi(client: () => SupabaseClient | null): SettingsSyncApi {
  return {
    async sync(changes): Promise<SettingsSyncResult> {
      const c = client();
      if (!c) return { status: 'unavailable' };
      try {
        // rows: a scalar RPC (one settings row per account).
        const { data, error } = await c.rpc('sync_account_settings', { p_changes: changes });
        if (error) return isMissing(error) ? { status: 'absent' } : { status: 'unavailable' };
        const d = data as { status?: string; settings?: unknown } | null;
        if (d?.status === 'ok') return { status: 'ok', settings: parseSettingsMap(d.settings) };
        return { status: 'unavailable' }; // 'refused' (the server sees a guest) or anything unexpected
      } catch { return { status: 'unavailable' }; }
    },
  };
}
