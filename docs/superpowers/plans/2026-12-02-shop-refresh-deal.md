# Shop Refresh Deal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When the player presses Refresh in the shop, the old offers fade out fast while the new offers fade in and drop onto their slots one by one, right to left, each with a subtle landing tick.

**Architecture:** A small `shopDeal` module owns the pure parts (order, delays, tick scheduling, outgoing copies) plus a DEV-tunable config. `Recruit.onRefresh` snapshots the outgoing cards, dispatches the roll, reads the new shop uids from the store, and sets a `deal` state that the shop row passes to each `Card` as `dealIndex`. CSS keyframes do the motion (transform/opacity only). Any interrupt (a new Refresh, a press on a shop card) calls `finishDeal()`.

**Tech Stack:** React 18, Zustand store (`useGame`), plain CSS keyframes, Web Audio via `sfx.ts`, Vitest (+ jsdom docblock for DOM tests).

**Spec:** `docs/superpowers/specs/2026-12-02-shop-refresh-deal-design.md`

## Global Constraints

- Fires ONLY on a roll made from the shop's Refresh (`Recruit.onRefresh`). Never on the Start-of-Turn shop, Shop Madness refills, single-offer swaps, Discover, or versus-bot rolls.
- Order: rightmost slot lands first (delay index 0 = last slot).
- Motion is `transform: translateY` + `opacity` only: **no scale** (scaling slides the art; see the `cardpop` comment in styles.css), no looping paint animation.
- Frosted-glass plates (`:has(.plate-frosted)`) get an opacity-free twin keyframe, as `cardpop-glass` does.
- Interrupt = instant finish: copies removed, `deal` cleared, pending ticks cancelled, every card at rest and takeable. A config field `interrupt: 'finish' | 'playOut'` exists; only `'finish'` is implemented.
- DEFAULTS: `enabled: true`, `fadeOutMs: 90`, `staggerMs: 45`, `dropMs: 220`, `dropPx: 18`, `overshootPx: 3`, `pitchSemis: 1`, `volJitter: 0.12`, `interrupt: 'finish'`.
- Tick = Mike's "soft thud" clip, already committed at `packages/ui/src/audio/shopdeal.mp3` (sample key `shopdeal`), on a NEW mixer category `shopdeal` (bus `ui`, default gain `0.08`). Base volume lives on the mixing desk. Each thud gets a random whole-semitone shift in [-pitchSemis, +pitchSemis] (playbackRate = 2^(semis/12)) and a gain multiplier in [1 - volJitter, 1 + volJitter].
- Config is localStorage-persisted in DEV only; prod renders DEFAULTS; styles.css `var(--sd-*, …)` fallbacks mirror DEFAULTS.
- Coordinates: outgoing copies are placed with `offsetLeft/offsetTop/offsetWidth/offsetHeight` against their `offsetParent` (layout space), so no stage conversion is needed and nothing is appended to `document.body`.
- No `title=` attributes; no bare `cursor:` keywords (copies are `pointer-events: none`).
- Patch Notes entry (`Systems`) in the same PR.

## Review Focus

1. **Spam-Refresh (3 presses in 200ms):** each press finishes the previous deal; no stacked copies, no orphan ticks, final row shows only the newest offers at rest. → Task 1 test `finishDeal removes copies and cancels ticks`, Task 3 test `second refresh finishes the first deal`.
2. **Buying mid-deal (pointerdown on a still-dropping card):** the deal finishes before the drag starts, so the drag ghost measures a card at rest. → Task 3 test `pressing a shop card finishes the deal`.
3. **Refresh with a partial shop / a held spell slot:** the order counts only minion offers in `displayShop`; the spell slot never gets a `dealIndex`. → Task 1 test `dealOrder ignores missing uids`, Task 3 asserts the spell card has no `deal` class.
4. **Reorder after the deal:** the `deal` class is gone once the deal ends, so a later DOM move can't re-trigger the drop (the `popin` re-fire lesson in Card.tsx). → Task 3 test `deal clears after total duration`.
5. **Rapid / backgrounded tab:** ticks scheduled by `setTimeout` still cancel on finish; `playSample` already skips when hidden. → covered by Task 1 cancel test.

