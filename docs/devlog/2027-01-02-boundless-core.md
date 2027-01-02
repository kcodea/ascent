# The Boundless Core, the Shard Weaver's ninth Awakening

- Kevin: "make a concept for an awakened core where the echo + rally buffs reach all friendly and summoned minions in combat, and the shard gives +x/+y to both of
  those effects", then on the concept: "This will be extremely strong. These values need to be turned down a bit but the idea is strong. Build it with new art".
- **Numbers (ours).** The Shard gives +3/+4/+5 at Tiers 4 to 6 to each effect, from the concept's +5/+7/+9. Both halves together are one Ember Shard. Rallies add up.
  With two Tier 5 Shards a 1/1 Pup is 17/17 after one Rally and the Echo, and 33/33 after three Rallies and the Echo.
- **How.** `reach: true` on the Core's own `deathrattleBuffAll` / `rallyBuffAll` sends them through `buffAllOfTribe(['any'])`, the aura path of R-AURA-03. The factory
  ids stay, so the Core's Echo and Rally keep their looks on the minions already there.
- **One hit.** Each aura on an arriving minion is its own buff event, and the replay read them as separate triggers, 160 ms apart each. `coreGreets` counts the Core's as one.
  Those events carry the summoner's card stamp, so the Core is recognised by a gift it gave earlier in the log.
- **Look.** "Born in crystal" (`coreShell.ts`), a small canvas on the card for about 0.6 s. Its sounds are the concept page's own.
- **Pink.** Kevin: "Make the gem animation pink too so it matches, and make the buffs it grants pink when the core is boundless." The looks are unchanged; `Pen.tint` paints a
  whole play in one set (`rose`). A fight finds Boundless Cores in the log, so the Echo is pink after the Core has died; the Shop reads `data-awake` on the card.
- **The Shard's art was redone.** Kevin, on the first pictures: "The shards don't look too exciting or different to me, any way to make it a bit more unique". Four new ones, each its own shape, followed, and Kevin picked the Doorway ("I like doorway").
