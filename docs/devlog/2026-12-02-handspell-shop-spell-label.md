# 2026-12-02 — Tower Shield and Clue read as Shop Spells (R-HANDSPELL-LABEL-01)

Owner first asked for Tower Shield to stop counting as a Shop spell, then changed course: "nvm keep it as a shop spell but
give it the shop spell name and icon". So the rules are unchanged and only the card face moves: the card-minted hand spells
(`SET3_HAND_SPELLS`: Tower Shield, Clue) print "Shop Spell" and wear the Shop spell medallion in `Card.tsx` instead of
"Gift" and the Gift crystal. Real Gifts (`GIFT_IDS`) keep their Gift look.
