// @vitest-environment jsdom
/** SIGNING IN (R-GUEST-MODES-01): a guest is upgraded in place, and a signed-out device gets a plain sign-in code instead of
 *  an upgrade of a session that no longer exists. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ session: null as null | { user: { id: string } }, user: null as null | { id: string; is_anonymous: boolean }, updateUser: vi.fn(), signInWithOtp: vi.fn() }));
vi.stubEnv('VITE_SUPABASE_URL', 'http://test.local');
vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-key');
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: {
    getSession: async () => ({ data: { session: auth.session } }),
    getUser: async () => ({ data: { user: auth.user } }),
    updateUser: auth.updateUser, signInWithOtp: auth.signInWithOtp,
  } }),
}));
vi.setConfig({ testTimeout: 30000 });

const signIn = async () => (await import('./remoteBoards')).supabaseAuthProvider.signInWithEmail(' a@b.c ');

beforeEach(() => {
  auth.updateUser.mockReset().mockResolvedValue({ error: null });
  auth.signInWithOtp.mockReset().mockResolvedValue({ error: null });
});

describe('signInWithEmail', () => {
  it('signed out: sends a code that may create the account, and never tries to upgrade', async () => {
    auth.session = null; auth.user = null;
    expect(await signIn()).toEqual({ ok: true });
    expect(auth.updateUser).not.toHaveBeenCalled();
    expect(auth.signInWithOtp.mock.calls[0]![0]).toMatchObject({ email: 'a@b.c' });
    expect(auth.signInWithOtp.mock.calls[0]![0].options.shouldCreateUser).toBeUndefined();
  });

  it('a guest is upgraded in place, even when the user lookup failed', async () => {
    auth.session = { user: { id: 'u-1' } };
    for (const user of [{ id: 'u-1', is_anonymous: true }, null]) {
      auth.user = user;
      expect(await signIn()).toEqual({ ok: true });
    }
    expect(auth.updateUser).toHaveBeenCalledTimes(2);
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });
});
