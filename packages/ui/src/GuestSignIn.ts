import { remoteEnabled } from './remoteBoards';

/** "Accounts available" = an account backend is configured AND this device holds a session (a user id). Without one the
 *  account panel cannot work, so sign-in asks hide or say accounts are unavailable. */
export function accountsAvailable(userId: string | null): boolean {
  return remoteEnabled() && !!userId;
}