---

### Task 1: `shopDeal` core + config

**Files:**
- Create: `packages/ui/src/shopDealConfig.ts`
- Create: `packages/ui/src/shopDeal.ts`
- Test: `packages/ui/src/shopDeal.test.ts` (`// @vitest-environment jsdom`)

**Interfaces:**
- Produces (`shopDealConfig.ts`, mirroring `refreshConfig.ts` dial-for-dial): `interface ShopDealConfig { enabled: boolean; fadeOutMs: number; staggerMs: number; dropMs: number; dropPx: number; overshootPx: number; pitchSemis: number; volJitter: number; interrupt: 'finish' | 'playOut' }`, `SD_DEFAULTS`, `SD_RANGES` (numeric keys), `SD_DESC`, `getShopDealConfig()`, `setShopDealValue(key, value)`, `resetShopDealConfig()`, `applyShopDealVars()` writing `--sd-fade-ms`, `--sd-drop-ms`, `--sd-drop-px`, `--sd-over-px`. localStorage key `ascent.shopdeal`.
- Produces (`shopDeal.ts`):
  - `dealOrder(uids: readonly string[]): Map<string, number>`: uid → delay index, rightmost = 0.
  - `dealTotalMs(n: number, cfg: ShopDealConfig): number` = `(n - 1) * staggerMs + dropMs` (0 when n = 0).
  - `scheduleDealTicks(n: number, cfg: ShopDealConfig, play: (i: number) => void): () => void`: fires `play(i)` at `i * staggerMs + dropMs * 0.6` (the landing frame of the keyframe); returns cancel.
  - `snapshotOutgoing(row: HTMLElement, fadeOutMs: number): () => void`: clones each `.card[data-uid]` child (not `.dragsrc` placeholders), strips `data-uid` and ids from the clones, positions them absolutely at the source's offset box inside the source's `offsetParent`, adds class `shopdeal-ghost`, and auto-removes after `fadeOutMs`. Returns a remover.
  - `startDeal(args: { row: HTMLElement | null; newUids: readonly string[]; cfg?: ShopDealConfig; tick: (i: number) => void }): ShopDealHandle | null` (null when `!cfg.enabled`) where `interface ShopDealHandle { order: Map<string, number>; totalMs: number; finish(): void }`. `finish()` is idempotent: runs the remover + cancel.

- [ ] **Step 1: Write failing tests** in `shopDeal.test.ts`:
  - `dealOrder(['a','b','c'])` → `{c:0, b:1, a:2}`; `dealOrder([])` size 0.
  - `dealTotalMs(7, SD_DEFAULTS) === 6*45 + 220`; `dealTotalMs(0, SD_DEFAULTS) === 0`.
  - With `vi.useFakeTimers()`: `scheduleDealTicks(3, SD_DEFAULTS, spy)` → after `advanceTimersByTime(dealTotalMs(3))` spy called with 0, 1, 2 in order; calling the returned cancel at t=0 → spy never called.
  - `snapshotOutgoing`: a row with two `.card[data-uid]` and one `.card.dragsrc` → two `.shopdeal-ghost` nodes appended to the offsetParent, none with `data-uid`; after `fadeOutMs` they are gone; calling the remover early removes them at once.
  - `finishDeal removes copies and cancels ticks`: `startDeal(...)` then `handle.finish()` twice → no ghosts, tick spy never called, no throw.
  - `startDeal` returns null when `enabled: false`.
  - `dealOrder ignores missing uids`: duplicates/empty strings are skipped.
- [ ] **Step 2: Run** `npx vitest run packages/ui/src/shopDeal.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** both files to the interfaces above. jsdom has no layout, so the test stubs `offsetLeft` etc. via `Object.defineProperty`; the implementation must read only those properties.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): shopDeal core: right-to-left order, tick scheduler, outgoing copies`.

