/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** entered.ts reads the bridge lazily and keeps its state per module instance, so every test loads a fresh copy. */
type EnteredModule = typeof import('./entered');
const load = async (): Promise<EnteredModule> => import('./entered');
const holder = globalThis as { ascentDesktop?: unknown };

describe('the entered signal', () => {
  beforeEach(() => { vi.resetModules(); });
  afterEach(() => { delete holder.ascentDesktop; });

  it('is entered from the start without a launcher', async () => {
    const m = await load();
    expect(m.isEntered()).toBe(true);
    const start = vi.fn();
    m.whenEntered(start);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('behind a launcher, whenEntered waits for markEntered, then runs once', async () => {
    holder.ascentDesktop = { isDesktop: true, launcher: true };
    const m = await load();
    expect(m.isEntered()).toBe(false);
    const start = vi.fn();
    m.whenEntered(start);
    expect(start).not.toHaveBeenCalled();
    m.markEntered();
    expect(m.isEntered()).toBe(true);
    expect(start).toHaveBeenCalledTimes(1);
    m.markEntered();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('cancelling before entering means start never runs', async () => {
    holder.ascentDesktop = { isDesktop: true, launcher: true };
    const m = await load();
    const start = vi.fn();
    const cancel = m.whenEntered(start);
    cancel();
    m.markEntered();
    expect(start).not.toHaveBeenCalled();
  });

  it('cancelling after entering runs the cleanup start returned', async () => {
    holder.ascentDesktop = { isDesktop: true, launcher: true };
    const m = await load();
    const cleanup = vi.fn();
    const cancel = m.whenEntered(() => cleanup);
    m.markEntered();
    expect(cleanup).not.toHaveBeenCalled();
    cancel();
    expect(cleanup).toHaveBeenCalledTimes(1);
    cancel();
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('markEntered twice runs each start once', async () => {
    holder.ascentDesktop = { isDesktop: true, launcher: true };
    const m = await load();
    const a = vi.fn();
    const b = vi.fn();
    m.whenEntered(a);
    m.whenEntered(b);
    m.markEntered();
    m.markEntered();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    // A start registered after entering runs at once, and only once.
    const c = vi.fn();
    m.whenEntered(c);
    m.markEntered();
    expect(c).toHaveBeenCalledTimes(1);
  });

  it('a desktop shell without a launcher is entered from the start', async () => {
    holder.ascentDesktop = { isDesktop: true, launcher: false };
    const m = await load();
    expect(m.isEntered()).toBe(true);
  });
});
