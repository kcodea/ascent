# The Storyteller: an adventure is one Quest

Owner, 2026-12-27: "let's simplify the storyteller hero - no more steps, just 1 quest like how other quest/evolve minions work, with an objectives aimed between turn 7-10".

- An adventure was three Quests in a row with two one-time rewards between them. It is now one goal, and finishing it Evolves Fable at once. The step rewards, `reward.kind: 'story'` and the chain code are gone; Fable uses the ordinary `evolve` reward, so he is an Evolve minion (not a Quest minion) everywhere.
- The 30 goals have one count each, sized from 296 ranked games of the two weeks before: roughly what a typical player has done by the end of turn 8 or 9. Four have no direct record and are estimates: buffs on Fable, damage Fable deals, Rally triggers, Echo triggers. The script that measures it reads `run_telemetry` (`buy_events`, `tier_by_wave`, `derived.gold|boards|combats|acquisitions`).
- The scrolls show one goal and print what the legend does, so nothing needs a hover.
- Hovering Fable shows the legend his own adventure leads to (`relatedCardIds(id, becomes)`), since his form is rolled and not on his `CardDef`.
