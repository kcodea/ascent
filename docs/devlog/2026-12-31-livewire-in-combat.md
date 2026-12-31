# Livewire hears Shop spells cast in combat

Owner report: "picky did not trigger livewire in combat but could be wrong." It was a bug (R-LIVEWIRE-COMBAT-01).

- **Cause.** `onSpellCastPlayRubiesSelfAndRandomTribe` existed only in the Shop (`recruit.ts`). The combat registry had no entry, so the
  `spellCast` subscription did nothing in a fight, whoever cast. Picky Dragon was fine: his Tribes Choice was cast and counted.
- **Fix.** A combat body in `factories.ts`, called from `spellResolved` beside Goldilox, because only that hook knows which spell was cast.
  Both Livewires (Season 1, any minion; the older one, Kobolds) use it. The Rubies go through `playRubyOn` and last for the fight.
- **Same gap, not changed here.** Baal, High King Mykel and Spell Warden also count Shop spells and have no combat body.
