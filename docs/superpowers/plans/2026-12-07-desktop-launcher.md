# Desktop Launcher Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Windows desktop app opens in a small windowed launcher (team portrait, news tiles, loading bar, update bar) and the player enters the fullscreen game with one "Enter Ascent" click, with menu music carrying across.

**Architecture:** Two windows in one Electron app. A frameless 1280x720 launcher window (a self-contained page under `apps/desktop/launcher/`) sits in front while the unchanged game window loads hidden behind it and relays progress and news through the main process. Every "what shows, what is lit" decision is one pure function in the shell; the launcher page only draws the view it is pushed. At Enter the launcher fills with light, the shell shows the game window already covered in the same light, closes the launcher, and the game fades the light off.

**Tech Stack:** Electron (main process CommonJS, bundled by esbuild via `scripts/bundle-shell.mjs`), electron-updater, plain HTML/CSS/JS for the launcher page, React + Zustand in the game (`packages/ui`), Vitest.

**Spec:** [`docs/superpowers/specs/2026-12-07-desktop-launcher-design.md`](../specs/2026-12-07-desktop-launcher-design.md). The mock beside it (`assets/2026-12-07-launcher/launcher-mock.html`, `ready.png`) is the visual source of truth. Read both before any task.

## Global Constraints

- Never commit or push to `main`. Branch, PR, squash-merge, wait for green `verify`, never `--admin`. Nothing reaches players until the owner says "Ship Ascent"; never run `npm run ship`.
- New worktree off latest `origin/main` under `.claude/worktrees/`; run `FFMPEG_BIN="$(pwd -W)/package.json" npm ci` inside it before trusting any check.
- Before claiming done: `npm run typecheck && npm run lint && npm test && npm run build:web`, all green.
- The mock's rendered result is the look. Rebuild its CSS clean; do not copy the mock's stylesheet.
- Launcher window: frameless, not resizable, 1280 x 720 logical px, centred on the primary display, background `#03060e`, shown on `ready-to-show`. Smaller work area: one zoom factor, never scroll.
- In any looping animation, animate only `transform` and `opacity`. No `title=` attributes. Gauntlet cursor everywhere, never a bare `cursor:` keyword. Font is Outfit. Token values are copied into the launcher stylesheet with a comment naming the token.
- The launcher page has no network access and reads the game bundle only for images over `app://ascent/`.
- The main process trusts nothing a page sends: numbers clamped, strings length-limited and rendered as text (`textContent`, never `innerHTML`), click messages carry no data.
- Limits, verbatim: check hold `8000` ms, download stall `45000` ms, install attempts `2`, quit watchdog `15000` ms.
- `ASCENT_SMOKE=1` skips the launcher and behaves exactly as today. Browser, phone and smoke boot are unchanged.
- Player-facing copy: plain English, no em dashes, never "Oath" or "climb". Version label form is `V` + version (`V0.2.28`).
- Reduced motion: no breathing glow, no hover zoom, the launch is a plain fade.
- Every owner ruling ships as an approved rule in `packages/rules/src/registry/approved/foundation.ts` (appended at the END of the array), in the same PR as the behaviour, with `owner-chat` evidence and enforcement refs that exist on disk. Never edit `docs/docbot2/final-report.md`.
- Commit messages end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. **The player closes the launcher (or the app is killed) mid-load, mid-download or mid-charge.** Expected: the whole app quits, the held (invisible) game window goes with it, no orphan `ASCENT.exe`, no half-counted install attempt. Test in Task 6.
2. **A second double-click on the icon** while the launcher is up, or while in the game. Expected: the visible window is focused; never two launchers. Test in Task 6.
3. **The game behind the launcher hangs without dying** (no progress, never "loaded"). Expected: after `60000` ms with no progress the loading row says so and offers Try again. Test in Tasks 2 and 6.
4. **A display smaller than 1280 x 720 of work area** (small laptop, 150% scaling). Expected: the whole page zooms down to fit, nothing scrolls or clips. Test in Task 6.
5. **Garbage over the bridge from the game page:** `NaN`, negative or `done > total` progress, 50 news entries, a 10,000 character text, a picture of `../../secret.png` or `https://x/y.png`. Expected: clamped, truncated or dropped; the launcher never shows it raw. Test in Task 3.

## Delivery

Three pieces, in this order:

- **Task 0** is a throwaway spike on branch `spike/hidden-game-window`. It is never merged. Its result is written into this file. **If it fails both ways, stop and go back to the owner.**
- **PR A, `feat/menu-music`:** Task 1.
- **PR B, `feat/desktop-launcher`:** Tasks 2 to 11. Create the branch from `docs/launcher-design` rebased on `origin/main`, so the spec and this plan travel with it.

## The contract (shared by every task)

Timing and limits live in ONE file, `apps/desktop/launcher/launchTiming.cjs`:

```js
module.exports = {
  CHARGE_MS: 500, RIPPLE_MS: 500, RECEDE_MS: 500, REDUCED_FADE_MS: 300,
  LIGHT: '#fff3cf',
  LIGHT_FULL_GRACE_MS: 1000, // shell proceeds if the page never says the light is full
  LIGHT_ON_GRACE_MS: 300,    // shell proceeds if the game never says it is covered
  CHECK_HOLD_MS: 8000, STALL_MS: 45000, LOAD_STALL_MS: 60000,
  WIDTH: 1280, HEIGHT: 720, BACKGROUND: '#03060e',
};
```

IPC channels. Game window (`preload.cjs`):

| Channel | Direction | Payload |
|---|---|---|
| `ascent:load-progress` | game to shell | `done`, `total` |
| `ascent:loaded` | game to shell | `{ resumable: boolean }` |
| `ascent:news` | game to shell | `LauncherNews[]` |
| `ascent:enter` | shell to game | `{ light: string, recedeMs: number, reducedFadeMs: number }` : cover yourself now |
| `ascent:light-on` | game to shell | none |
| `ascent:recede` | shell to game | none |
| `ascent:entered` | game to shell | none |

Launcher window (`launcherPreload.cjs`, exposed as `window.ascentLauncher`):

| Channel | Direction | Payload |
|---|---|---|
| `launcher:get-state` | page invokes | returns `LauncherState` |
| `launcher:state` | shell to page | `LauncherState` |
| `launcher:minimise`, `launcher:close`, `launcher:install`, `launcher:enter`, `launcher:light-full`, `launcher:try-again` | page to shell | none |
| `launcher:abort-launch` | shell to page | none |

Shapes (JSDoc typedefs in the `.cjs` files; TypeScript interfaces where the game uses them):

```ts
type UpdateState = 'off' | 'checking' | 'current' | 'downloading' | 'ready' | 'error';
interface LauncherNews { date: string /* YYYY-MM-DD */; tag: string; text: string; category: 'Balance' | 'Systems'; picture: string | null }
interface NewsTile { date: string; tag: string; text: string; category: 'Balance' | 'Systems'; pictureUrl: string | null /* app://ascent/... */ }
interface LauncherView {
  load: { label: string; percent: number /* 0..100 integer */; tryAgain: boolean };
  update: null | { label: string; percent: number | null /* null = indeterminate */ };
  install: 'hidden' | 'dim' | 'lit';
  enter: 'dim' | 'lit';
}
interface LauncherState {
  version: string; view: LauncherView; news: NewsTile[];
  timing: { chargeMs: number; rippleMs: number; reducedFadeMs: number; light: string };
  replay: boolean;
}
```

---

