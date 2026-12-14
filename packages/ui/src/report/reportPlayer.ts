/**
 * REPORT A PLAYER (owner 2026-12-14: "build the report a player feature"; R-PLAYER-REPORT-01).
 *
 * Wherever another player has a card or a menu (their Career page, the friend menu, a party card, a Versus room seat,
 * a lobby opponent's pinned card) a "Report player" action opens ONE window, mounted once in Game.tsx
 * (`ReportPlayerHost`). The player picks one of four reasons (owner 2026-12-14: offensive name / abusive chat or
 * behaviour / cheating / something else), may add a short note, and sends. Signed-in players only (owner 2026-12-14):
 * a guest who opens it is told to sign in. The server (supabase/migrations/2027-01-05-player-reports.sql) refuses
 * yourself, keeps one open report per player and allows 20 a day.
 *
 * Bots, generated opponents and tutorial seats have nobody behind them, so they offer no report (`seatOwnerId`).
 */
import { create } from 'zustand';
import { playerRunByKey, type LobbySeatState } from '@game/sim';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseClient } from '../remoteBoards';

export type ReportReason = 'name' | 'behaviour' | 'cheating' | 'other';
/** Where in the game the report was made (letters and dashes only; the server keeps 24 characters). */
export type ReportSource = 'career' | 'friend' | 'party' | 'versus-room' | 'lobby';
export interface ReportTarget { userId: string; name: string; source: ReportSource }

export const REPORT_REASONS: readonly { value: ReportReason; label: string }[] = [
  { value: 'name', label: 'Offensive name' },
  { value: 'behaviour', label: 'Abusive behaviour' },
  { value: 'cheating', label: 'Cheating' },
  { value: 'other', label: 'Something else' },
];
export const REPORT_NOTE_MAX = 300;

export const useReportPlayer = create<{ target: ReportTarget | null }>(() => ({ target: null }));
export const openReportPlayer = (target: ReportTarget): void => { useReportPlayer.setState({ target }); };
export const closeReportPlayer = (): void => { useReportPlayer.setState({ target: null }); };

/** Pure: is there somebody to report here? Another player with an account id, on a build with a backend. */
export function canReportPlayer(userId: string | null | undefined, myId: string | null | undefined): userId is string {
  return !!userId && !!myId && userId !== myId;
}

/** The account behind a lobby seat: a recorded player's run that this session's pool still holds and that carries its
 *  owner. Bots, hybrids, authored seats, your own seat and legacy unowned runs answer null. */
export function seatOwnerId(seat: Pick<LobbySeatState, 'kind' | 'runKey'>): string | null {
  if (seat.kind !== 'snapshot' || !seat.runKey) return null;
  try { return playerRunByKey(seat.runKey)?.ownerId ?? null; } catch { return null; }
}

export type ReportOutcome = 'sent' | 'already' | 'too_many' | 'guest' | 'unavailable' | 'failed';

/** Pure: the server's answer (or its refusal) as an outcome. */
export function reportOutcome(data: unknown, error: { message?: string; code?: string } | null): ReportOutcome {
  if (error) {
    const m = error.message ?? '';
    if (m.includes('too_many')) return 'too_many';
    if (m.includes('guest') || m.includes('not_signed_in')) return 'guest';
    // The database file is not applied yet (PostgREST: no such function).
    if (error.code === 'PGRST202' || error.code === '42883') return 'unavailable';
    return 'failed';
  }
  const d = data as { reported?: unknown; already?: unknown } | null;
  if (!d || d.reported !== true) return 'failed';
  return d.already === true ? 'already' : 'sent';
}

export async function sendPlayerReport(
  target: ReportTarget, reason: ReportReason, note: string, db: SupabaseClient | null = supabaseClient(),
): Promise<ReportOutcome> {
  if (!db) return 'unavailable';
  try {
    // rows: player_report returns ONE jsonb value ({ reported, already }), never a table (R-NET-01).
    const { data, error } = await db.rpc('player_report', {
      p_user: target.userId, p_reason: reason, p_note: note.trim().slice(0, REPORT_NOTE_MAX) || null,
      p_source: target.source, p_seen_name: target.name.slice(0, 64) || null,
    });
    return reportOutcome(data, error);
  } catch {
    return 'failed';
  }
}

/** What the window says after a send that did not simply work. */
export const REPORT_OUTCOME_TEXT: Record<Exclude<ReportOutcome, 'sent'>, string> = {
  already: 'You have already reported this player. We have it.',
  too_many: 'You have sent a lot of reports today. Try again tomorrow.',
  guest: 'Sign in to report a player. You can create an account in Settings.',
  unavailable: 'Reports are not available right now. Try again later.',
  failed: 'That did not go through. Check your connection and try again.',
};
