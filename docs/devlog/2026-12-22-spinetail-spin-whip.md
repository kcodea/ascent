# 2026-12-22: Spinetail's Spin Whip

Spinetail (`s6_b_spinetail`, Season 1) plays his approved effect now: he spins twice, bone needles fly from his tail into each of your minions, and their spines burst into the +1/+1. Rule R-SPINETAIL-WHIP-01. Developers only, with the rest of Season 1.

## What to know

- **Where it lives:** `packages/ui/src/spinWhip/`. `whipTiming.ts` is the clock and has no drawing in it; `whipDraw.ts` and `whipNeedle.ts` are the picture; `whipFx.ts` plays it (`playWhip`, pooled, built at boot by `warmWhips`); `whipMix.ts` is the six sound cues; `whipOwed.ts` holds the numbers back; `whipShop.ts` is the Shop, End and Start of Turn.
- **One whip per fire.** `playWhip` answers when each minion's first needle lands and when its spines burst. The caller moves the numbers on those two moments: Health down at the needle, +1/+1 at the burst.
- **The numbers are a ledger** (`whipOwed.ts`). The game commits a hit or a gain at once. The whip keeps one running amount withheld per minion (an `effect` hold in `fx/statHold`) and changes it at each step. The Shop and the fight both use it. It is cleared on rapid Shop input and when a fight is skipped.
- **In the Shop** every path goes through `replayBuffFxEvents` (`Recruit.tsx`). His records are taken out of the shared buff wave and played by `playShopWhips`: one fire per wave of hits. No record names what he gave himself, so his own share is read off his card.
- **In a fight** the log has a `shout` moment (when another card calls it), a hits moment and two gain moments (Health, then Attack). `tagWhipBeats` marks them. The whip starts on the `shout` moment so the hits show just before he is hit himself; a fire with no call before it (Gilded: the second) starts on its hits moment. `whipHoldMs` shortens the waits between his own moments and never lengthens one, so a fight is no longer than before.
- **What he no longer plays:** the Beasts' shared buff effect (`lookOf` answers null for him), the generic self-buff burst on his own gain (`choreo/score.ts`), and the stock hit burst and damage star for a needle's hit.
- **Sound levels:** the concept's levels, times 1.2, the same step Dawnclaw's took when it moved into the game. Not yet judged by ear in the game.

## Traps met

- **A test row of Season 1 Beasts looked like a broken effect.** They buff the board when a Beast is played, so six shared Beast effects played over the whip. Film with plain minions (`b2_silverback`, `b2_sunmane`, `b2_kong`).
- **A card can not be copied while it turns.** The light on a card needs a copy of its outline (`paintCard`), and `levelBox` only undoes a small lean. A Gilded second whip starts while he still turns from the first, which threw inside the frame loop and stopped the effect. The second whip now reuses the outline the first one copied, and nothing is copied past a lean of 0.3 rad.
- **Two gain moments, one burst.** The stock hold of the Attack moment let go of the Health the moment before was still holding, and of a Health drop still waiting for its needle. The ledger replaced the stock hold for these moments.
- **The counter is not the picture.** A hold only delays a number; the stock damage star and the self-buff burst are separate and had to be left out by hand.

## Not done

- At End or Start of Turn his own +1/+1 shows as the beat commits (the beat gives no gain for him to hold). Only the archived Moira fires a Shout there today.
- A minion that buffs itself when hurt, in a fight, shows its Health drop together with that buff and not at its needle.
- Not seen on screen: the enemy side, a minion killed by a needle, 4x. Not heard: the sounds.

## Filming again

`VITE_PERF_BENCH=1 npm run build:web`, then `node .perf-gauntlet/whip.mjs shop|eot|fight --n 5 --at 2 [--gold] [--speed 2]` (an untracked helper in the worktree; it uses `scripts/kwfx/lib.mjs` and `window.__whipsLive`). For a fight put `b2_dawnclaw` first in `--row`; for End of Turn, `b2_moira`.