### Task 0: Spike: does the game boot while hidden?

Throwaway. No tests, no PR. Branch `spike/hidden-game-window` off `origin/main`.

**Files:**
- Modify (throwaway): `apps/desktop/main.cjs`, `packages/ui/src/Boot.tsx`
- Modify (kept): this plan, section "Spike result" below

- [ ] **Step 1: Instrument.** In `Boot.tsx` record on `window.__spike`: `artReadyAt`, `warmDoneAt`, `warmCapped` (true when `bootWarm` resolved by its `BOOT_WARM_CAP_MS` timeout) as `performance.now()` values. In `main.cjs`, behind `ASCENT_SPIKE=hidden`: never show the game window; poll `window.__ascentReady` and `window.__spike` every 250 ms through `executeJavaScript`; once ready, start an `<audio>` on `music/bg.mp3` and read `currentTime` twice 1 s apart; then `show()` + fullscreen and have the page record 60 `requestAnimationFrame` timestamps starting at the show; write everything to the file named by `ASCENT_SPIKE_OUT`. Behind `ASCENT_SPIKE=shown` do the same with the window shown from the start (the baseline).
- [ ] **Step 2: Build the unpacked app** exactly as the `build` job in `.github/workflows/desktop-release.yml` does (output `apps/desktop/release-ci/win-unpacked/ASCENT.exe`).
- [ ] **Step 3: Run each mode three times**, cold. Tabulate: time to `artReadyAt`, time to `warmDoneAt`, `warmCapped`, audio advancing (yes/no), delay from `show()` to first frame, largest gap between the first 60 frames.
- [ ] **Step 4: Judge against the bar.** Hidden passes when ALL hold: the gate completes; `warmCapped` is no more frequent than in the baseline; audio advances; first frame within 100 ms of `show()`; no frame gap over 50 ms in the first 60.
- [ ] **Step 5: If hidden fails,** rerun with `webPreferences.backgroundThrottling: false` on the game window. If that still fails, rerun with the fallback: game window shown fullscreen from the start but `transparent: true`, `setIgnoreMouseEvents(true)`, `skipTaskbar: true`, `focusable: false`, restored at the swap.
- [ ] **Step 6: Record** the table and the winning variant under "Spike result" below, commit that edit to `docs/launcher-design`, delete the spike branch. **If no variant passes, stop: tell the owner, and do not start Task 2.**

#### Spike result

Run 2026-12-07 on the owner's machine (Windows 11, 240 Hz, 2560x1440 at 125%), cold profile each. **Variant: `OPACITY` (a normal framed window held at opacity 0). Superseded the first pick, `TRANSPARENT`.**

| Mode | Runs | Art gate opens | Warm-up capped | Audio plays | show to first frame | Runs with a frame gap over 50 ms |
|---|---|---|---|---|---|---|
| shown (baseline) | 7 | 13.5 to 18.4 s | 0 | 7/7 | 2 to 12 ms | 0 |
| hidden (all variants, throttling on or off, pre-sized) | 12 | about 2.6 s (hollow, see below) | 0 | 12/12 | 23 to 167 ms | 6 (180 to 300 ms, on the first or second frame) |
| transparent | 6 | 13.9 to 14.8 s | 0 | 6/6 | 15 to 22 ms | 1 (62 and 73 ms, about 140 ms after the reveal) |
| opacity only (not transparent, shown, opacity 0) | 6 | not recorded | not recorded | not recorded | 4 to 9 ms | 0 (largest gap 20.5 ms) |

What the build must take from it:

- **A never-shown window's art gate is hollow.** It "opens" five times faster and the cost lands as a 180 to 300 ms hitch on the first visible frames. Plain `show: false` is out. The shell already ships `backgroundThrottling: false`, so there is no throttling variant to try.
- **`transparent: true` is out too.** A transparent window came out frameless after leaving fullscreen (F11) in 3 of 3 runs, which breaks the "the game window, its frame and F11 are untouched" anti-goal.
- **The held game window** is a NORMAL framed fullscreen window (never `transparent`, never `show: false`), created and shown exactly as the game window always is, then held with `setOpacity(0)`, `setIgnoreMouseEvents(true)`, `setSkipTaskbar(true)`, `setFocusable(false)`. `setOpacity(0)` is what hides it. The reveal is `setOpacity(1)`, `setIgnoreMouseEvents(false)`, `setSkipTaskbar(false)`, `setFocusable(true)`, `focus()`. This variant passed 6/6: first frame 4 to 9 ms after the reveal, largest frame gap 20.5 ms.
- **Ruling (controller), kept as a safety margin:** the game holds the light until its frames are steady (Task 7: three consecutive frame gaps of 34 ms or less, or 600 ms, whichever comes first) before it starts to recede, so any late hitch lands under the light, where the player cannot see it. If the hand-off still shows a hitch in Task 11's capture, go back to the owner.
- `requestAnimationFrame` fires and `document.visibilityState` is `visible` while held; audio plays with no gesture; the boot warm-up completes. A cold first launch takes about 14.5 s to open the gate on this machine: that is how long the launcher is on screen.
- Reference code for the window options is on the local branch `spike/hidden-game-window` (`apps/desktop/spike.cjs`); read it, do not merge it.

---

### Task 1 (PR A): Menu music

**Files:**
- Create: `apps/web/public/music/menu.mp3` (copy of `C:\Users\micha\Downloads\Harnessing the Ascent.mp3`; run `git check-attr -a` on it and follow whatever `.gitattributes` says for `*.mp3`)
- Create: `packages/ui/src/musicBoot.ts`
- Create: `packages/ui/src/patch-notes/<ship-date>-menu-music.ts`
- Modify: `packages/ui/src/music.ts`, `packages/ui/src/music.test.ts`, `packages/ui/src/Game.tsx:356-358,454`, `apps/web/src/main.tsx`, the `@game/ui` public entrypoint (export `installMusic`), `packages/rules/src/registry/approved/foundation.ts`, `docs/GAME-RULES.md` (only if it states that menus are silent)

**Interfaces:**
- Produces: `MENU_TRACK = 'menu'`; `isMenuMusicWanted(s: MusicStateLike): boolean`; `installMusic(): () => void` (sets the audio context provider, runs `syncMusic` once and on every store change; returns the unsubscribe).
- `syncMusic(s)` keeps its signature and now chooses between three wants: menu theme, lobby music, silence.

- [ ] **Step 1: Listen to the loop point.** Decode the file's first and last 2 s (ffmpeg is in the repo's toolchain) and decide: gapless (`element.loop = true`) only if the tail runs into the head with no audible silence or click; otherwise fade out and back in with `MUSIC_FADE_MS`. Record the decision in a comment above `MENU_TRACK`.
- [ ] **Step 2: Write the failing tests** in `music.test.ts`, new `describe('menu theme')`, using the existing `__setMusicDepsForTests` fakes:

```ts
it('plays on every pre-run screen', () => {
  for (const s of [title(), heroPick(), practiceSetup()]) expect(isMenuMusicWanted(s)).toBe(true);
});
it('never during a run, a replay, a tutorial or a Scene Builder rig', () => {
  for (const s of [lobbyRun(), replay(), tutorial(), sandboxRig()]) expect(isMenuMusicWanted(s)).toBe(false);
});
it('starts with no delay and fades in over MUSIC_FADE_MS', () => { /* syncMusic(title()); element src ends /music/menu.mp3; gain ramps 0 -> level() over 600 */ });
it('stops with MUSIC_STOP_FADE_MS when a run starts, then lobby music follows its own 3 s rule', () => { /* syncMusic(title()); syncMusic(lobbyRun()); 150 ms stop; bg starts at MUSIC_START_DELAY_MS */ });
it('starts again when the player returns to the menus', () => {});
it('loops', () => { /* per Step 1: element.loop === true, OR ended -> same track again after the fade */ });
it('obeys the Music slider and mute', () => {});
it('retries on the first gesture when autoplay is blocked', () => {});
```

