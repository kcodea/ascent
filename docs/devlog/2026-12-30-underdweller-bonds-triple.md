# Underdweller x Ancient of Bonds: the copy that completes a triple counts (R-ANCUNDER-07)

A player tripled a minion and got no buff. `ancientOnCardsGained` finds arrivals by comparing the hand before and after an action,
but `checkTriples` runs inside the action, so the copy that completed a triple was already gone and only its Gilded result was seen.

- Kevin chose "Buff both copies, then Gild": the Gilded minion ends up with both gains and the power improves.
- The combine is noted as it happens (`ancientNoteTriple`: the Gilded uid, the hand copies used, the left-most board match), and the
  boundary pays it on the Gilded minion. The total is the same as buffing first, because a Gild sums every copy's buffs, and the buff
  has a card on screen to land on.
- The note is per action. A note whose Gilded minion was already there before the action is ignored.
- Not changed: a card granted after the boundary (a quest reward that pays at the very end of an action) was never seen by this
  pairing, tripled or not.
