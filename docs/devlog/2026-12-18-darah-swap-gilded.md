# 2026-12-18: Darah can Swap a Gilded minion

Owner ask, live for everyone: *"let her swap gilded minions into the shop, but not get a triple reward when a swapped
minion is bought and played"*, Darah only (*"not displacement"*). Rule **R-SWAP-GILDED-01**.

- `swapWithTavern(state, minion, { allowGolden })`: Darah's `displace` branch passes `allowGolden: true`; the
  Displacement spell does not, so it still refuses (and its `targetNoGolden` aim guard is unchanged).
- A Gilded minion swapped away gets `noTripleReward` on its held body (the Golden Bell / Gilded Wings mark). The
  held body rides `restoreHeldOffer` onto the bought card, and `grantGildedPlayRewards` skips it on play. Why that is
  right: a Gilded minion on the board has already paid its Triple Reward once.
- The Shop card prints the existing "No Triple Reward when played." note (`noTripleRewardInShop` param), as hand did.
- The aim UI no longer greys out Gilded targets for Swap (`heroTargetsNoGolden` is false; no hero power refuses one).
- Bots: Swap still aims at the worst body, but a Gilded minion now ranks last, so bots don't trade one away.
- Transcription / first-buy copies of a bought-back Gilded minion are plain (`conjureToHand` from the def), so no
  path mints a marked-free Gilded copy.
