# Casts on a second minion are counted

- Casey, after the Hot Hands fix: "This is also working for the ancient (and any other effects) where those rubies could also cast
  on the adjacent minion the crorrect amount of times etc".
- The landings were already right (Resonance 2, Danny 4, as the target or the second minion). The counts were not: Hot Hands ignored
  Bonds, Redirection and Distillation, and no tally heard the Bonds neighbour, on the board or in the Shop row.
- The hand Ruby branch now lists its casts in order (`handCasts`), so Hot Hands also knows which minion took the 4th cast and
  skips one copy for that minion only.
- Not counted by Hot Hands, by our reading: Rubies a minion or rune casts itself (Rough Cut, Furlboggen, Reflector's pass-on),
  and Keepsake Gem's copy to the hand, which gives stats only.
- Danny in the Shop row has no effect until he is bought, as before.
