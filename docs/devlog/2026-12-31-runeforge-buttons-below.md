# The Runeforge: Re-roll and Inspect the board under the title

Owner ask (Michael, with an arrowed screenshot): the two pills move from either side of the clock to below "Choose one rune to keep".
Code: `placePills` in `packages/ui/src/runeforgeBreak/stage.ts` (R-RUNEFORGE-BREAK-01).

- The pair is centred on the title by its measured widths; with the re-roll spent, Inspect takes the middle.
- While you inspect, the hand is where the pills were, so "Back to the runes" stands beside the clock. Inspect fades out before it changes
  place (`rfb-up` is now off during a peek's travel and a re-roll's turn), so nothing slides under the pointer.
- A phone's screen ends about 10 px under the title, so there the pills keep their old place by the clock. The rule is "does it fit",
  not "is it a phone".
- Second round (owner): both pills are one fixed width, a little lower, and Re-roll wears the Gold counter's coin colours.
- Third round (owner): the Gold counter no longer stands above the scene, so it darkens with the background. The clock stays lit.