Rewrite the existing test at line 116 ('never on the title, the hero picker, the Practice setup...') so it asserts the LOBBY tracks never play there.

- [ ] **Step 3: Run** `npx vitest run packages/ui/src/music.test.ts`. Expected: the new tests fail.
- [ ] **Step 4: Implement in `music.ts`.** `isMenuMusicWanted(s) = isPreRun(s) && !s.replaying`. The menu theme reuses the lobby path's element creation (`preload='none'`, streamed), `level()`, `masterOutput` routing and `onNextGesture` retry. Menu and lobby never overlap: leaving one always runs the stop fade first.
- [ ] **Step 5: Move the wiring.** Create `installMusic()` in `musicBoot.ts` from the three lines at `Game.tsx:356-358`; delete them and the unsubscribe at `Game.tsx:454`; call `installMusic()` in `apps/web/src/main.tsx` before `createRoot(...)`, so the theme starts before the loading gate.
- [ ] **Step 6: Run** `npx vitest run packages/ui/src/music.test.ts packages/ui/src/verdictChimesRemoved.test.ts`. Expected: PASS.
- [ ] **Step 7: Rules.** Amend `R-PRESENT-06` (line ~1087): title and statement now say lobby music plays only inside a run AND the menus play the menu theme; keep its evidence and add `{ kind: 'owner-chat', ref: 'Owner (Mike), 2026-12-07', quote: 'here is the soundtrack to play on loop' }` and a second entry quoting `'Yes, carry to menu'`. Append new rule `R-MENU-MUSIC-01` (grep first; pick the next free number): "The menu theme plays on every screen before a run and stops when the run's shop appears; it loops, follows the Music slider and mute, and never plays during a replay, a tutorial or a Scene Builder rig." Enforcement ref `packages/ui/src/music.test.ts`, `lastVerifiedAt` today.
- [ ] **Step 8: Patch note** (`category: 'Systems'`): "The menus now have music. It follows the Music slider in Settings."
- [ ] **Step 9: Gates.** `npx vitest run packages/rules && npm run docbot:report -- --check && npm run typecheck && npm run lint && npm test && npm run build:web`. Expected: all green.
- [ ] **Step 10: Commit, push, open PR A,** arm `gh pr merge --auto --squash`.

---

### Task 2: The launcher's decision function

**Files:**
- Create: `apps/desktop/launcher/launchTiming.cjs` (the block in "The contract")
- Create: `apps/desktop/launcher/launcherView.cjs`
- Test: `apps/desktop/launcher/launcherView.test.ts`

**Interfaces:**
- Produces: `launcherView(input: LauncherInput): LauncherView`

```ts
interface LauncherInput {
  now: number; startedAt: number;
  load: { done: number; total: number; loaded: boolean; failed: boolean; lastProgressAt: number };
  update: { state: UpdateState; version: string | null; percent: number; percentMovedAt: number };
  installing: boolean; installFailed: boolean;
  justInstalled: string | null; // version, on the first launch after installing it
  resumable: boolean;           // a Versus match is waiting to be resumed
  enterLatched: boolean;        // Enter has already lit once this launch
}
```

- [ ] **Step 1: Write the failing tests.** Load with `createRequire(import.meta.url)('./launcherView.cjs')` as `updater.test.ts` does. A helper `input(patch)` returns a loaded, update-off, `now = 100000`, `startedAt = 0` input. Exact copy is asserted:

| Case | `load` | `update` | `install` | `enter` |
|---|---|---|---|---|
| nothing reported yet (`total 0`) | `Loading`, 0, no tryAgain | null | hidden | dim |
| `done 30, total 120`, not loaded | `Loading`, 25 | null | hidden | dim |
| loaded; update `off` / `current` / `error` | `Ready`, 100 | null | hidden | lit |
| loaded; `checking`, `now - startedAt = 7999` | `Ready`, 100 | null | hidden | dim |
| loaded; `checking`, `now - startedAt = 8000` | same | null | hidden | lit |
| loaded; `downloading` 40, moved 44999 ms ago, `0.3.0` | `Ready` | `Downloading V0.3.0`, 40 | dim | dim |
| same, moved 45000 ms ago | `Ready` | same | dim | lit |
| loaded; `ready` `0.3.0` | `Ready` | `V0.3.0 downloaded`, 100 | lit | dim |
| not loaded; `ready` | `Loading` | `V0.3.0 downloaded`, 100 | lit | dim |
| `ready`, `resumable` | `Ready` | `Match in progress. Update after your match.`, 100 | lit | lit |
| `ready`, `enterLatched` | `Ready` | `V0.3.0 downloaded`, 100 | lit | lit |
| `installing` (`0.3.0`) | `Loading`, 0 | `Installing V0.3.0`, `null` | hidden | dim |
| `installFailed`, loaded | `Ready` | `The update could not start. You can play now.`, `null` | hidden | lit |
| `justInstalled '0.3.0'`, update `current`, loaded | `Ready` | `V0.3.0 complete`, 100 | hidden | lit |
| `justInstalled`, but update `downloading` | | the downloading row wins | dim | per the stall rule |
| `load.failed` | `The game did not load.`, 0, tryAgain | per update state | per update state | dim |
| not loaded, `now - lastProgressAt = 60000` | `The game did not load.`, tryAgain | | | dim |
| `enterLatched` but `load.failed` | tryAgain | | | dim |

Plus: `percent` is always an integer 0 to 100 even for `done > total`, negatives or `NaN`; a `null` version renders the row label without a version rather than `Vnull`.

- [ ] **Step 2: Run** `npx vitest run apps/desktop/launcher/launcherView.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `launcherView`.** Pure: no timers, no `Date`. Enter is lit when `loaded && !failed && !installing && (enterLatched || gate)`, where gate is: `off/current/error` true; `checking` after `CHECK_HOLD_MS`; `downloading` after `STALL_MS` without movement; `ready` only when `resumable || installFailed`.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `feat(desktop): launcher decision function`.

---

### Task 3: Cleaning what the game page sends

**Files:**
- Create: `apps/desktop/launcher/launcherInput.cjs`
- Test: `apps/desktop/launcher/launcherInput.test.ts`

**Interfaces:**
- Produces: `cleanProgress(done: unknown, total: unknown): { done: number; total: number } | null`; `cleanNews(raw: unknown, distDir: string, fs: { existsSync(p: string): boolean }): NewsTile[]`

- [ ] **Step 1: Write the failing tests.**

```ts
expect(cleanProgress(30, 120)).toEqual({ done: 30, total: 120 });
expect(cleanProgress(500, 120)).toEqual({ done: 120, total: 120 });
expect(cleanProgress(3.7, 10)).toEqual({ done: 3, total: 10 });
for (const bad of [[NaN, 1], [-1, 5], ['3', 5], [1, Infinity], [1, 1e9]]) expect(cleanProgress(...bad)).toBeNull(); // total cap 100000
expect(cleanNews('nope', DIST, fs)).toEqual([]);
expect(cleanNews(Array(50).fill(good), DIST, fs)).toHaveLength(3);
expect(cleanNews([{ ...good, text: 'x'.repeat(10000) }], DIST, fs)[0].text).toHaveLength(240);
expect(cleanNews([{ ...good, date: '12/7' }], DIST, fs)).toEqual([]);            // date must match /^\d{4}-\d{2}-\d{2}$/
expect(cleanNews([{ ...good, category: 'Hax' }], DIST, fs)).toEqual([]);
// pictures: each of these yields pictureUrl null, the entry itself is kept
for (const p of ['../../secret.png', '/abs/x.png', 'C:\\x.png', 'https://x/y.png', 'app://ascent/x.png', 'art/x.exe', 'art/missing.webp', 'art\\..\\x.png', 42])
  expect(cleanNews([{ ...good, picture: p }], DIST, fs)[0].pictureUrl).toBeNull();
