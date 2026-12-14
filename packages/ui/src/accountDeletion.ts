/**
 * DELETE MY ACCOUNT, the client side (R-ACCOUNT-DELETE-01, owner 2026-12-13; server:
 * supabase/migrations/2027-01-02-account-deletion.sql).
 *
 * A player asks from Settings > Account. Nothing is erased for 14 days: the row then shows the date and a "Keep my
 * account" button. After that a daily server job erases the account; past boards stay in the opponent pool under an
 * alias ("Deleted player #a1b2c3").
 *
 * Every call answers instead of throwing: `absent` when the SQL has not been applied yet (the Settings row is then
 * left out, so the game never offers a button that does nothing), `unavailable` for anything transient.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { isMissing } from './cloudSaveRemote';

/** The server's grace period (`public.account_deletion_grace()`), for the wording only: the date shown is the server's. */
export const ACCOUNT_DELETION_GRACE_DAYS = 14;
/** What a player with no name types to confirm. */
export const DELETE_CONFIRM_WORD = 'DELETE';

export type AccountDeletionState =
  | { status: 'none' }
  | { status: 'pending'; purgeAfter: string }
  | { status: 'absent' }
  | { status: 'unavailable' };

export interface AccountDeletionApi {
  status(): Promise<AccountDeletionState>;
  request(): Promise<AccountDeletionState>;
  cancel(): Promise<AccountDeletionState>;
}

/** Pure: the server's answer, cleaned. Anything unexpected (a refusal included) is `unavailable`. */
export function parseDeletionState(raw: unknown): AccountDeletionState {
  if (!raw || typeof raw !== 'object') return { status: 'unavailable' };
  const d = raw as { status?: unknown; purgeAfter?: unknown };
  if (d.status === 'none') return { status: 'none' };
  if (d.status === 'pending' && typeof d.purgeAfter === 'string' && Number.isFinite(Date.parse(d.purgeAfter))) {
    return { status: 'pending', purgeAfter: d.purgeAfter };
  }
  return { status: 'unavailable' };
}

/** Pure: what the player must type. Their name when they have one, else the word DELETE. */
export function confirmPhrase(playerName: string): string {
  const n = playerName.trim();
  return n || DELETE_CONFIRM_WORD;
}

/** Pure: does the typed text confirm? Case and outer spaces are forgiven; nothing else is. */
export function confirmMatches(typed: string, playerName: string): boolean {
  return typed.trim().toLowerCase() === confirmPhrase(playerName).toLowerCase();
}

/** Pure: whole days left until the purge, never below 0 (a due account is erased by the next daily run). */
export function daysLeft(purgeAfter: string, now: number = Date.now()): number {
  const ms = Date.parse(purgeAfter) - now;
  return Number.isFinite(ms) ? Math.max(0, Math.ceil(ms / 86_400_000)) : 0;
}

/** Pure: the purge date as the player reads it, e.g. "27 December 2026". */
export function purgeDateText(purgeAfter: string, locale?: string): string {
  const t = Date.parse(purgeAfter);
  if (!Number.isFinite(t)) return '';
  return new Date(t).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
}

export function supabaseAccountDeletionApi(client: () => SupabaseClient | null): AccountDeletionApi {
  const call = async (fn: string): Promise<AccountDeletionState> => {
    const c = client();
    if (!c) return { status: 'unavailable' };
    try {
      // rows: a scalar RPC (one answer for the calling account).
      const { data, error } = await c.rpc(fn);
      if (error) return isMissing(error) ? { status: 'absent' } : { status: 'unavailable' };
      return parseDeletionState(data);
    } catch { return { status: 'unavailable' }; }
  };
  return {
    status: () => call('account_deletion_status'),
    request: () => call('request_account_deletion'),
    cancel: () => call('cancel_account_deletion'),
  };
}
