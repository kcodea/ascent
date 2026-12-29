# 2026-12-28: the Core's own effects

Owner go-ahead on round 3 of "The Core at work" (R-FX-CORE-GIFTS-01).

- The Core's gifts are six looks in the tribe buff system (`tribeBuff/looks/core.ts`): `coreWave`, `coreRally`, `coreEcho`, `coreGlass`, `coreMirror`, `coreGiant`. They get the withheld numbers, both sides, every phase and the hard stop for free.
- Which power it was: in a fight from the event's `key` (`groupBuffCasts`), in the Shop from `BuffFxEvent.core`, stamped by `captureCoreGift` and the shop factory wrappers. The Mirror Core's copy pushes its own record, so an outer capture no longer credits it to the giver.
- `core.shard` records wait for the Shard to land (`SHARD.land`).
- `coreShard/coreCard.ts`: the sign over the Core, a card coming out of it, a Giant Shard's growth. Both table shakes in `coreShardFx.ts` are gone (owner: "no screen shaking please").
- The hover sheet is now on the card plate with stat coins, and the sockets have no hover of their own.