expect(cleanNews([{ ...good, picture: 'art/ok.webp' }], DIST, fs)[0].pictureUrl).toBe('app://ascent/art/ok.webp');
```

`tag` is cut to 40 characters. Allowed picture extensions: `webp`, `png`, `jpg`, `jpeg`.

- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement** both functions. A picture is accepted only when `path.resolve(distDir, picture)` stays inside `distDir` and exists.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `feat(desktop): validate launcher input from the game window`.

---

### Task 4: Updater: install from the launcher, not at launch

**Files:**
- Modify: `apps/desktop/updater.cjs` (`decideLaunch` line 74, `restartToInstall` 124-129, `startUpdater` 131, marker drop 208-216, `runInstall` 235-292, exports 294)
- Modify: `apps/desktop/updater.test.ts`
- Delete: `apps/desktop/updating.html`, `apps/desktop/updatingPreload.cjs`
- Modify: `scripts/bundle-shell.mjs:4-9,37,39` (drop `updatingPreload.cjs`, `updating.html`, the `updating-logo.png` copy), `.github/workflows/desktop-release.yml:107-109` (drop that file check)

**Interfaces:**
- Produces:
  - `startUpdater(deps)` with `deps = { app, autoUpdater, fs, env, resourcesPath, onStatus(status): void }`. It no longer creates any window and never installs by itself.
  - `getUpdateStatus(): { state: UpdateState; version: string | null; percent: number; justInstalled: string | null }`
  - `installNow(onFailed: () => void): boolean` : false (and does nothing) unless the state is `ready`. Otherwise counts the attempt in `pending-update.json`, calls `autoUpdater.quitAndInstall(false, true)`, and calls `onFailed` once if the app is still running after `QUIT_WATCHDOG_MS` or `autoUpdater` emits `error`.
  - `restartToInstall(app)`: `app.relaunch` with `--ascent-install` appended to the current arguments (never doubled), then `app.quit()`.
- Consumes: nothing from other tasks.

- [ ] **Step 1: Rewrite the tests.** Shrink `harness()` to the new deps (drop `FakeWindow`, `createGameWindow`, `windowOptions`, `updatingHtml`; add `onStatus = vi.fn()`). Delete the install-at-launch tests (lines 117-275 and the `'install'` cases of `decideLaunch` at 30-50). Add:

```ts
it('a pending marker for a newer version does not install at launch: it checks, then reports ready', () => {
  const h = harness({ marker: { version: '0.2.1', attempts: 0 } });
  startUpdater(h.deps);
  expect(h.au.quitAndInstall).not.toHaveBeenCalled();
  h.au.emit('update-downloaded', { version: '0.2.1' });
  expect(getUpdateStatus()).toMatchObject({ state: 'ready', version: '0.2.1' });
});
it('first launch on the version the marker names reports justInstalled once and drops the marker', () => {
  const h = harness({ marker: { version: '0.2.1', attempts: 1 }, version: '0.2.1' });
  startUpdater(h.deps);
  expect(getUpdateStatus().justInstalled).toBe('0.2.1');
  expect(h.files.has(MARKER)).toBe(false);
});
it('installNow refuses unless ready', () => { /* state checking -> false, quitAndInstall not called */ });
it('installNow counts the attempt before quitting', () => { /* marker attempts 0 -> 1, then quitAndInstall(false, true) */ });
it('installNow: still running after 15 s calls onFailed once', () => { /* advanceTimersByTime(15000) */ });
it('installNow: an updater error calls onFailed once, not twice with the watchdog', () => {});
it('two failed installs of one version write the skip file; that version is never reported ready again', () => {});
it('a newer version than the skipped one is offered normally', () => {});
it('restartToInstall relaunches with --ascent-install exactly once', () => {
  /* argv already containing the flag -> relaunch args contain it once */
});
it('onStatus fires on every state change', () => {});
```

Keep the boot-path and status-walk tests (lines 279-334), adapted to the new deps.

- [ ] **Step 2: Run** `npx vitest run apps/desktop/updater.test.ts`. Expected: the new tests fail.
- [ ] **Step 3: Implement.** Remove `runInstall`, `INSTALL_TIMEOUT_MS` and the `'install'` branch of `decideLaunch`. The marker is written on download exactly as today; only `installNow` increments `attempts`. `MAX_INSTALL_ATTEMPTS` and `QUIT_WATCHDOG_MS` keep their values.
- [ ] **Step 4: Delete** the two `updating*` files and their three packaging references.
- [ ] **Step 5: Run** `npx vitest run apps/desktop`. Expected: PASS. (`main.cjs` still calls the old `startUpdater` shape; it is rewired in Task 6. Do not push between Task 4 and Task 6.)
- [ ] **Step 6: Commit** `feat(desktop): updater installs on request and reports a finished install`.

---

### Task 5: The launcher page (look) and its packaging

**Files:**
- Create: `apps/desktop/launcher/launcher.html`, `launcher.css`, `launcher.js`, `launcherPreload.cjs`
- Create: `apps/desktop/launcher/art/team-portrait.webp` (copy of `docs/superpowers/specs/assets/2026-12-07-launcher/team-portrait-2560.webp`), `art/logo-icon.png` (the gold icon embedded in the mock), `art/tile-balance.webp`, `art/tile-systems.webp` (512 px wide cuts of `C:/Game Assets/Ascent Art/Cosmetics/Board Backdrops/Autumn Fire (small).webp` and `Bamboo Forest (small).webp`; the owner will swap them)
- Create: `apps/desktop/launcher/fonts/outfit-latin-wght-normal.woff2` and `fonts/OFL.txt` (from the `@fontsource-variable/outfit` npm package: `npm pack` it in the scratch directory, copy the one file and the licence; do not add a dependency)
- Create: `apps/desktop/launcher/render.js` (the pure "view to DOM" function, loaded by the page and by its test)
- Test: `apps/desktop/launcher/render.test.ts` (`@vitest-environment jsdom`), `apps/desktop/launcherPackaging.test.ts`
- Modify: `scripts/bundle-shell.mjs` (copy the page files, `art/` and `fonts/` to `build/launcher/`; update the header comment), `scripts/package-desktop.mjs:57` (copy `build/launcher/` recursively into `resources/app/launcher/`), `.github/workflows/desktop-release.yml` (check `apps/desktop/build/launcher/launcher.html` exists)

**Interfaces:**
- Consumes: `LauncherState`, the launcher channel table.
- Produces: `window.ascentLauncher = { getState(): Promise<LauncherState>, onState(cb): () => void, onAbortLaunch(cb): () => void, minimise(), close(), install(), enter(), lightFull(), tryAgain() }` (frozen; sends carry no arguments). `render(root: HTMLElement, state: LauncherState): void` in `render.js`. `render.js` (and `launch.js` in Task 9) is a plain script, since the sandboxed page cannot `require`: it assigns its functions to `globalThis.ascentLauncherPage` and also to `module.exports` when `module` exists, so the test can load it.

- [ ] **Step 1: Write the failing render tests.**

```ts
it('draws the loading row', () => { /* label text, percent text '25%', fill style transform scaleX(0.25) */ });
it('hides the update row and Install Update when view.update is null / install hidden', () => {});
it('an indeterminate update row has no percent text and carries the is-running class', () => {});
it('buttons: lit is enabled, dim is disabled with aria-disabled, hidden is not in the tab order', () => {});
it('shows Try again only when load.tryAgain', () => {});
it('draws 0 to 3 tiles; the first is the large one; date reads "Dec 7"; a null pictureUrl uses the category default', () => {});
it('renders text as text', () => { /* a tile text of '<img src=x onerror=1>' appears literally; no img element is created from it */ });
it('never sets a title attribute and never an inline cursor', () => {});
it('prints the version as V0.2.28', () => {});
```

- [ ] **Step 2: Write the failing packaging test** `apps/desktop/launcherPackaging.test.ts`:

```ts
it('bundle-shell copies the launcher page, its art and its fonts', () => { /* script source names launcher.html, launcher.css, launcher.js, render.js, launcherPreload.cjs, 'art', 'fonts' */ });
it('package-desktop copies build/launcher', () => {});
it('nothing still refers to the retired updating page', () => { /* neither script nor the workflow contains "updating.html" or "updatingPreload" */ });
it('every local file the page refers to exists', () => { /* each src=, href= and url() in launcher.html / launcher.css that is not app:// resolves on disk */ });
it('the page is locked down', () => { /* launcher.html CSP meta is exactly: default-src 'none'; img-src 'self' app://ascent; style-src 'self'; script-src 'self'; font-src 'self' */ });
```

- [ ] **Step 3: Run** both tests. Expected: FAIL.
- [ ] **Step 4: Build the page to match the mock.** Open `launcher-mock.html` and `ready.png` and reproduce the rendered result with clean CSS. Fixed values from the spec and the mock: single portrait right of centre with an eased mask into the dark left; a heavily blurred, darkened copy behind (static, so the blur paints once); logo icon 66 px plus "ASCENT" 50 px top-left with the version under it; "Latest" heading with a gold hairline; one large tile (128 px picture) over two small tiles (78 px), thin gold outline, text panel `rgba(3,6,14,.88)`, text clamped to two lines; bottom bar 136 px fixed, `#03060e`, 1 px top line `rgba(200,149,63,.7)`, the art again at 7% opacity heavily blurred; bars 4 px, gold load and blue update, label left, percent right, grid `1fr 232px` with the button on the right; unlit buttons `opacity .38`. Enter Ascent is the Gem plate (`--ui-sheen`, `--ui-plate`, `--ui-edge`, `--ui-bevel`, text `#fff1d6`, values in `packages/ui/src/uiTheme.css:16-75`, applied as at lines 122-124) with the navy `#0d1a36` plate, pill, all caps, no icon. Install Update is `--ph-metal-gold` (`packages/ui/src/partyHome/shell/shell.css:54`) with navy text. The lit button's breathing glow is the opacity of a pseudo-element with a static shadow. Top strip is `-webkit-app-region: drag`; the minimise and close controls are `no-drag` buttons with `aria-label`s. Cursors: `url('app://ascent/cursors/gauntlet_default.svg') 6 2, auto` on `body`, `gauntlet_open.svg` on buttons. `@media (prefers-reduced-motion: reduce)` removes the glow animation and the tile hover zoom.
- [ ] **Step 5: `launcher.js`** calls `getState()`, subscribes to `onState`, calls `render`, and wires the buttons (click, and Enter/Space when focused). Tiles fade in when they first arrive. No transition code yet (Task 9).
- [ ] **Step 6: Update the two packaging scripts and the workflow check.**
- [ ] **Step 7: Run** `npx vitest run apps/desktop`. Expected: PASS.
- [ ] **Step 8: Look at it.** With a throwaway script, open `launcher.html` in headless Chrome at 1280 x 720 with a stubbed `window.ascentLauncher` returning the states `ready`, `downloading`, `install-ready`; screenshot each into `.claude/previews/launcher-build/`; compare against the mock stills side by side. Fix differences. Send the three stills to the owner with `SendUserFile` before going on.
- [ ] **Step 9: Commit** `feat(desktop): launcher page`.

