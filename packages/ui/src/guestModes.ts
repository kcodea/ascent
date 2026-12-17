/**
 * GUESTS PLAY PRACTICE AND LEARN ONLY (owner 2026-12-17, R-GUEST-MODES-01). Every other mode (Ranked, Ranked Duos,
 * Unranked, Versus, the Gauntlet) needs a signed-in account.
 *
 * The home's START reads "Sign in" on those modes, and the store's own doors (`startLobby`, `startGauntlet`,
 * `startUnranked`, the Versus seats) check again, so no other button can start one. `submit-rating` and the game
 * session refuse a guest's rating too.
 *
 * NOT A GUEST: a build with no account backend (nothing to sign into), and a device holding an account's session that
 * could not be renewed yet (offline, or the first moments of a launch). A game already under way always finishes.
 */
import { remoteEnabled } from './remoteBoards';
import { storedAccountToken } from './storedAccount';

export interface AccountState { userId: string | null; anonymous: boolean }

/** True when this player must sign in before starting anything but Practice or Learn. */
export function guestLimited(account: AccountState): boolean {
  if (!account.anonymous && account.userId) return false;
  return remoteEnabled() && storedAccountToken() === null;
}

const GUEST_MODES: ReadonlySet<string> = new Set(['practice', 'learn', 'learnancients']);
/** Whether a home mode (partyModes.ts ids) is open to a guest. */
export const guestMayPlay = (modeId: string): boolean => GUEST_MODES.has(modeId);

/** The line beside START. */
export const signInToPlay = (modeLabel: string): string => `Sign in to play ${modeLabel}. Practice and Learn are open to guests.`;
