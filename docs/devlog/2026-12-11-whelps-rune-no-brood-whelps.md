# Rune of the Whelps: Brood Whelp Shouts no longer count (2026-12-11)

Owner bug report: "whelps rune needs to not count brood whelp triggers. add (Doesn't count brood whelps) to it."

The rune paid a Brood Whelp every 3 Shouts, and each Whelp's own Shout fed the meter for the next one.

- `runeThreshold` rewards take `exceptShoutsFrom: [cardId]`. Only Whelps uses it.
- Shop: `shoutFireCount` now also records fires per card (`lastShoutFiresBy`, transient like `lastShoutFires`), and
  `advanceRuneThresholds` subtracts the excluded cards' fires for that one meter.
- Combat: the `battlecryTriggered` meter handler skips a meter when the Shouting minion's card id is excluded.
- Other Shout trackers (quests, the Chorus, Bane) still count a Brood Whelp's Shout.

Rule: R-WHELPS-NO-BROOD-01.