---

### Task 6: The shell: two windows, one controller

**Files:**
- Create: `apps/desktop/launcher/launcherShell.cjs`
- Test: `apps/desktop/launcher/launcherShell.test.ts`
- Modify: `apps/desktop/main.cjs` (window creation, `whenReady`, second-instance handler, IPC at 185-197, updater call at 241-244, smoke at 39-44 and 144-181), `apps/desktop/preload.cjs`

**Interfaces:**
- Consumes: `launcherView`, `cleanProgress`, `cleanNews`, `launchTiming`, `getUpdateStatus`, `installNow`, the spike's variant.
- Produces:

```ts
createLauncherShell(deps: {
  BrowserWindow, ipcMain, screen, app,
  createGameWindow(opts: { behindLauncher: true }): BrowserWindow, // never shown by itself
  updater: { getUpdateStatus(): UpdateStatus; installNow(onFailed: () => void): boolean },
  fs, distDir: string, launcherDir: string, version: string,
  autoInstall: boolean,  // --ascent-install was passed
  replay: boolean,       // ASCENT_LAUNCHER_REPLAY=1
  now(): number, setTimeout, clearTimeout, setInterval, clearInterval,
  onEntered?(): void,    // launcher smoke
}): { open(): void; focus(): void; onUpdateStatus(): void; entered(): boolean }
```

- `preload.cjs` additions on `window.ascentDesktop`: `launcher: boolean` (true when `process.argv` contains `--ascent-launcher`), `reportLoadProgress(done, total)`, `reportLoaded(resumable)`, `reportNews(entries)`, `onEnter(cb)`, `lightOn()`, `onRecede(cb)`, `reportEntered()`.

- [ ] **Step 1: Write the failing tests** with a `FakeWindow` in the style of `updater.test.ts` (records constructor options, `show`, `close`, `focus`, `minimize`, `setFullScreen`, `webContents.send`, `webContents.setZoomFactor`, `reload`; is an `EventEmitter` for `ready-to-show`, `closed`, `render-process-gone`, `did-fail-load`), a fake `ipcMain` (`on`/`handle` maps, with a `sender` so the controller can check who is talking), and fake timers:

