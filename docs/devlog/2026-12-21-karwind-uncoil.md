# 2026-12-21: Karwind plays the Dragon tribe buff look, Uncoil (R-TRIBE-BUFF-01)

Mike: "lets add the new dragon tribe effect to karwind and remove his old effect".

## What changed

Karwind was kept off Uncoil (PR #3283) only because he had a buff effect of his own: `bindings.json` bound his `buffWave`
(combat, `fanOut: buffed`) and `minionBuffed` (Shop) to `flame-ring`, with `flame-ring-crit` for a crit. Both rows are gone, so
`tribeGift` / `tribeLookFor` now answer `uncoil` for him like any Dragon, in the Shop, at Start and End of Turn and in a fight. His
`minionPlayed` / `death` voice lines stay.

Removed with it, all presentation:

- **The orange flame flash** (`Card` `karwind="flame"`, `.karwindflame` CSS). `run.karwindFlash` is the sim's Shout-watcher
  flash channel, shared with Bane; `Recruit` now draws only Bane's purple haze from it, and only for a body that hazes, so a
  Karwind proc never costs a Shop render for nothing (R-PERF-APM-03).
- **The dead medallion pulse** (`karwindPulseUids` / `karwindCritPulseUids`): those sets were passed to `WarbandRow` and never
  read, so all they did was re-render the Shop and play `sfx.triggerPulse` per proc. Uncoil has its own sound and giver swell.
- **The Shop crit path**: the red "2x" float over Karwind, `RecruitMoment.crit`, the `critDef` swap in `recruitCues` and the
  `critDef` binding field. Nothing could reach them: the 20% double was dropped from the card on 2026-08-18, so the sim's
  `onBattlecryBuffTribe` always writes `karwindCritUid = undefined`. The sim fields (`karwindFlash`, `karwindFlashSeq`,
  `karwindCritUid`, `doubleChance`) and combat's `procCrit` event are left as they are.

`fx/defs/flame-ring.json` and `flame-ring-crit.json` are now on no card; they were left in place for the owner to decide.

## Worth knowing

- **A gilded Karwind's two Shop pulses are one record per Dragon** (+8/+8): the Shop's buff capture sums a buffer's gain for one
  action, as it does for every gilded buffer, so the Shop plays one Uncoil per Dragon and rolls the whole number. A fight logs each
  pulse as its own `buff` event.
- Tests that used Karwind as the example of a card with its own `buffed` binding now use King Oona (`score.test.ts`,
  `buffWatcher.test.ts`); the new pin is `tribeBuff/karwindUncoil.test.ts`.

## Verified

Filmed in the real game (bench build, headless Chrome on the GPU) beside Cleric, an ordinary Dragon buffer: a Shout (Warpath) in the
Shop with Karwind and four Dragons, a gilded Karwind, and a fight where Embercrest re-fires the Shouts so Cleric and Karwind uncoil
over each other. Start and End of Turn were not filmed.
