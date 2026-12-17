# Replays at 0.25x, and fights follow the replay speed (R-REPLAY-SPEED-01)

Owner ask: a 0.25x replay speed.

- The menu's speeds and the limits live in `packages/ui/src/replay/replayRate.ts`.
- A replayed fight used to ignore the menu (it ran at the viewer's own combat speed), so 0.25x alone would have slowed
  only the Shop. It now runs at own speed x menu speed, capped at 5x. This also makes 1.5x to 5x apply to fights.
- Below 1x, effect defs and the stock particles slow by the same rate. Updaters that already read the fight's speed
  (hit clatter, quest, ricochet, hand summon) are not slowed again, which is why the rate is applied in `playDef` and
  the particle step, not on the shared clock.
- The stalled-fight and End of Turn safety timeouts stretch with a slowed replay, or a long fight would be cut off.
- Not slowed: the end-of-fight hero attack scenes and the Shop's own short UI animations. They play at normal pace.