### Task 2: CSS, Card prop, and the tick sound

**Files:**
- Modify: `packages/ui/src/Card.tsx` (props + className, near the `popin` decision ~L788 and className ~L1068)
- Modify: `packages/ui/src/styles.css` (next to `.card.popin` ~L2075, and the glass twin near ~L5747)
- Modify: `packages/ui/src/sfx.ts` (new `shopDealTick(i)` next to `play` ~L1911; add `shopdeal` to `SFX_PREVIEW`)
- Modify: `packages/ui/src/audio/config.ts` (`shopdeal: 0.08` in the gains map ~L23, `shopdeal: 'ui'` in the bus map ~L117)
- Test: `packages/ui/src/shopDealCard.test.tsx` (`// @vitest-environment jsdom`)

**Interfaces:**
- Consumes: `applyShopDealVars` (Task 1), called once at module load of `shopDealConfig.ts`.
- Produces: `Card` prop `dealIndex?: number`. When a number: class `deal`, inline style `--deal-i: <n>`, and the mount `popin` is suppressed (treat as `suppressPop`). When it becomes `undefined`, the `deal` class drops (NOT frozen at mount, so instant finish works).
- Produces: `shopDealVariation(cfg: ShopDealConfig, rand: () => number = Math.random): { rate: number; gain: number }` in `shopDeal.ts` (semis = integer in [-pitchSemis, pitchSemis], rate = 2^(semis/12); gain = 1 + (rand()*2-1)*volJitter). And `sfx.shopDealTick(): void`: `playSample('shopdeal', 'shopdeal', 0, ({ src, gain }) => { src.playbackRate.value = v.rate; gain.gain.value *= v.gain })`. First confirm in sfx.ts that the `onNodes` gain is the per-play node and is set before start, so the multiply sticks. No synth fallback (silence until decode). Ticks call `sfx.shopDealTick()` (the `tick` callback ignores `i`).

- [ ] **Step 1: Write failing test**: render `<Card dealIndex={2} …/>` (copy the minimal props from an existing Card test) → root has class `deal`, no `popin`, and style `--deal-i` = `2`; rerender with `dealIndex={undefined}` → no `deal` class. Also assert `DEFAULT_AUDIO_CONFIG.categories.shopdeal` is `{ bus: 'ui', gain: 0.08 }`, and in `shopDeal.test.ts`: `shopDealVariation` with rand=()=>0 gives rate 2^(-1/12), gain 0.88; with rand=()=>0.5 gives rate 1, gain 1; with pitchSemis 0 and volJitter 0 always rate 1, gain 1.
- [ ] **Step 2: Run** `npx vitest run packages/ui/src/shopDealCard.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** CSS:

```css
.card.deal { animation: sddrop var(--sd-drop-ms, 220ms) cubic-bezier(.3,.7,.4,1) calc(var(--deal-i, 0) * var(--sd-stagger-ms, 45ms)) backwards; }
@keyframes sddrop {
  0%   { opacity: 0; transform: translateY(calc(-1 * var(--sd-drop-px, 18px))); }
  60%  { opacity: 1; transform: translateY(var(--sd-over-px, 3px)); }
  100% { opacity: 1; transform: none; }
}
.card.deal:has(.plate-frosted) { animation-name: sddrop-glass; } /* same keyframes, no opacity */
.shopdeal-ghost { position: absolute; margin: 0; pointer-events: none; animation: sdfade var(--sd-fade-ms, 90ms) linear forwards; }
@keyframes sdfade { to { opacity: 0; } }
```
  Add `--sd-stagger-ms` to `applyShopDealVars` (Task 1 file) with its fallback here. The `.row.hand` variant is not needed (shop only).
- [ ] **Step 4: Run** the test, then `npx vitest run packages/ui/src/audio`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): Card dealIndex + sddrop keyframes + shopdeal tick category`.

### Task 3: Wire into Recruit + DEV tuner + patch note