```ts
it('opens a frameless 1280x720 launcher and a game window that is held invisible', () => {
  /* options: frame false, resizable false, maximizable false, fullscreenable false, show false,
     backgroundColor '#03060e', useContentSize true, contextIsolation true, sandbox true, nodeIntegration false;
     game window created with behindLauncher: true and held: setOpacity(0), setIgnoreMouseEvents(true),
     setSkipTaskbar(true), setFocusable(false); never opaque before the swap */
});
it('zooms to fit a small work area and never exceeds 1', () => {
  /* workArea 1024x640 -> zoom 0.8, content size 1024x576; workArea 2560x1400 -> zoom 1, 1280x720 */
});
it('pushes a new state when progress arrives, and ignores garbage', () => {});
it('only the game window may report progress, loaded and news; only the launcher may click', () => {});
it('re-evaluates on a 1 s tick so the 8 s check hold and the 45 s stall release without any message', () => {});
it('Enter is ignored while dim', () => {});
it('Enter latches: once lit it stays lit when a late download finishes', () => {});
it('the launch: enter -> game told to cover -> light-full + light-on -> game shown fullscreen -> launcher closed -> recede', () => {
  /* order asserted from one shared call log; ascent:enter payload is { light: '#fff3cf', recedeMs: 500, reducedFadeMs: 300 } */
});
it('proceeds when the page never reports light-full (CHARGE_MS + RIPPLE_MS + 1000) or the game never reports light-on (300)', () => {});
it('a second Enter click during the launch does nothing', () => {});
it('the game window dying before the swap aborts the launch: launcher:abort-launch is sent and the loading row offers Try again', () => {});
it('Try again reloads the game window and restarts the bar at 0', () => {});
it('no progress for 60 s before loaded -> Try again', () => {});
it('Install Update: closes the game window, then installNow; the view shows Installing with the loading row at 0', () => {});
it('a failed install recreates the held (invisible) game window and lets the player in', () => {});
it('autoInstall starts the install the first time the updater reports ready, once', () => {});
it('autoInstall with nothing to install behaves as a normal launch', () => {});
it('closing the launcher before entering closes the game window and quits the app', () => {});
it('closing during the charge quits too, and never shows the game window', () => {});
it('focus() targets the launcher before entering and the game window after', () => {});
it('after entering, launcher messages are ignored and the tick is stopped', () => {});
it('the launcher window cannot navigate or open windows', () => { /* will-navigate prevented; setWindowOpenHandler returns deny */ });
```

- [ ] **Step 2: Run** `npx vitest run apps/desktop/launcher/launcherShell.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `createLauncherShell`.** One internal `recompute()` builds `LauncherInput` from stored facts, calls `launcherView`, sets `enterLatched` when Enter comes back lit, and pushes `launcher:state` only when the serialised state changed. `holdGameWindow(win)` / `revealGameWindow(win)` are two small functions implementing the `OPACITY` variant exactly as listed under "Spike result"; `revealGameWindow` ends with the window fullscreen, opaque, focusable, on the taskbar and focused, exactly as today's `ready-to-show` path leaves it. In `ASCENT_SMOKE=launcher` the held window is not fullscreen but is otherwise held the same way.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Wire `main.cjs`.**
  - `createGameWindow({ behindLauncher })` adds `--ascent-launcher` to `webPreferences.additionalArguments` (never `transparent`; see "Spike result") and skips today's show-on-ready when `behindLauncher` (the shell holds and reveals it).
  - Normal launch: `createLauncherShell(...).open()`, then `startUpdater({ ..., onStatus })` where `onStatus` calls `shell.onUpdateStatus()` and keeps forwarding `ascent:update-ready` to the game window.
  - `ASCENT_SMOKE=1`: no launcher, today's path, unchanged output.
  - `ASCENT_SMOKE=launcher`: real launcher flow, not fullscreen, no single-instance lock, updater off; the shell auto-clicks Enter when it lights; the report written to `ASCENT_SMOKE_OUT` is today's report plus `launcher: { shown: true, ready: true, entered: true }`, and `ok` requires all three and `__ascentReady`. Same 4 minute cap.
  - The second-instance handler calls `shell.focus()`.
  - `ascent:install-update` (the in-game notice) keeps calling `restartToInstall(app)`; `autoInstall` is `process.argv.includes('--ascent-install')`.
- [ ] **Step 6: Add the preload methods.** Each is a thin `ipcRenderer.send` / `on` over the channel table; `on*` return an unsubscribe.
- [ ] **Step 7: Run** `npx vitest run apps/desktop && npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 8: Commit** `feat(desktop): launcher shell and window hand-off`.

---

### Task 7: The game side: bridge, the "entered" signal, launcher-mode boot

**Files:**
- Create: `packages/ui/src/entered.ts`, `packages/ui/src/launcherBoot.ts`
- Test: `packages/ui/src/entered.test.ts`, `packages/ui/src/launcherBoot.test.ts` (`@vitest-environment jsdom`)
- Modify: `packages/ui/src/desktop.ts`, `packages/ui/src/Boot.tsx:63-81,88,107,122-127,160-165`

