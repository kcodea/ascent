/**
 * MUTE AND SUSPEND, what the PLAYER sees (owner 2026-12-15: "build the ban and mute tools"; R-MOD-SANCTION-01).
 *
 * A moderator can mute or suspend an account from the dashboard (supabase/migrations/2027-01-07-moderation-sanctions.sql).
 * The player is told that it happened, until when, and how to appeal (owner 2026-12-15), never the moderator's note.
 *
 *  - MUTED: the player's own sign-in token carries `app_metadata.muted_until`. remoteBoards hands it here on every
 *    session change; the lobby chat composer and a refused message say so. The server is what refuses the send.
 *  - SUSPENDED: the account cannot sign in, so this device became a guest. remoteBoards asks the server why
 *    (`suspension_notice`, answered only to the holder of that account's refresh token) and `SuspendedNotice` says
 *    so once, on the main menu.
 *
 * No game logic reads this store: it is wording only.
 */
import { create } from 'zustand';
import { SUPPORT_EMAIL } from '../support';

export interface Suspension { permanent: boolean; until: string | null }

export const useSanctions = create<{ mutedUntil: string | null; suspended: Suspension | null }>(() => ({ mutedUntil: null, suspended: null }));

/** A sanction with no end is written as the year 2999 (moderation.sanction_stamp). */
const PERMANENT_YEAR = 2900;

/** Pure: the mute still in force in a token's `app_metadata`, as its ISO end time; null when there is none. */
export function mutedUntilOf(appMetadata: unknown, now = Date.now()): string | null {
  const v = (appMetadata as { muted_until?: unknown } | null | undefined)?.muted_until;
  if (typeof v !== 'string') return null;
  const t = Date.parse(v);
  return Number.isFinite(t) && t > now ? v : null;
}

/** Pure: the server's `suspension_notice` answer; null unless it says suspended. */
export function suspensionOf(data: unknown): Suspension | null {
  const d = data as { suspended?: unknown; permanent?: unknown; until?: unknown } | null;
  if (!d || d.suspended !== true) return null;
  return { permanent: d.permanent === true, until: typeof d.until === 'string' ? d.until : null };
}

/** Pure: "22 December 2026", or null for a sanction with no end. */
export function sanctionDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime()) || d.getUTCFullYear() >= PERMANENT_YEAR) return null;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

const APPEAL = `Questions: ${SUPPORT_EMAIL}`;
/** Pure: what a muted player reads where they would type. */
export function mutedText(until: string): string {
  const date = sanctionDate(until);
  return date ? `You are muted until ${date}. ${APPEAL}` : `You are muted. ${APPEAL}`;
}
/** Pure: what a suspended player reads on the main menu. */
export function suspendedText(s: Suspension): string {
  const date = s.permanent ? null : sanctionDate(s.until);
  return `${date ? `This account is suspended until ${date}.` : 'This account is suspended.'} You are playing as a guest. ${APPEAL}`;
}
/** A sign-in refused because the account is suspended (no date: nobody is signed in to be told one). */
export const SUSPENDED_SIGN_IN_TEXT = `This account is suspended. ${APPEAL}`;

export function setMutedFromToken(appMetadata: unknown): void {
  const next = mutedUntilOf(appMetadata);
  if (useSanctions.getState().mutedUntil !== next) useSanctions.setState({ mutedUntil: next });
}
export function setSuspendedNotice(s: Suspension | null): void {
  if (s) useSanctions.setState({ suspended: s });
}
export const dismissSuspendedNotice = (): void => { useSanctions.setState({ suspended: null }); };

/** The muted sentence right now, or null (a mute that ran out while the game was open stops being said). */
export function mutedNotice(now = Date.now()): string | null {
  const until = useSanctions.getState().mutedUntil;
  return until && Date.parse(until) > now ? mutedText(until) : null;
}
export function useMutedNotice(): string | null {
  const until = useSanctions((s) => s.mutedUntil);
  return until && Date.parse(until) > Date.now() ? mutedText(until) : null;
}
