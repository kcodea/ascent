// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { COSMETICS } from '@game/progression';

/**
 * NO GAME STARTS WITHOUT ITS PICTURES (R-PERF-GAME-ART-HOLD-01): the board stays unmounted until every seat's skins
 * have settled, whichever door the game came through, and a game already let through is never held again.
 */
const pipe = vi.hoisted(() => {
  const done = new Set<string>();
  const asked: string[] = [];
  let waiters: { urls: string[]; go: () => void }[] = [];
  const flush = (): void => { waiters = waiters.filter((w) => { if (!w.urls.every((u) => done.has(u))) return true; w.go(); return false; }); };
  return { done, asked, finish: (urls: Iterable<string>) => { for (const u of urls) done.add(u); flush(); },
    wait: (urls: string[]) => new Promise<void>((go) => { waiters.push({ urls, go }); flush(); }), reset: () => { done.clear(); asked.length = 0; waiters = []; } };
});
vi.mock('./artPreload', async (orig) => ({
  ...(await orig<typeof import('./artPreload')>()),
  artSettled: (u?: string) => !u || pipe.done.has(u),
  requestArtList: (urls: Iterable<string>) => { pipe.asked.push(...urls); },
  requestHeldArtList: (urls: Iterable<string>) => { pipe.asked.push(...urls); },
  whenArtReady: (urls: string[]) => pipe.wait([...urls]),
}));

import { GAME_ART_WAIT_MS, gameArtHold, gameArtReady, gameArtUrls, whenGameArtReady } from './gameArt';
import { useGameArtHeld } from './GameArtCover';
import { skinArt } from './art';
import { useGame } from './store';

const skin = COSMETICS.find((c) => c.category === 'minion_skin' && c.target?.type === 'card' && skinArt(c.assets.art))!;
const cosmetics = { minionSkinByCardId: { [skin.target!.id]: skin.id } } as never;
const seat = (n: number, c?: unknown): never => ({ id: `s${n}`, heroId: 'warden', ...(c ? { cosmetics: c } : {}) }) as never;
const withSeats = (...seats: never[]): void => { const r = useGame.getState().run; useGame.setState({ run: { ...r, lobby: { ...(r.lobby ?? {}), seats } as never } }); };

let root: Root; let host: HTMLElement;
const Probe = ({ k }: { k: string }): JSX.Element => <i data-held={String(useGameArtHeld(true, k))} />;
const held = (): string => host.querySelector('i')!.dataset.held!;
const render = (k: string): Promise<void> => act(async () => { root.render(<Probe k={k} />); });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  pipe.reset(); gameArtHold.release();
  host = document.createElement('div'); root = createRoot(host);
  withSeats(seat(0), seat(5, cosmetics));
});
afterEach(async () => { await act(async () => root.unmount()); vi.useRealTimers(); });

describe('a game waits for its own pictures', () => {
  it("names another seat's minion skin", () => {
    expect(gameArtUrls(useGame.getState().run)).toContain(skinArt(skin.assets.art));
  });

  it('holds the board until the last one lands, and asks for them first', async () => {
    await render('a');
    expect(held()).toBe('true');
    expect(pipe.asked).toContain(skinArt(skin.assets.art));
    const all = gameArtUrls(useGame.getState().run);
    await act(async () => { pipe.finish(all.filter((u) => u !== skinArt(skin.assets.art))); });
    expect(held()).toBe('true');
    await act(async () => { pipe.finish(all); });
    expect(held()).toBe('false');
  });

  it('never holds at all when everything is here, and never again once a game is through', async () => {
    pipe.finish(gameArtUrls(useGame.getState().run));
    await render('a');
    expect(held()).toBe('false');
    pipe.reset();
    await render('a');
    expect(held()).toBe('false');
    await render('b'); // another game: asked afresh
    expect(held()).toBe('true');
  });

  it("the launch curtain's own hold keeps the board down even with the pictures here", async () => {
    pipe.finish(gameArtUrls(useGame.getState().run));
    gameArtHold.hold();
    await render('a');
    expect(held()).toBe('true');
    await act(async () => { gameArtHold.release(); });
    expect(held()).toBe('false');
  });

  it('a dead connection never locks a player out: the wait has an end', async () => {
    vi.useFakeTimers();
    let open = false;
    void whenGameArtReady(useGame.getState().run).then(() => { open = true; });
    await vi.advanceTimersByTimeAsync(GAME_ART_WAIT_MS - 1);
    expect(open).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(open).toBe(true);
    expect(gameArtReady(useGame.getState().run)).toBe(false);
  });
});
