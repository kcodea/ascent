# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences share one screen, and the design must serve both without a mode switch:

- **A small known circle** (the two developers and friends) playing their fiftieth-plus run. They know
  the shop loop cold, want density and speed, and are the ones who notice a frame drop or a mis-timed
  combat beat.
- **Cold itch.io traffic** — a visitor who clicked "play in browser" with zero context, no tutorial
  expectation, and no auto-battler literacy guaranteed. They must be able to reach a first combat
  without reading anything outside the game.

The situation is a desktop browser session (or the packaged Windows desktop app), mouse in hand, one
run at a time, alternating a shop phase they drive with a combat they watch.

## Product Purpose

ASCENT is an asynchronous auto-battler. The player recruits minions in a Battlegrounds-style shop, arranges a 7-slot
board, and fights the other seats of an **eight-seat elimination lobby**, one auto-resolved combat per round. The other
seats are recorded player runs, hybrids or bots, so a game never needs two players online at once. The last seat
standing wins, and **final placement** drives the ladder Rating. Real-time Versus modes sit beside it.

The rules live in [`docs/GAME-RULES.md`](docs/GAME-RULES.md) and are not repeated here, so this page cannot go stale on
them. The 17-round course and its Line / Oath target are retired.

## Operating Context

- **Round loop:** shop phase (recruit, sell, reroll, upgrade the Shop, cast spells, arrange board and hand), then an
  auto-resolved combat the player watches as a replayed event log.
- **Distribution:** the packaged Windows desktop app (through the launcher), a browser build, and the phone app.

## Capabilities and Constraints

- **Combat is a pure function.** `simulate(playerSide, enemySide, rng, cards)` returns an event log; the
  UI animates that log on its own clock and never computes an outcome.
- **One seeded RNG** (mulberry32) threaded via `fork()`; `Math.random` is banned in `core`/`content`/`sim`
  and ESLint-enforced. This buys exact replays, shareable seeds, and cheap balance simulation.
- **Cards are data + effect subscriptions**, never bespoke classes, and live in pinned **sets** a run
  reads via `poolOf(state)` for its whole life.
- **Numbers** (economy, tiers, Health, Armor, runes, tribes): see `docs/GAME-RULES.md` and `docs/CONTENT.md`.
- **One scaled stage.** The game lays out at 1920x1080 and scales to fit; touch is a separate, opt-in layer
  (`CLAUDE.md` → UI conventions).

## Brand Commitments

- **Name:** ASCENT.
- **Displayed vocabulary is binding.** Player-facing words are the themed ones, never the internal or classic terms
  (Battlecry → **Shout**, Deathrattle → **Echo**, Divine Shield → **Ward**, Golden → **Gilded**, and so on). The rename
  table is in `docs/GAME-RULES.md` and `packages/ui/src/terms.ts`. "Oath" and "climb" are retired (R-TERM-01).
- **Card text always prints the current computed value.** Whenever a card's magnitude depends on live run
  or combat state, the printed text folds in the actual number it will produce right now, plus the
  countdown to the next step where one exists — wired into both `liveCardText` (shop/board/hand/Discover/
  end screen) and `Unit.tsx` (combat). A stale or base-only printed number is a defect, not a polish item.
- **Snappy at all times.** A frame drop, shop hitch, or drag stutter is treated as a defect. Looping
  animation is compositor-only (`transform`/`opacity`); performance is measured before shipping. The full
  playbook is `docs/performance.md`.

## Evidence on Hand

- **Real art:** `packages/ui/src/art/` — heroes, minions, powers, quests, runes, spells; board and home
  backgrounds, frames, cursors, and FX assets in `apps/web/public/`.
- **Real audio:** `packages/ui/src/audio/` — a per-card/hero SFX library with a generated manifest.
- **Real opponent data:** a shared Supabase board pool plus committed local/synthetic boards
  (`packages/sim/src/opponentPool.data.ts`, generated — never hand-edited).
- **Canonical documentation:** `docs/GAME-RULES.md` (rules, code-cited), `docs/CONTENT.md` (content
  counts), `docs/devlog/`, `docs/roadmap.md`, `CLAUDE.md` (engineering contract).
- **Absent — do not fabricate:** there are no testimonials, no press coverage, no player-count or
  review numbers, no pricing, and no launch or availability claims beyond the itch.io browser build and
  the Windows desktop package.

## Product Principles

1. **The simulation is the truth; the UI is a performance of it.** Presentation never computes an
   outcome, and a presentation change may never alter a result.
2. **Feel is a feature with defect status.** Responsiveness during shop, drag, and combat replay
   outranks visual ambition; anything that costs frames must be measured before it ships.
3. **Say the current number.** The interface tells the player exactly what a card will do right now, in
   the game's own vocabulary — never a base rate, never an internal term.
4. **Legible to a first-timer, fast for a veteran.** Clarity is built into the default layout rather than
   bolted on as a tutorial, so density never becomes a wall for cold traffic.
5. **A run is a record.** Seeds, served boards, and results are pinned and replayable; the interface
   should reinforce that a run is a specific, revisitable thing.

## Accessibility & Inclusion

- **Color is never the only signal.** Anything color-coded — tribe, rarity, buff and debuff, Ward and
  Rise — must also carry shape, icon, text, or position. This is the binding commitment.
- No formal standard (WCAG level, reduced-motion policy, or minimum type size) has been decided. Future
  work should not claim compliance with one.
