import type { RunState } from '@game/sim';
import { artSettled, requestArtList, requestHeldArtList, whenArtReady } from './artPreload';
import { cardPlateLookOf, plateLookUrls } from './cardPlate/cardPlateLook';
import { BACKDROP_TEXTURES } from './layoutConfig';
import { BACKDROPS, getBackdrop } from './backdrop';
import { LITE_ART } from './phoneArt';
import { heroPortrait, minionSkinMap } from './skins/skinArt';

/**
 * NO GAME STARTS WITHOUT ITS PICTURES (owner 2027-01-02: "we need to ensure theres never any pop in before someones
 * first game", R-PERF-GAME-ART-HOLD-01).
 *
 * The launch gate (`preloadPlan.ts`) no longer waits for every other player's minion skin or for backdrops nobody
 * picked. This is what makes that safe: a game's seats carry their own skins from the moment the lobby exists, so the
 * exact pictures it can show are known before its first frame. They go to the FRONT of the pipe, and the board does not
 * mount (so no clock runs) until each one has settled. In the usual case they are all here already and nothing waits.
 *
 * Every door into a game goes through it: the launch curtain waits under its own cover (HeroLaunchCurtain), and the rest
 * (Continue, a replay, a watched game, a Versus rejoin) wait under `GameArtCover`.
 *
 * A PHONE streams its art (preloadPlan.ts) and holds little of it, so it never waits here, as before.
 */

/** The longest a game waits. A picture that cannot be had by then shows its placeholder: a dead connection must not
 *  lock a player out of a game (the pipe itself keeps retrying). */
export const GAME_ART_WAIT_MS = 30_000;

type ArtRun = Pick<RunState, 'heroId' | 'cosmetics' | 'lobby'>;

/** Every picture this run can show that launch did not wait for: each seat's portrait and minion skins, and mine. */
export function gameArtUrls(run: ArtRun): string[] {
  const urls = new Set<string>();
  const wear = (heroId: string | null | undefined, c: RunState['cosmetics'] | null | undefined): void => {
    const face = heroPortrait(heroId, c);
    if (face) urls.add(face);
    for (const u of minionSkinMap(c).values()) urls.add(u);
  };
  wear(run.heroId, run.cosmetics);
  for (const seat of run.lobby?.seats ?? []) wear(seat.heroId, seat.cosmetics);
  urls.add(BACKDROP_TEXTURES[BACKDROPS[getBackdrop()].texture]?.url ?? '');
  urls.delete('');
  return [...urls];
}

/** The card plate my hand wears: held, never decoded ahead (see `requestHeldArtList`). */
const plateUrls = (run: ArtRun): string[] => {
  const look = cardPlateLookOf(run.cosmetics);
  return look ? plateLookUrls(look) : [];
};

/** Is every picture of this game here (or given up on)? */
export const gameArtReady = (run: ArtRun): boolean => LITE_ART || (gameArtUrls(run).every(artSettled) && plateUrls(run).every(artSettled));

/** Put this game's pictures at the front of the pipe without waiting (as soon as a table is known). */
export function warmGameArt(run: ArtRun): void {
  if (LITE_ART) return;
  requestHeldArtList(plateUrls(run), 'now');
  requestArtList(gameArtUrls(run), 'now');
}

/** Fetch this game's pictures first and resolve when every one has settled, or after `GAME_ART_WAIT_MS`. */
export function whenGameArtReady(run: ArtRun, onProgress?: (done: number, total: number) => void): Promise<void> {
  if (gameArtReady(run)) return Promise.resolve();
  warmGameArt(run);
  return new Promise((resolve) => {
    const cap = setTimeout(resolve, GAME_ART_WAIT_MS);
    void whenArtReady([...plateUrls(run), ...gameArtUrls(run)], onProgress).then(() => { clearTimeout(cap); resolve(); });
  });
}

// ── The curtain's own hold ──────────────────────────────────────────────────────────────────────────────────
// The launch curtain builds the run and begins the lobby reveal in one step. When it has to wait for art in between,
// the board must stay unmounted until the reveal has begun, or the shop clock would start under the cover.
let held = false;
const subs = new Set<() => void>();
const set = (v: boolean): void => { if (held !== v) { held = v; for (const f of [...subs]) f(); } };
export const gameArtHold = {
  hold: (): void => set(true),
  release: (): void => set(false),
  isHeld: (): boolean => held,
  subscribe: (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; },
};