**Interfaces:**
- Consumes: the `preload.cjs` methods from Task 6.
- Produces, in `desktop.ts`: `behindLauncher(): boolean` (true only when the bridge has `launcher === true`); `reportLoadProgress(done: number, total: number): void`; `reportLoaded(resumable: boolean): void`; `reportLauncherNews(entries: LauncherNews[]): void`; `onLauncherEnter(cb: (p: { light: string; recedeMs: number; reducedFadeMs: number }) => void): () => void`; `launcherLightOn(): void`; `onLauncherRecede(cb: () => void): () => void`; `reportEntered(): void`. All are no-ops without the bridge.
- Produces, in `entered.ts`: `isEntered(): boolean` (starts as `!behindLauncher()`); `markEntered(): void` (idempotent); `whenEntered(start: () => void | (() => void)): () => void` (runs `start` now if entered, else once on `markEntered`; the returned function cancels a pending start or runs `start`'s cleanup); `useEntered(): boolean`.
- Produces, in `launcherBoot.ts`: `progressReporter(send: (done: number, total: number) => void, now: () => number, minGapMs?: number): { report(done: number, total: number): void; flush(): void }`; `runLauncherHandOff(splash: HTMLElement, opts: { reducedMotion: boolean }): void`.

- [ ] **Step 1: Write the failing tests.**

```ts
// entered.test.ts
it('is entered from the start without a launcher', () => {});
it('behind a launcher, whenEntered waits for markEntered, then runs once', () => {});
it('cancelling before entering means start never runs', () => {});
it('cancelling after entering runs the cleanup start returned', () => {});
it('markEntered twice runs each start once', () => {});

// launcherBoot.test.ts
it('progressReporter sends at most one message per 16 ms and never relies on requestAnimationFrame', () => {
  /* 100 reports at the same now() -> 1 send; flush() sends the latest; reports after 16 ms send again */
});
it('on enter: the splash becomes the solid light, then lightOn is sent, even if requestAnimationFrame never fires', () => {
  /* splash has class is-light and background p.light; lightOn sent within 100 ms by timer fallback */
});
it('on recede: marks entered, fades the light over recedeMs, removes the splash, reports entered', () => {});
it('holds the light through a slow frame: gaps 16, 80, 16, 16, 16 -> the fade starts after the fifth frame', () => {});
it('starts the fade at 600 ms when frames never steady, or never arrive', () => {});
it('reduced motion uses reducedFadeMs', () => {});
it('recede without a prior enter still lets the player in', () => {});
```

- [ ] **Step 2: Run** both tests. Expected: FAIL.
- [ ] **Step 3: Implement** `desktop.ts` additions, `entered.ts`, `launcherBoot.ts`. On recede, hold the light until the frames are steady before starting the fade: three consecutive `requestAnimationFrame` gaps of 34 ms or less, or 600 ms, whichever comes first (constants `STEADY_FRAMES = 3`, `STEADY_GAP_MS = 34`, `STEADY_CAP_MS = 600` in `launcherBoot.ts`; see "Spike result"). The cap is a timer, so it still fires if no frame ever arrives.
- [ ] **Step 4: Change `Boot.tsx`, behind `behindLauncher()` only.** `paint(done, total)` also feeds `progressReporter` (flush when the gate opens). `updateOk` is true at once and `watchUpdateCheck` is not started. After `bootWarm()` resolves call `reportLoaded(resumable)` (Task 8 supplies `resumable`; pass `false` until then) and do NOT add `is-out`: call `runLauncherHandOff(splash, ...)` instead. Without the flag every line runs as today.
- [ ] **Step 5: Run** `npx vitest run packages/ui/src/entered.test.ts packages/ui/src/launcherBoot.test.ts packages/ui/src/updatedPanel.test.tsx apps/web/firstPaint.test.ts`. Expected: PASS, the two existing files untouched.
- [ ] **Step 6: Commit** `feat(ui): launcher-mode boot and the entered signal`.

---

### Task 8: Nothing happens in the game until Enter

**Files:**
- Modify: `packages/ui/src/Game.tsx:279,281,300,303`, `packages/ui/src/Title.tsx:196`, `packages/ui/src/UpdatedPanel.tsx:27`, `packages/ui/src/partyHome/PartyHome.tsx:262`, `packages/ui/src/sfx.ts`, `packages/ui/src/versus/versusStore.ts` (near `resumeVersusMatch`, line 2227), `packages/ui/src/Boot.tsx` (pass `resumable`)
- Test: `packages/ui/src/enteredGate.test.ts`

**Interfaces:**
- Consumes: `whenEntered`, `isEntered`, `useEntered`, `reportLoaded`.
- Produces: `hasResumableVersusMatch(): boolean` in `versusStore.ts`: true when the same stored record `resumeVersusMatch` would act on is present; reads local state only, no network, no side effects.

- [ ] **Step 1: Find every on-mount side effect on the title path.** Start from this list, then read `Game.tsx`, `Title.tsx`, `PartyHome.tsx` and what they mount (`FriendsDock`, `InviteNotice`, `DmToast`, `VersusTitle`, `PlayerStrip`) for others. Hold anything another player could notice, anything that makes a sound, and anything that writes a "seen" mark; leave art loading, warm-ups, logging transports and read-only prefetches alone.

| Where | Effect | Treatment |
|---|---|---|
| `Game.tsx:279` | `installFriendInvites()` + `startFriendsPresence()` | `useEffect(() => whenEntered(() => { installFriendInvites(); return startFriendsPresence(); }), [])` |
| `Game.tsx:281` | `startDirectMessages()` (opens the hub socket, publishes online) | same pattern |
| `Game.tsx:300` | `installLivePublisher()` | same pattern |
| `Game.tsx:303` | `installGameSession()` | same pattern, unless reading it shows it is local-only |
| `Title.tsx:196` | `resumeVersusMatch(partyHomeFlag)` | inside `whenEntered` |
| `PartyHome.tsx:262` | `openVersus('versus')` for a remembered Rivals mode | add `entered` from `useEntered()` to the condition and the deps |
| `UpdatedPanel.tsx:27` | `writeUpdateSeen(currentBuild())` | inside `whenEntered` |
| `sfx.ts` | every sound | the one function all `sfx.*` plays go through returns early while `!isEntered()` |

- [ ] **Step 2: Write the failing tests** in `enteredGate.test.ts`:

```ts
it('no sound plays before entering, and sounds play after', () => { /* behind a launcher: sfx.clickThock() starts no source; markEntered(); it does */ });
it('hasResumableVersusMatch is false with no stored match and true with one, and does not resume it', () => {});
// source tripwires, in the style of updatedPanel.test.tsx: each site must stay behind the signal
it.each([
  ['Game.tsx', /whenEntered\(\(\) => \{[\s\S]{0,80}startFriendsPresence\(\)/],
  ['Game.tsx', /whenEntered\([\s\S]{0,40}startDirectMessages\(\)/],
  ['Game.tsx', /whenEntered\([\s\S]{0,40}installLivePublisher\(\)/],
  ['Title.tsx', /whenEntered\([\s\S]{0,80}resumeVersusMatch\(/],
  ['UpdatedPanel.tsx', /whenEntered\([\s\S]{0,80}writeUpdateSeen\(/],
])('%s holds its side effect until Enter', (file, re) => { /* read source, expect match */ });
it('music is NOT held', () => { /* musicBoot.ts does not import entered */ });
```

- [ ] **Step 3: Run** the test. Expected: FAIL.
- [ ] **Step 4: Apply the treatments;** add `hasResumableVersusMatch`; in `Boot.tsx` pass `versusEnabled() && hasResumableVersusMatch()` to `reportLoaded`.
- [ ] **Step 5: Run** `npm test -- packages/ui`. Expected: PASS, including the existing friends, Versus and sfx suites (in a test run there is no launcher, so the signal is true from the start).
- [ ] **Step 6: Commit** `feat(ui): hold presence, Versus resume and sounds until the player enters`.

---

### Task 9: The launch: charge, ripple, light

**Files:**
- Create: `apps/desktop/launcher/launch.js`
- Test: `apps/desktop/launcher/launch.test.ts` (`@vitest-environment jsdom`)
- Modify: `apps/desktop/launcher/launcher.js`, `launcher.css`, `launcher.html`, `scripts/bundle-shell.mjs` and `apps/desktop/launcherPackaging.test.ts` (add `launch.js` to the copied page files and to the test)

**Interfaces:**
- Consumes: `LauncherState.timing`, `LauncherState.replay`, `window.ascentLauncher.enter()`, `lightFull()`, `onAbortLaunch`.
- Produces: `playLaunch(els: { button: HTMLElement; light: HTMLElement }, timing, opts: { reducedMotion: boolean; animate(el, keyframes, options): { finished: Promise<void> } }): Promise<void>` (resolves at full light); `clearLaunch(els): void` (fades the light away and re-enables the button).

- [ ] **Step 1: Write the failing tests** with a fake `animate` that records calls and resolves on demand:

```ts
it('clicking a lit Enter sends enter() at once and disables the button', () => {});
it('charge then ripple: two animations in order, chargeMs then rippleMs, on transform and opacity only', () => {
  /* every keyframe object has only the keys transform, opacity, offset, easing */
});
it('the ripple starts at the button centre and its final scale covers the farthest window corner', () => {});
it('lightFull() is sent when the ripple finishes, once', () => {});
it('reduced motion: one opacity animation of reducedFadeMs, no charge, no ripple', () => {});
it('a second click, or holding Enter, during the launch does nothing', () => {});
it('abort-launch clears the light and the button works again', () => {});
it('Replay (state.replay) plays the launch and clears it without sending enter()', () => {});
it('the Replay control is absent when state.replay is false', () => {});
```

- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement.** The light is one fixed, circular element in `timing.light` (gold-white, a soft gold rim), animated with the Web Animations API on `transform: scale` and `opacity`, so it keeps moving while the main thread is busy. The charge tightens and brightens the button's existing glow layer (its `transform` and `opacity`), in the manner of `packages/ui/src/hero-select/launchCharge.ts`; read that file for feel, import nothing from it. Easing is the builder's call; durations come only from `timing`.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `feat(desktop): Enter Ascent charge and ripple`.

---

### Task 10: News tiles from the patch notes

**Files:**
- Create: `packages/ui/src/launcherNews.ts`
- Create: `packages/ui/src/patch-notes/<ship-date>-desktop-launcher.ts`
- Test: `packages/ui/src/launcherNews.test.ts`
- Modify: `packages/ui/src/patchNoteFile.ts` (optional field), `packages/ui/src/patchNotes.ts:12610` (export the sorted file list), `packages/ui/src/patch-notes/README.md`, `packages/ui/src/Boot.tsx` (send the news)

**Interfaces:**
- Produces: `PatchNoteFile.launcher?: { picture?: string }` (a path inside the game's shipped files, for example `art/board/autumn-fire.webp`); `PATCH_NOTE_FILES: PatchNoteFile[]` (the glob's entries in filename order); `pickLauncherNews(files: PatchNoteFile[], max?: number): LauncherNews[]`; `launcherNews(): LauncherNews[]`.

- [ ] **Step 1: Write the failing tests.**

```ts
it('marked notes come first, newest first', () => {});
it('fills the rest with the first note (file order) of each most recent date not already shown', () => {
  /* files: 12-07 a, 12-07 b(marked), 12-06 c, 12-06 d, 12-05 e -> [b, c, e] */
});
it('a date already represented by a marked note is skipped when filling', () => {});
it('returns at most 3, and fewer when there are fewer dates', () => {});
it('tag is "Patch notes"; picture is the mark\'s picture or null', () => {});
it('more than three marked notes: the three newest', () => {});
it('mergePatchNotes still drops the launcher field from PATCH_NOTES', () => {});
it('the real notes produce 1 to 3 entries, each with a YYYY-MM-DD date', () => {});
```

- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement.** `mergePatchNotes` is not changed. In `Boot.tsx`, behind `behindLauncher()`, call `reportLauncherNews(launcherNews())` once as soon as the component first runs (before the art gate).
- [ ] **Step 4: Write the launcher's own patch note,** marked for the launcher: `category: 'Systems'`, `launcher: {}`, text: "Ascent now opens in a launcher. It shows loading and updates, and you press Enter Ascent when you are ready." Add one line to the README describing the optional `launcher` field.
- [ ] **Step 5: Run** `npx vitest run packages/ui/src/launcherNews.test.ts packages/ui/src/patchNotes.test.ts packages/ui/src/noEmDashPlayerText.test.ts packages/ui/src/retiredTerms.test.ts`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(ui): launcher news from the patch notes`.

---

### Task 11: Prove it end to end, then rules, docs and the PR

**Files:**
- Modify: `.github/workflows/desktop-release.yml` (new step after "Smoke-test the unpacked app"), `scripts/release-desktop.mjs:100-125` (run the launcher smoke after the plain one)
- Modify: `packages/rules/src/registry/approved/foundation.ts`
- Create: `docs/devlog/<ship-date>-desktop-launcher.md`
- Modify: `docs/desktop-update-testing.md` (steps 5, 7, 8), `docs/superpowers/specs/2026-11-04-desktop-auto-update-design.md` (pointer at step 3, line 54)

- [ ] **Step 1: Add the launcher smoke to CI and the local release script.** Same shape as the existing step: `ASCENT_SMOKE=launcher ASCENT_NO_UPDATE=1 ASCENT_SMOKE_OUT="$PWD/smoke-launcher.json" apps/desktop/release-ci/win-unpacked/ASCENT.exe`, `ASCENT_SMOKE_OFFLINE=1` on pull requests; pass when `ok === true` and `launcher.shown && launcher.ready && launcher.entered`.
- [ ] **Step 2: Run it for real.** Build the unpacked app as the workflow does and run both smokes locally. Expected: both reports `ok: true`. Then launch the exe by hand once with `ASCENT_LAUNCHER_REPLAY=1` and capture the hand-off as real frames (headless capture cannot see two native windows; use a screen recording or the computer-use screenshot tool at about 10 frames per second across the Enter click). Check: no frame shows a half-drawn menu, no dark frame between launcher and game, music does not restart. Send the owner three stills (launcher ready, full light, main menu).
- [ ] **Step 3: Run the update path** following `docs/desktop-update-testing.md` with a test feed (`ASCENT_UPDATE_URL`): download row fills, Install Update lights gold, Enter stays dim, the install runs, the relaunch shows "V... complete". Then the offline case: unplugged, the launcher still lets the player in.
- [ ] **Step 4: Rewrite the runbook steps** that describe the old full-window installing screen and the "10 s after launch" check, and add the pointer in the auto-update design doc: "The install-at-launch screen described here was replaced by the launcher; see `2026-12-07-desktop-launcher-design.md`."
- [ ] **Step 5: Rules.** Grep `registry/approved/` for `R-LAUNCHER-` first. Append to `foundation.ts`, each with `domain: 'foundation'`, `status: 'approved'`, `enforcement.kind: 'scenario'`, `lastVerifiedAt` today:

| Id | Statement (the rule, in plain words) | `owner-chat` quote (ref `Owner (Mike), 2026-12-07`) | Enforcement refs |
|---|---|---|---|
| `R-LAUNCHER-01` | The desktop app opens in a windowed launcher, and the game is entered only when the player presses Enter Ascent. | "is it possible to start the load screen as a windowed launcher instead? that loads and you press Enter Ascent once ready?" | `apps/desktop/launcher/launcherShell.test.ts`, `apps/desktop/launcher/launcherView.test.ts` |
| `R-LAUNCHER-02` | The launcher can never trap the player: a check that does not answer, a download that stops moving, an install that fails and a game that does not load each end in a way to play or to try again. | "Yes, approved" (to the design, whose anti-goals say this) | `apps/desktop/launcher/launcherView.test.ts`, `apps/desktop/updater.test.ts` |
| `R-LAUNCHER-03` | Until the player presses Enter Ascent the game is invisible to others and silent apart from the menu theme: not shown online, no invites or chat, no Versus resume, no sounds. | "Yes, approved" (call 7 of the design) | `packages/ui/src/enteredGate.test.ts`, `packages/ui/src/entered.test.ts` |
| `R-LAUNCHER-04` | A Versus match waiting to be resumed lets the player enter before installing a downloaded update. | "Yes, approved" (call 8 of the design) | `apps/desktop/launcher/launcherView.test.ts` |

Amend, keeping all existing evidence and adding the 2026-12-07 quote plus a `code` entry naming this PR: `R-UPDATE-HOLD-LOADING-01` (on the desktop a downloaded update is installed before entering; there is no "Not now" in the launcher; the limits are unchanged; "Not now" survives only on the plain splash) with refs `apps/desktop/launcher/launcherView.test.ts` and `packages/ui/src/updatedPanel.test.tsx`; `R-UPDATE-CHECK-LOADING-01` (the desktop shows the check and the install in the launcher; the install starts from the launcher's Install Update button, and the notice under START relaunches straight into it) with refs `apps/desktop/updater.test.ts`, `apps/desktop/launcher/launcherShell.test.ts`, `packages/ui/src/updatedPanel.test.tsx`. Update both `currentBehaviour` fields honestly, including that the launcher's own install bar is on screen for about a second until the install helper (project 2) exists.
- [ ] **Step 6: Devlog entry:** what shipped, the two-window decision and why, the spike result, the "entered" signal and the list of what it holds, what is left for projects 2 and 3.
- [ ] **Step 7: Full gates.** `npx vitest run packages/rules && npm run docbot:report -- --check && npm run typecheck && npm run lint && npm test && npm run build:web`. Expected: all green. Read `git diff --stat origin/main` and confirm nothing outside this plan's files changed.
- [ ] **Step 8: Commit, push, open PR B** (body lists the nine owner calls from the spec and the spike result), arm `gh pr merge --auto --squash`, and tell the owner it does not reach players until he says "Ship Ascent".