**Files:**
- Modify: `packages/ui/src/Recruit.tsx`: `onRefresh` (~L9358), the shop row map (~L10222), `onCardPointerDown` (the shop source branch)
- Create: `packages/ui/src/ShopDealTuner.tsx` (clone of `RefreshTuner.tsx`'s structure, sliders from `SD_RANGES`, a `enabled` toggle, and a **"Deal" test button** that runs the deal on the current shop without rolling)
- Modify: `packages/ui/src/DevMenu.tsx` (~L295: `{ key: 'shopdeal', icon: '🂠', label: 'Shop Deal', C: ShopDealTuner, hint: 'Refresh deal animation' }`)
- Modify: `packages/ui/src/patchNotes.ts` (top block for 2026-12-02, `Systems`: "Refreshing the shop now deals the new offers onto the board one by one, right to left.")
- Test: `packages/ui/src/shopDealRecruit.test.tsx` (`// @vitest-environment jsdom`; model the store setup on `heroReroll.test.tsx` / an existing Recruit test)

**Interfaces:**
- Consumes: `startDeal`, `ShopDealHandle`, `getShopDealConfig` (Task 1); `Card.dealIndex`, `sfx.shopDealTick` (Task 2).
- Recruit internals: `const [deal, setDeal] = useState<{ seq: number; order: Map<string, number> } | null>(null)`, `dealRef = useRef<ShopDealHandle | null>(null)`, `shopRowRef` on the shop row element (reuse an existing ref if the row already has one), and `finishDeal(): void` which calls `dealRef.current?.finish()`, nulls it, and `setDeal(null)`.

- [ ] **Step 1: Write failing tests**:
  - `refresh deals right to left`: render Recruit in the shop with 3 offers, click Refresh → the 3 NEW offer cards have class `deal` with `--deal-i` 2,1,0 left to right; the spell card has no `deal`.
  - `deal clears after total duration`: fake timers; advance `dealTotalMs(3)` → no `.deal`, no `.shopdeal-ghost`.
  - `second refresh finishes the first deal`: click Refresh twice → only the newest uids carry `deal`, at most one set of ghosts present.
  - `pressing a shop card finishes the deal`: refresh, then pointerdown on an offer → no `.deal` anywhere.
  - `start of turn shop does not deal`: dispatch the turn change that rolls a fresh shop → no `.deal`.
- [ ] **Step 2: Run** `npx vitest run packages/ui/src/shopDealRecruit.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** `onRefresh`, in this order: (1) `finishDeal()`; (2) read `row = shopRowRef.current`; (3) `dispatch({ type: 'roll' })`; (4) read `useGame.getState().run.shop` uids (dispatch is synchronous Zustand; if the roll was refused, uids are unchanged → do nothing); (5) `startDeal({ row, newUids, tick: sfx.shopDealTick })`. `startDeal` must snapshot the row BEFORE React commits, so it runs synchronously inside the handler (the DOM still shows the old cards) — keep steps 3-5 in the same tick. (6) `setDeal({ seq, order })` and a timeout of `totalMs` that clears it via `finishDeal`. Pass `dealIndex={deal?.order.get(o.uid)}` on the shop `Card`. Call `finishDeal()` at the top of the shop branch of `onCardPointerDown`, and in the unmount cleanup.
- [ ] **Step 4: Run** the test, then the whole gate: `npm run typecheck && npm run lint && npm test && npm run build:web`. Expected: all green.
- [ ] **Step 5: Commit** `feat(ui): deal the shop right to left on Refresh (+ Shop Deal tuner, patch note)`.

### Task 4: Ship

- [ ] `git diff --stat origin/main` and read the diff.
- [ ] Push `feat/shop-refresh-deal`, `gh pr create` (body ends with the Claude Code line), arm `gh pr merge --auto --squash` only if Mike says merge.
- [ ] Tell Mike the worktree path + how to open the 🂠 Shop Deal tuner to feel it.

No oracle rule is added: this is a new feature, not a bug fix. No devlog entry unless Mike tunes and bakes values worth recording.
