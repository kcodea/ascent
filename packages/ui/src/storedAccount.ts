/** The refresh token of an ACCOUNT session (never a guest's) Supabase stored on this device, or null. Its own module so
 *  the guest limit (guestModes.ts) can ask it without the backend client. */
export function storedAccountToken(): string | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !/^sb-.+-auth-token$/.test(k)) continue;
      const v = JSON.parse(localStorage.getItem(k) ?? 'null') as { refresh_token?: unknown; user?: { is_anonymous?: unknown } } | null;
      if (v && typeof v.refresh_token === 'string' && v.user && v.user.is_anonymous !== true) return v.refresh_token;
    }
  } catch { /* no storage, or not JSON: nothing to ask about */ }
  return null;
}
