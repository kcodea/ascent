# 2026-12-20: Chronos draws in time (R-CHRONOS-DRAW-01)

Owner, on the private concept page: "For Chronos, I really like the drawing in time", with the "Drawn in" sound ("I do not like
the hum sound at all"), and earlier: the effect "should be owned by the character itself" and Chronos glows and shakes "the entire
time his effect is active".

## What shipped

Before each End of Turn repeat a Chronos adds, he channels it: he rises, glows softly and sways, a soft blue aura opens on the
table, and the repeating minion's second selves fold back into it in four steps. At the last step its own End of Turn plays again,
unchanged. A Gilded Chronos channels through both repeats and lets go once.

- **Signal (display only).** `chronosOfFire` (`@game/core`) says which repeat index is a Chronos's: `r % factor !== 0` inside his
  multiplied fires, the best copy only (Gilded, then left-most). Chrono Staff, Parliament and Rossler fires sit past those and are
  never his; neither is Uron's extra. The Shop stamps `chronos: { uid, tick }` on every beat of his repeat (`applyEndOfTurnBody`
  `chronosMark`, plus Re-Pete's Second Hand in the reducer); a fight stamps `chronos` on the `shout` event of an `eot` repeat.
- **It travels** spec → `SourceTriggerEvent` → `TimelineSourceNode` → `CompiledBeat`. Nothing in the compile reads it.
- `chronosDraw/eotChannels.ts`: groups his marked beats into channels (one per minion's repeats; he rests while anything else plays),
  gives each repeat a lead-in of 450 ms or the gap since the beat before, whichever is shorter, and wraps the timeline player so a
  channel starts its lead-in before the repeat. Nothing is added to the timeline: End of Turn on a board of four End of Turn minions
  and a Gilded Chronos is 6816 ms before and after.
- `drawTiming.ts` (times), `drawPaint.ts` (the picture, pure in `t`), `selfCards.ts` (the second selves, one mesh, up to 24 quads in one
  draw), `timeFuel.ts` (the soft gem ramp), `drawFx.ts` (the pooled play, cleanup, hard stop, warm at boot).
- Fight: `combatDraw.ts` plays the lead-in in the last 450 ms of the wait before the repeat shows, so the fight is no longer.
- Sound, `sfx.chronosDraw` / `CHRONOS_DRAW_MIX`: `fx/ch-draw` (the page's swell, converted to mp3) and turnticks 1–4. The page's levels
  × .358 with each clip evened out as the page did, then × 1.3 after measuring: about -25.4 dB at the loudest 400 ms, beside Drakko
  (-24.4) and Sylus (-24.6) measured the same way (decode, mix at the gains and rates, loudest window RMS).

## Not covered

- Djinn's Cadence and a Shout that replays an End of Turn (`replayEndOfTurn`) run all his repeats inside one beat, so there is no
  moment for him to draw in; they play as before. Giving each repeat its own beat there would make those beats longer.
- The sound was measured offline, not heard.
